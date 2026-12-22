// ─────────────────────────────────────────────────────────────────────────────
// Multijugador de «La casa» con Supabase Realtime (Presence + Broadcast).
//
// ARQUITECTURA (gratuita): el juego es un sitio estático (GitHub Pages) y el
// multijugador vive en Supabase Realtime. No hay tablas ni servidor propio:
// un único canal público «la-casa», Presence para saber quién está dentro y
// Broadcast para movimiento, chat y cambios de vestuario. No se guarda nada
// de los visitantes en ningún servidor; la identidad es efímera por sesión.
//
// ★★★ PARA ACTIVAR EL MULTIJUGADOR REAL, PEGA AQUÍ TUS VALORES ★★★
// En tu proyecto de Supabase: Project Settings → API.
//   · SUPABASE_URL: la «Project URL» (https://<tu-proyecto>.supabase.co)
//   · SUPABASE_PUBLISHABLE_KEY: la clave publicable (sb_publishable_…)
//     o, en proyectos antiguos, la clave «anon» pública.
// La clave publicable/anon es segura en el cliente: es la que Supabase
// espera que viaje en el navegador. NUNCA pegues aquí la clave
// service_role / sb_secret_…: esa es secreta y este código la rechaza.
// Sin valores reales el juego funciona igual en solitario (con Marta, Leo
// y Sofía). Para probar sin recompilar también valen los parámetros de URL
//   ?supabaseUrl=https://<tu-proyecto>.supabase.co&supabaseKey=sb_publishable_…
// (el juego pedirá confirmación antes de conectar a un proyecto indicado
// por URL, para que un enlace manipulado no desvíe tu nombre ni tu chat a
// un servidor ajeno) y para probar el multijugador en local, sin Supabase,
// abre el juego en
// dos pestañas del mismo navegador con ?simulado=1 (transporte local).
// Guía completa de publicación: PUBLICAR.md en la raíz del proyecto.
// ─────────────────────────────────────────────────────────────────────────────
import { createClient, type RealtimeChannel, type SupabaseClient } from "@supabase/supabase-js";
import { normalizeOutfit, type Outfit } from "./Blob";
import { WORLD_H, WORLD_W, isWalkable, nearestWalkable, type Pt } from "./world";

export const SUPABASE_URL = "https://fbcnxkgoftapufzdaypv.supabase.co/";
export const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_mEoVp-9H8hQLt4gMEIuUZw_Hz3egBAG";

/** Canal público único de la casa. */
export const CASA_CHANNEL = "la-casa";
/** Tope blando de jugadores simultáneos (muy por debajo del límite
 *  gratuito de Supabase: 200 conexiones y 100 mensajes/segundo). */
export const MAX_PLAYERS = 50;

export type ConnectionStatus =
  | "solo" // sin claves o sin configurar: modo solitario
  | "connecting"
  | "connected"
  | "reconnecting"
  | "full"; // la casa está llena (tope blando alcanzado)

export interface LocalPlayer {
  name: string;
  outfit: Outfit;
  pos: Pt;
  facing: 1 | -1;
  moving: boolean;
}

export interface RemotePlayer {
  id: string;
  name: string;
  outfit: Outfit;
  /** Posición dibujada (interpolada hacia `target` en cada frame). */
  pos: Pt;
  /** Última posición recibida por la red. */
  target: Pt;
  vel: Pt;
  facing: 1 | -1;
  /** Lo que el jugador remoto dice estar haciendo. */
  moving: boolean;
  /** Si se está desplazando visualmente (para la animación de andar). */
  movingVisual: boolean;
  joinedAt: number;
  lastSeen: number;
  lastMoveAt: number;
}

export interface MultiplayerCallbacks {
  onStatus: (status: ConnectionStatus, simulated: boolean) => void;
  /** Jugador nuevo o con nombre/vestuario cambiado (no se llama al moverse). */
  onUpsert: (player: RemotePlayer, isNew: boolean) => void;
  onRemove: (player: RemotePlayer) => void;
  onChat: (player: RemotePlayer, text: string) => void;
}

// ── Sanitización y validación (todo lo que llega de la red es sospechoso) ───

const CONTROL_CHARS = /[\u0000-\u001f\u007f]/g;

/** Nombre seguro para mostrar: sin HTML ni caracteres de control, máx. 24.
 *  React ya escapa el texto al pintarlo; esto es una segunda barrera. */
export function sanitizeName(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw.replace(CONTROL_CHARS, " ").replace(/[<>&"']/g, "").replace(/\s+/g, " ").trim().slice(0, 24);
}

/** Mensaje de chat seguro: sin HTML ni saltos de línea, máx. 120. */
export function sanitizeChat(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw.replace(CONTROL_CHARS, " ").replace(/[<>&]/g, "").replace(/\s+/g, " ").trim().slice(0, 120);
}

function validId(raw: unknown): raw is string {
  return typeof raw === "string" && /^[A-Za-z0-9_-]{8,64}$/.test(raw);
}

/** Posición recibida: debe ser finita, estar dentro del mapa y sobre suelo
 *  transitable. Si cae a pocos píxeles de un muro se ajusta al suelo libre
 *  más cercano; si es absurda se ignora (null). */
export function validatePos(x: unknown, y: unknown): Pt | null {
  if (typeof x !== "number" || typeof y !== "number") return null;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  if (x < 0 || x > WORLD_W || y < 0 || y > WORLD_H) return null;
  const p = { x, y };
  if (isWalkable(p)) return p;
  const near = nearestWalkable(p);
  if (near && Math.hypot(near.x - x, near.y - y) <= 48) return near;
  return null;
}

function parseOutfit(raw: unknown): Outfit {
  if (!raw || typeof raw !== "object") return normalizeOutfit({});
  const o = raw as Record<string, unknown>;
  return normalizeOutfit({
    head: typeof o.head === "string" ? o.head : undefined,
    neck: typeof o.neck === "string" ? o.neck : undefined,
    shirt: typeof o.shirt === "string" ? o.shirt : undefined,
    backpack: typeof o.backpack === "string" ? o.backpack : undefined,
  });
}

function outfitEquals(a: Outfit, b: Outfit): boolean {
  return a.head === b.head && a.neck === b.neck && a.shirt === b.shirt && a.backpack === b.backpack;
}

// ── Configuración ────────────────────────────────────────────────────────────

export interface MultiplayerConfig {
  mode: "supabase" | "simulated" | "unconfigured";
  url: string;
  key: string;
  /** True si el proyecto viene de parámetros de URL (no de las constantes
   *  del propietario): la UI debe pedir confirmación antes de conectar,
   *  para que un enlace manipulado no envíe nombre/chat a otro servidor. */
  fromUrl: boolean;
  host: string;
}

/** ¿Es una clave segura para el cliente? Acepta la publicable
 *  (sb_publishable_…) y la anon clásica (JWT con role=anon). Rechaza
 *  cualquier clave secreta (sb_secret_… o JWT service_role). */
export function isPublishableKey(key: string): boolean {
  if (key.startsWith("sb_secret_")) return false;
  if (key.startsWith("sb_publishable_")) return key.length > 24 && !key.includes("PEGA_AQUI");
  const parts = key.split(".");
  if (parts.length === 3) {
    try {
      const payload = JSON.parse(atob((parts[1] ?? "").replace(/-/g, "+").replace(/_/g, "/"))) as {
        role?: unknown;
      };
      return payload.role === "anon";
    } catch {
      return false;
    }
  }
  return false;
}

export function resolveConfig(search: string = typeof window !== "undefined" ? window.location.search : ""): MultiplayerConfig {
  const params = new URLSearchParams(search);
  if (params.get("simulado") === "1" || params.get("multiplayer") === "simulado") {
    return { mode: "simulated", url: "", key: "", fromUrl: false, host: "" };
  }
  const urlParam = params.get("supabaseUrl");
  const keyParam = params.get("supabaseKey");
  const fromUrl = urlParam !== null || keyParam !== null;
  const url = (urlParam ?? SUPABASE_URL).trim().replace(/\/+$/, "");
  const key = (keyParam ?? SUPABASE_PUBLISHABLE_KEY).trim();
  let host = "";
  let urlOk = false;
  try {
    const parsed = new URL(url);
    host = parsed.hostname;
    // Por URL solo se aceptan proyectos de Supabase (nunca un servidor
    // cualquiera); en las constantes del código manda la propietaria.
    urlOk =
      parsed.protocol === "https:" &&
      !host.includes("TU-PROYECTO") &&
      (!fromUrl || host.endsWith(".supabase.co"));
  } catch {
    urlOk = false;
  }
  if (urlOk && isPublishableKey(key)) return { mode: "supabase", url, key, fromUrl, host };
  return { mode: "unconfigured", url: "", key: "", fromUrl: false, host: "" };
}

function newSessionId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `jugador-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  }
}

// ── Interpolación de jugadores remotos ───────────────────────────────────────

/** Avanza la posición dibujada hacia la última recibida, con una pequeña
 *  extrapolación por velocidad para que el movimiento se vea continuo
 *  aunque la red solo envíe ~10 posiciones por segundo. */
export function stepRemote(player: RemotePlayer, dt: number, now: number): void {
  const sinceUpdate = Math.min(0.14, Math.max(0, (now - player.lastMoveAt) / 1000));
  const goal = player.moving
    ? { x: player.target.x + player.vel.x * sinceUpdate, y: player.target.y + player.vel.y * sinceUpdate }
    : player.target;
  const dx = goal.x - player.pos.x;
  const dy = goal.y - player.pos.y;
  const dist = Math.hypot(dx, dy);
  if (dist > 220) {
    // Salto enorme (reconexión, reaparición): colocarlo sin deslizar.
    player.pos = { ...player.target };
    player.movingVisual = false;
    return;
  }
  const ease = 1 - Math.exp(-dt * 11);
  player.pos.x += dx * ease;
  player.pos.y += dy * ease;
  player.movingVisual = dist > 3.5;
  if (dx < -2.5) player.facing = -1;
  else if (dx > 2.5) player.facing = 1;
}

// ── Gestor multijugador ──────────────────────────────────────────────────────

interface PresencePayload {
  name: string;
  outfit: Outfit;
  x: number;
  y: number;
  f: number;
  joinedAt: number;
}

export class CasaMultiplayer {
  readonly sessionId = newSessionId();
  readonly config: MultiplayerConfig;
  readonly remotes = new Map<string, RemotePlayer>();
  status: ConnectionStatus = "solo";

  private callbacks: MultiplayerCallbacks;
  private local: LocalPlayer | null = null;
  private joinedAt = Date.now();
  private disposed = false;
  private started = false;

  // Supabase
  private supabase: SupabaseClient | null = null;
  private channel: RealtimeChannel | null = null;
  private channelGeneration = 0;
  private tracked = false;
  private presenceSynced = false;
  private reconnectTimer: number | null = null;
  private reconnectDelay = 2500;

  // Transporte simulado (BroadcastChannel entre pestañas del mismo navegador)
  private broadcast: BroadcastChannel | null = null;
  private heartbeatTimer: number | null = null;
  private sweepTimer: number | null = null;
  private announced = false;

  // Límites de frecuencia de envío
  private lastMoveSentAt = 0;
  private lastMoveSent: { x: number; y: number; f: number; m: boolean } | null = null;
  private lastChatSentAt = 0;
  private lastChatByRemote = new Map<string, number>();
  private lastProfileResponseAt = new Map<string, number>();

  constructor(callbacks: MultiplayerCallbacks, config: MultiplayerConfig = resolveConfig()) {
    this.callbacks = callbacks;
    this.config = config;
  }

  get simulated(): boolean {
    return this.config.mode === "simulated";
  }

  /** Jugadores reales en casa, contándote a ti si estás conectado. */
  get population(): number {
    return this.status === "connected" ? this.remotes.size + 1 : this.remotes.size;
  }

  start(local: LocalPlayer): void {
    this.local = { ...local, pos: { ...local.pos } };
    if (this.started || this.disposed) {
      this.updateProfile(local.name, local.outfit);
      return;
    }
    this.started = true;
    if (this.config.mode === "unconfigured") {
      this.setStatus("solo");
      return;
    }
    this.setStatus("connecting");
    if (this.config.mode === "simulated") this.startSimulated();
    else this.startSupabase();
    window.addEventListener("offline", this.handleOffline);
    window.addEventListener("online", this.handleOnline);
    window.addEventListener("beforeunload", this.handleUnload);
  }

  dispose(): void {
    this.disposed = true;
    window.removeEventListener("offline", this.handleOffline);
    window.removeEventListener("online", this.handleOnline);
    window.removeEventListener("beforeunload", this.handleUnload);
    if (this.reconnectTimer !== null) window.clearTimeout(this.reconnectTimer);
    if (this.heartbeatTimer !== null) window.clearInterval(this.heartbeatTimer);
    if (this.sweepTimer !== null) window.clearInterval(this.sweepTimer);
    if (this.broadcast) {
      try {
        this.broadcast.postMessage({ kind: "bye", from: this.sessionId });
      } catch {
        /* la pestaña se está cerrando */
      }
      this.broadcast.close();
      this.broadcast = null;
    }
    if (this.channel && this.supabase) {
      const channel = this.channel;
      this.channel = null;
      void this.supabase.removeChannel(channel).catch(() => {});
    }
    this.remotes.clear();
  }

  /** Nombre/vestuario nuevos: se anuncian en vivo a quien esté en casa. */
  updateProfile(name: string, outfit: Outfit): void {
    if (!this.local) return;
    const cleanName = sanitizeName(name) || this.local.name;
    const changed = cleanName !== this.local.name || !outfitEquals(outfit, this.local.outfit);
    this.local.name = cleanName;
    this.local.outfit = { ...outfit };
    if (!changed || this.status !== "connected") return;
    this.sendEvent("profile", {
      id: this.sessionId,
      name: cleanName,
      outfit: this.local.outfit,
      x: Math.round(this.local.pos.x),
      y: Math.round(this.local.pos.y),
      f: this.local.facing,
    });
    if (this.channel && this.tracked) void this.channel.track(this.presencePayload()).catch(() => {});
    if (this.broadcast && this.announced) this.sendSimulatedPresence();
  }

  /**
   * Envía la posición si toca: como máximo ~10 veces/segundo (menos si hay
   * mucha gente, para cuidar el límite gratuito de mensajes), solo cuando
   * el personaje se mueve o cambia de dirección, y con un latido lento en
   * reposo para que quien entre te vea donde estás. Se puede llamar en
   * cada frame; el propio gestor decide si envía.
   */
  maybeSendMove(pos: Pt, facing: 1 | -1, moving: boolean, force = false): void {
    if (!this.local) return;
    this.local.pos = { ...pos };
    this.local.facing = facing;
    this.local.moving = moving;
    if (this.status !== "connected") return;
    const now = performance.now();
    const people = this.remotes.size + 1;
    const minInterval = people <= 10 ? 100 : people <= 25 ? 200 : 334;
    const last = this.lastMoveSent;
    const changed =
      !last ||
      Math.hypot(pos.x - last.x, pos.y - last.y) > 2 ||
      facing !== last.f ||
      moving !== last.m;
    const heartbeatDue = now - this.lastMoveSentAt >= 5000;
    if (!force && !heartbeatDue && (!changed || now - this.lastMoveSentAt < minInterval)) return;
    if (!force && !changed && !heartbeatDue) return;
    this.lastMoveSentAt = now;
    this.lastMoveSent = { x: pos.x, y: pos.y, f: facing, m: moving };
    this.sendEvent("move", {
      id: this.sessionId,
      x: Math.round(pos.x),
      y: Math.round(pos.y),
      f: facing,
      m: moving,
    });
  }

  /** Envía un mensaje de chat. Devuelve false si va demasiado rápido. */
  sendChat(rawText: string): boolean {
    const text = sanitizeChat(rawText);
    if (!text || this.status !== "connected") return false;
    const now = performance.now();
    if (now - this.lastChatSentAt < 800) return false;
    this.lastChatSentAt = now;
    this.sendEvent("chat", { id: this.sessionId, text });
    return true;
  }

  // ── Estado y eventos entrantes ─────────────────────────────────────────────

  private setStatus(status: ConnectionStatus): void {
    if (this.status === status && this.started) {
      // Aun así avisa la primera vez para que la UI pinte el estado inicial.
      if (status !== "solo") return;
    }
    this.status = status;
    this.callbacks.onStatus(status, this.simulated);
  }

  private presencePayload(): PresencePayload {
    const local = this.local as LocalPlayer;
    return {
      name: local.name,
      outfit: local.outfit,
      x: Math.round(local.pos.x),
      y: Math.round(local.pos.y),
      f: local.facing,
      joinedAt: this.joinedAt,
    };
  }

  private upsertRemote(id: string, name: string, outfit: Outfit, pos: Pt | null, facing: number, joinedAt: number): RemotePlayer | null {
    if (id === this.sessionId || !validId(id)) return null;
    const existing = this.remotes.get(id);
    if (existing) {
      const profileChanged = existing.name !== name || !outfitEquals(existing.outfit, outfit);
      existing.name = name;
      existing.outfit = outfit;
      existing.lastSeen = Date.now();
      if (profileChanged) this.callbacks.onUpsert(existing, false);
      return existing;
    }
    if (this.remotes.size >= MAX_PLAYERS - 1) return null; // tope blando
    const start = pos ?? { x: 500, y: 615 };
    const player: RemotePlayer = {
      id,
      name: name || "Invitado",
      outfit,
      pos: { ...start },
      target: { ...start },
      vel: { x: 0, y: 0 },
      facing: facing < 0 ? -1 : 1,
      moving: false,
      movingVisual: false,
      joinedAt: Number.isFinite(joinedAt) ? joinedAt : Date.now(),
      lastSeen: Date.now(),
      lastMoveAt: performance.now(),
    };
    this.remotes.set(id, player);
    this.callbacks.onUpsert(player, true);
    return player;
  }

  private removeRemote(id: string): void {
    const player = this.remotes.get(id);
    if (!player) return;
    this.remotes.delete(id);
    this.lastChatByRemote.delete(id);
    this.callbacks.onRemove(player);
  }

  /** Alguien acaba de entrar: le mandamos dónde estamos y cómo vestimos,
   *  porque su Presence inicial solo trae la foto de cuando entró cada uno. */
  private respondToJoin(id: string): void {
    const now = performance.now();
    if (now - (this.lastProfileResponseAt.get(id) ?? 0) < 1500) return;
    this.lastProfileResponseAt.set(id, now);
    if (!this.local || this.status !== "connected") return;
    this.sendEvent("profile", {
      id: this.sessionId,
      name: this.local.name,
      outfit: this.local.outfit,
      x: Math.round(this.local.pos.x),
      y: Math.round(this.local.pos.y),
      f: this.local.facing,
    });
    this.maybeSendMove(this.local.pos, this.local.facing, this.local.moving, true);
  }

  private handleEvent(event: string, payload: unknown): void {
    if (this.status === "full") return;
    if (!payload || typeof payload !== "object") return;
    const p = payload as Record<string, unknown>;
    if (!validId(p.id) || p.id === this.sessionId) return;
    const id = p.id;
    if (event === "move") {
      const player = this.remotes.get(id);
      if (!player) return;
      const pos = validatePos(p.x, p.y);
      if (!pos) return;
      const now = performance.now();
      const dt = (now - player.lastMoveAt) / 1000;
      if (dt > 0.03 && dt < 2) {
        const vx = (pos.x - player.target.x) / dt;
        const vy = (pos.y - player.target.y) / dt;
        const speed = Math.hypot(vx, vy);
        const cap = speed > 340 ? 340 / speed : 1;
        player.vel = { x: vx * cap, y: vy * cap };
      }
      player.target = pos;
      player.moving = p.m === true;
      if (!player.moving) player.vel = { x: 0, y: 0 };
      if (p.f === -1 || p.f === 1) player.facing = p.f;
      player.lastMoveAt = now;
      player.lastSeen = Date.now();
    } else if (event === "profile") {
      const name = sanitizeName(p.name);
      const outfit = parseOutfit(p.outfit);
      const pos = validatePos(p.x, p.y);
      const isNew = !this.remotes.has(id);
      const player = this.upsertRemote(id, name, outfit, pos, typeof p.f === "number" ? p.f : 1, Date.now());
      if (player && pos && isNew) {
        player.pos = { ...pos };
        player.target = { ...pos };
      } else if (player && pos) {
        player.target = pos;
        player.lastMoveAt = performance.now();
      }
    } else if (event === "chat") {
      const player = this.remotes.get(id);
      if (!player) return;
      const text = sanitizeChat(p.text);
      if (!text) return;
      const now = performance.now();
      if (now - (this.lastChatByRemote.get(id) ?? 0) < 600) return; // anti-spam
      this.lastChatByRemote.set(id, now);
      player.lastSeen = Date.now();
      this.callbacks.onChat(player, text);
    }
  }

  private sendEvent(event: "move" | "chat" | "profile", payload: Record<string, unknown>): void {
    if (this.channel && this.status === "connected") {
      void this.channel.send({ type: "broadcast", event, payload }).catch(() => {});
    } else if (this.broadcast && this.announced) {
      try {
        this.broadcast.postMessage({ kind: event, from: this.sessionId, payload });
      } catch {
        /* canal cerrado */
      }
    }
  }

  // ── Supabase Realtime ──────────────────────────────────────────────────────

  private startSupabase(): void {
    this.supabase = createClient(this.config.url, this.config.key, {
      auth: { persistSession: false, autoRefreshToken: false },
      realtime: { params: { eventsPerSecond: 10 } },
    });
    this.joinChannel();
  }

  private joinChannel(): void {
    if (!this.supabase || this.disposed) return;
    const generation = ++this.channelGeneration;
    this.tracked = false;
    this.presenceSynced = false;
    const channel = this.supabase.channel(CASA_CHANNEL, {
      config: {
        broadcast: { self: false, ack: false },
        presence: { key: this.sessionId, enabled: true },
      },
    });
    this.channel = channel;

    channel.on("broadcast", { event: "move" }, ({ payload }) => this.handleEvent("move", payload));
    channel.on("broadcast", { event: "chat" }, ({ payload }) => this.handleEvent("chat", payload));
    channel.on("broadcast", { event: "profile" }, ({ payload }) => this.handleEvent("profile", payload));

    channel.on("presence", { event: "sync" }, () => {
      if (generation !== this.channelGeneration) return;
      this.presenceSynced = true;
      const state = channel.presenceState<PresencePayload>();
      const ids = Object.keys(state).filter((id) => id !== this.sessionId);
      // Casa llena: si aún no hemos entrado y ya hay MAX_PLAYERS, no entramos.
      if (!this.tracked && ids.length >= MAX_PLAYERS) {
        this.enterFullState();
        return;
      }
      // Si entramos a la vez que otros y sobra gente, se va el último en llegar.
      if (this.tracked && ids.length + 1 > MAX_PLAYERS) {
        const joinedAts = ids.map((id) => state[id]?.[0]?.joinedAt ?? 0);
        if (this.joinedAt >= Math.max(...joinedAts)) {
          this.enterFullState();
          return;
        }
      }
      const seen = new Set<string>();
      for (const id of ids) {
        const meta = state[id]?.[0];
        if (!meta) continue;
        seen.add(id);
        this.upsertRemote(
          id,
          sanitizeName(meta.name),
          parseOutfit(meta.outfit),
          validatePos(meta.x, meta.y),
          typeof meta.f === "number" ? meta.f : 1,
          typeof meta.joinedAt === "number" ? meta.joinedAt : Date.now(),
        );
      }
      // Quien ya no está en Presence se ha ido (también tras reconectar).
      for (const id of [...this.remotes.keys()]) {
        if (!seen.has(id)) this.removeRemote(id);
      }
      if (!this.tracked && this.status !== "full") void this.trackPresence(generation);
    });

    channel.on("presence", { event: "join" }, ({ key, newPresences }) => {
      if (generation !== this.channelGeneration || key === this.sessionId) return;
      const meta = (newPresences[0] ?? {}) as Partial<PresencePayload>;
      const player = this.upsertRemote(
        key,
        sanitizeName(meta.name),
        parseOutfit(meta.outfit),
        validatePos(meta.x, meta.y),
        typeof meta.f === "number" ? meta.f : 1,
        typeof meta.joinedAt === "number" ? meta.joinedAt : Date.now(),
      );
      if (player) this.respondToJoin(key);
    });

    channel.on("presence", { event: "leave" }, ({ key }) => {
      if (generation !== this.channelGeneration) return;
      this.removeRemote(key);
    });

    channel.subscribe((status) => {
      if (generation !== this.channelGeneration || this.disposed) return;
      if (status === "SUBSCRIBED") {
        this.reconnectDelay = 2500;
        if (this.status !== "full") this.setStatus("connected");
        // Si Presence no sincroniza en unos segundos, entramos igualmente.
        window.setTimeout(() => {
          if (generation === this.channelGeneration && !this.presenceSynced && !this.tracked && this.status === "connected") {
            void this.trackPresence(generation);
          }
        }, 3000);
        if (this.local) this.maybeSendMove(this.local.pos, this.local.facing, this.local.moving, true);
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
        if (this.status === "full") return;
        this.tracked = false;
        this.setStatus("reconnecting");
        this.scheduleReconnect();
      }
    });
  }

  private async trackPresence(generation: number): Promise<void> {
    if (!this.channel || generation !== this.channelGeneration || this.tracked) return;
    this.tracked = true;
    try {
      await this.channel.track(this.presencePayload());
    } catch {
      this.tracked = false;
    }
  }

  private enterFullState(): void {
    this.setStatus("full");
    for (const id of [...this.remotes.keys()]) this.removeRemote(id);
    if (this.channel && this.supabase) {
      const channel = this.channel;
      this.channel = null;
      this.channelGeneration += 1;
      void this.supabase.removeChannel(channel).catch(() => {});
    }
  }

  private scheduleReconnect(): void {
    if (this.disposed || this.reconnectTimer !== null || this.config.mode !== "supabase") return;
    const delay = this.reconnectDelay;
    this.reconnectDelay = Math.min(20000, this.reconnectDelay * 1.7);
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      if (this.disposed || this.status === "full") return;
      if (this.channel && this.supabase) {
        const old = this.channel;
        this.channel = null;
        void this.supabase.removeChannel(old).catch(() => {});
      }
      this.joinChannel();
    }, delay);
  }

  private handleOffline = (): void => {
    if (this.config.mode === "supabase" && this.status === "connected") this.setStatus("reconnecting");
  };

  private handleOnline = (): void => {
    if (this.config.mode === "supabase" && this.status === "reconnecting") {
      if (this.reconnectTimer !== null) {
        window.clearTimeout(this.reconnectTimer);
        this.reconnectTimer = null;
      }
      this.reconnectDelay = 2500;
      this.scheduleReconnect();
    }
  };

  private handleUnload = (): void => {
    if (this.broadcast) {
      try {
        this.broadcast.postMessage({ kind: "bye", from: this.sessionId });
      } catch {
        /* nada que hacer al cerrar */
      }
    }
    if (this.channel) void this.channel.untrack().catch(() => {});
  };

  // ── Transporte simulado para probar en local (?simulado=1) ────────────────
  // BroadcastChannel entre pestañas del mismo navegador: misma lógica de
  // presencia/movimiento/chat que Supabase, sin salir del ordenador.

  private startSimulated(): void {
    if (typeof BroadcastChannel === "undefined") {
      this.setStatus("solo");
      return;
    }
    this.broadcast = new BroadcastChannel("la-casa-simulado");
    this.broadcast.onmessage = (e: MessageEvent) => {
      if (this.status === "full") return;
      const msg = e.data as { kind?: unknown; from?: unknown; payload?: unknown };
      if (!msg || !validId(msg.from) || msg.from === this.sessionId) return;
      if (msg.kind === "presence") {
        const meta = (msg.payload ?? {}) as Partial<PresencePayload>;
        const isNew = !this.remotes.has(msg.from);
        const player = this.upsertRemote(
          msg.from,
          sanitizeName(meta.name),
          parseOutfit(meta.outfit),
          validatePos(meta.x, meta.y),
          typeof meta.f === "number" ? meta.f : 1,
          typeof meta.joinedAt === "number" ? meta.joinedAt : Date.now(),
        );
        if (player && isNew && this.announced) {
          this.sendSimulatedPresence();
          this.respondToJoin(msg.from);
        }
      } else if (msg.kind === "bye") {
        this.removeRemote(msg.from);
      } else if (msg.kind === "move" || msg.kind === "chat" || msg.kind === "profile") {
        this.handleEvent(msg.kind, msg.payload);
      }
    };
    // Escuchamos un instante antes de anunciarnos: si la casa simulada ya
    // está llena, nos quedamos fuera con el mismo mensaje que en real.
    window.setTimeout(() => {
      if (this.disposed) return;
      if (this.remotes.size >= MAX_PLAYERS) {
        this.setStatus("full");
        for (const id of [...this.remotes.keys()]) this.removeRemote(id);
        return;
      }
      this.announced = true;
      this.setStatus("connected");
      this.sendSimulatedPresence();
      if (this.local) this.maybeSendMove(this.local.pos, this.local.facing, this.local.moving, true);
      this.heartbeatTimer = window.setInterval(() => this.sendSimulatedPresence(), 2000);
      this.sweepTimer = window.setInterval(() => {
        const cutoff = Date.now() - 6500;
        for (const player of [...this.remotes.values()]) {
          if (player.lastSeen < cutoff) this.removeRemote(player.id);
        }
      }, 1000);
    }, 700);
  }

  private sendSimulatedPresence(): void {
    if (!this.broadcast || !this.local) return;
    try {
      this.broadcast.postMessage({ kind: "presence", from: this.sessionId, payload: this.presencePayload() });
    } catch {
      /* canal cerrado */
    }
  }
}
