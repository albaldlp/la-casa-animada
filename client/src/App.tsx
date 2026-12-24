import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import casaVideo from "./assets/casa.mp4";
import casaPoster from "./assets/casa-poster.jpg";
import { ACCESSORIES, Blob, EMPTY_OUTFIT, normalizeOutfit, type Outfit } from "./game/Blob";
import {
  CasaMultiplayer,
  MAX_PLAYERS,
  sanitizeChat,
  sanitizeName,
  stepRemote,
  type ConnectionStatus,
} from "./game/multiplayer";
import { loadLocalProfile, saveLocalProfile } from "./game/profile";
import { Futbolin, PingPong } from "./game/minigames";
import {
  PLAYER_START,
  SPOTS,
  WORLD_H,
  WORLD_W,
  bodyClear,
  findPath,
  isWalkable,
  moveWithCollision,
  nearestWalkable,
  zoneAt,
  type Pt,
  type Spot,
} from "./game/world";

const DISHES = [
  "¡Tortilla de patatas en marcha!",
  "Preparando unas tostadas ricas…",
  "Hoy toca pasta con tomate.",
  "¡Croquetas caseras!",
  "Un chocolate caliente, ¿no?",
];

const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)] as T;
// Movement collision (feet ellipse, sliding, corner slip, solid
// characters) lives in game/world.ts next to the navigation grid.


export function App() {
  // En Muse el perfil también vive en el servidor del Space; como sitio
  // estático (GitHub Pages) esa llamada simplemente falla y manda el
  // perfil guardado en el navegador (localStorage).
  const profile = useQuery({
    queryKey: ["profile"],
    queryFn: () => api.getProfile({}),
    retry: false,
  });
  const [initialLocal] = useState(() => loadLocalProfile());

  const [name, setName] = useState(initialLocal?.name ?? "");
  // Solo aparece en casa quien ha entrado con nombre: hasta guardar el
  // personaje no se pinta ni se cuenta a nadie (ni a ti).
  const [enteredName, setEnteredName] = useState(() => sanitizeName(initialLocal?.name ?? ""));
  const [outfit, setOutfit] = useState<Outfit>(initialLocal?.outfit ?? EMPTY_OUTFIT);
  const [records, setRecords] = useState({
    bestPingpong: initialLocal?.bestPingpong ?? 0,
    futbolinWins: initialLocal?.futbolinWins ?? 0,
  });
  const [connection, setConnection] = useState<{ status: ConnectionStatus; simulated: boolean }>({
    status: "solo",
    simulated: false,
  });
  const [remoteList, setRemoteList] = useState<Array<{ id: string; name: string; outfit: Outfit }>>([]);
  const [remoteBubbles, setRemoteBubbles] = useState<Record<string, { text: string; key: number }>>({});
  const [fullToast, setFullToast] = useState(false);
  const [pendingHost, setPendingHost] = useState<string | null>(null);
  const urlConnectionRef = useRef<"pending" | "accepted" | "declined">("pending");
  const [chatError, setChatError] = useState("");
  const [modal, setModal] = useState<"personaje" | "ayuda" | null>("personaje");
  const [tab, setTab] = useState<keyof Outfit>("head");
  const [nameError, setNameError] = useState("");
  const [minigame, setMinigame] = useState<"futbolin" | "pingpong" | null>(null);
  const [zoom, setZoom] = useState(false);
  const [sound, setSound] = useState(false);
  const [presenceOpen, setPresenceOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState("");
  const [messages, setMessages] = useState<Array<{ who: string; text: string }>>([]);
  const [playerBubble, setPlayerBubble] = useState<{ text: string; key: number } | null>(null);
  const [zoneToast, setZoneToast] = useState<{ label: string; key: number } | null>(null);
  const [nearSpot, setNearSpot] = useState<Spot | null>(null);
  const [playerMoving, setPlayerMoving] = useState(false);
  const [tvOn, setTvOn] = useState(false);
  const [cocinaFx, setCocinaFx] = useState(0);
  const [banoFx, setBanoFx] = useState(0);
  const [ripple, setRipple] = useState<{ x: number; y: number; key: number } | null>(null);
  const [frameSize, setFrameSize] = useState({ w: 960, h: 540 });

  const frameRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const playerElRef = useRef<HTMLDivElement>(null);
  const playerFlipRef = useRef<HTMLDivElement>(null);
  const remoteElRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const remoteFlipRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const multiplayerRef = useRef<CasaMultiplayer | null>(null);
  const multiplayerStartedAtRef = useRef(0);
  const lastChatAtRef = useRef(0);

  const playerRef = useRef({
    pos: { ...PLAYER_START },
    path: [] as Pt[],
    dest: null as Pt | null,
    stuckSince: 0,
    facing: 1 as 1 | -1,
    moving: false,
  });
  const keysRef = useRef<Set<string>>(new Set());
  // Joystick analógico (móvil): vector -1..1 en cada eje; su magnitud manda
  // en la velocidad (suave cerca del centro, correr al empujar al máximo).
  const joystickRef = useRef<Pt>({ x: 0, y: 0 });
  const joystickPointerRef = useRef<number | null>(null);
  const joystickKnobRef = useRef<HTMLDivElement>(null);
  const cameraRef = useRef({ scale: 0.5, cx: WORLD_W / 2, cy: WORLD_H / 2 });
  const zoneRef = useRef<string | null>(null);
  const spotRef = useRef<string | null>(null);
  const modalRef = useRef(modal);
  modalRef.current = modal;
  const minigameRef = useRef(minigame);
  minigameRef.current = minigame;
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const frameSizeRef = useRef(frameSize);
  frameSizeRef.current = frameSize;
  const audioRef = useRef<AudioContext | null>(null);
  const soundRef = useRef(sound);
  soundRef.current = sound;
  const initializedRef = useRef(Boolean(initialLocal?.name));
  const nameRef = useRef(name);
  nameRef.current = name;
  const outfitRef = useRef(outfit);
  outfitRef.current = outfit;
  const recordsRef = useRef(records);
  recordsRef.current = records;

  const blip = useCallback((freq: number, dur = 0.12) => {
    if (!soundRef.current) return;
    try {
      audioRef.current ??= new AudioContext();
      const ctx = audioRef.current;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = freq;
      osc.type = "sine";
      gain.gain.setValueAtTime(0.12, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
      osc.connect(gain).connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + dur);
    } catch {
      // sound is decorative
    }
  }, []);

  const showPlayerBubble = useCallback((text: string) => {
    setPlayerBubble({ text, key: Date.now() + Math.random() });
  }, []);

  useEffect(() => {
    if (!playerBubble) return;
    const t = window.setTimeout(() => setPlayerBubble(null), 4200);
    return () => window.clearTimeout(t);
  }, [playerBubble]);

  const addMessage = useCallback((who: string, text: string) => {
    setMessages((prev) => [...prev.slice(-7), { who, text }]);
  }, []);

  const showRemoteBubble = useCallback((id: string, text: string) => {
    setRemoteBubbles((prev) => ({ ...prev, [id]: { text, key: Date.now() + Math.random() } }));
    window.setTimeout(() => {
      setRemoteBubbles((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
    }, 4200);
  }, []);

  // ── Multijugador ──────────────────────────────────────────────────────────
  // Solo aparecen personas reales conectadas que han entrado con nombre.
  // Sin claves de Supabase (o sin conexión) el gestor queda en «solo» y en
  // casa solo estás tú: no se inventa compañía.
  const ensureMultiplayer = useCallback((playerName: string, playerOutfit: Outfit) => {
    const cleanName = sanitizeName(playerName);
    if (!cleanName) return;
    if (!multiplayerRef.current) {
      multiplayerStartedAtRef.current = Date.now();
      const syncRemoteList = () => {
        const mp = multiplayerRef.current;
        if (!mp) return;
        setRemoteList(
          [...mp.remotes.values()]
            .sort((a, b) => a.joinedAt - b.joinedAt)
            .map((r) => ({ id: r.id, name: r.name, outfit: r.outfit })),
        );
      };
      // Los avisos de entrada/salida solo para quien llega después de ti,
      // no para la foto inicial de quien ya estaba en casa.
      const settled = () => Date.now() - multiplayerStartedAtRef.current > 3500;
      multiplayerRef.current = new CasaMultiplayer({
        onStatus: (status, simulated) => {
          setConnection({ status, simulated });
          if (status === "full") setFullToast(true);
        },
        onUpsert: (player, isNew) => {
          syncRemoteList();
          if (isNew && settled()) addMessage("La casa", `${player.name} ha entrado en casa.`);
        },
        onRemove: (player) => {
          syncRemoteList();
          setRemoteBubbles((prev) => {
            const next = { ...prev };
            delete next[player.id];
            return next;
          });
          if (settled()) addMessage("La casa", `${player.name} se ha ido de casa.`);
        },
        onChat: (player, text) => {
          showRemoteBubble(player.id, text);
          addMessage(player.name, text);
        },
      });
    }
    // Un enlace con ?supabaseUrl=… podría apuntar a un proyecto ajeno:
    // no se conecta (ni se envía nombre o chat) sin confirmación expresa.
    const config = multiplayerRef.current.config;
    if (config.fromUrl && urlConnectionRef.current === "pending") {
      setPendingHost(config.host);
      return;
    }
    if (config.fromUrl && urlConnectionRef.current === "declined") return;
    multiplayerRef.current.start({
      name: cleanName,
      outfit: playerOutfit,
      pos: { ...playerRef.current.pos },
      facing: playerRef.current.facing,
      moving: false,
    });
  }, [addMessage, showRemoteBubble]);

  // Si ya tenías personaje guardado, entras en casa (multijugador) al abrir.
  useEffect(() => {
    if (sanitizeName(nameRef.current)) ensureMultiplayer(nameRef.current, outfitRef.current);
    return () => {
      multiplayerRef.current?.dispose();
      multiplayerRef.current = null;
    };
  }, [ensureMultiplayer]);

  useEffect(() => {
    if (!fullToast) return;
    const t = window.setTimeout(() => setFullToast(false), 8000);
    return () => window.clearTimeout(t);
  }, [fullToast]);

  // Migración: personaje guardado en el servidor de Muse y aún sin perfil
  // en este navegador → se importa a localStorage y se usa tal cual.
  useEffect(() => {
    if (!profile.data || initializedRef.current) return;
    initializedRef.current = true;
    const serverName = sanitizeName(profile.data.name);
    if (!serverName) return;
    // normalizeOutfit migra las camisetas antiguas al jersey más cercano.
    const serverOutfit = normalizeOutfit(profile.data);
    const mergedRecords = {
      bestPingpong: Math.max(recordsRef.current.bestPingpong, profile.data.bestPingpong),
      futbolinWins: Math.max(recordsRef.current.futbolinWins, profile.data.futbolinWins),
    };
    setName(serverName);
    setEnteredName(serverName);
    setOutfit(serverOutfit);
    setRecords(mergedRecords);
    saveLocalProfile({ name: serverName, outfit: serverOutfit, ...mergedRecords });
    ensureMultiplayer(serverName, serverOutfit);
  }, [profile.data, ensureMultiplayer]);

  const handleSaveProfile = useCallback(() => {
    const cleanName = sanitizeName(name);
    if (!cleanName) {
      setNameError("Escribe tu nombre para entrar en casa.");
      return;
    }
    setName(cleanName);
    setEnteredName(cleanName);
    saveLocalProfile({ name: cleanName, outfit, ...recordsRef.current });
    // Sincroniza con el servidor de Muse si existe; en GitHub Pages no hay
    // servidor y el fallo se ignora (manda localStorage).
    void api.saveProfile({ name: cleanName, ...outfit }).catch(() => {});
    ensureMultiplayer(cleanName, outfit);
    multiplayerRef.current?.updateProfile(cleanName, outfit);
    setModal(null);
    showPlayerBubble(`¡Hola! Soy ${cleanName}`);
  }, [name, outfit, ensureMultiplayer, showPlayerBubble]);

  // Personajes sólidos para colisiones y rutas: solo jugadores reales.
  const solidBlockers = useCallback(
    () => [...(multiplayerRef.current?.remotes.values() ?? [])].map((r) => ({ ...r.pos, radius: 16 })),
    [],
  );
  const solidPositions = useCallback(
    () => [...(multiplayerRef.current?.remotes.values() ?? [])].map((r) => r.pos),
    [],
  );

  const recordScore = useCallback((args: { pingpong?: number; futbolinWin?: boolean }) => {
    const next = {
      bestPingpong: Math.max(recordsRef.current.bestPingpong, args.pingpong ?? 0),
      futbolinWins: recordsRef.current.futbolinWins + (args.futbolinWin ? 1 : 0),
    };
    setRecords(next);
    saveLocalProfile({ name: sanitizeName(nameRef.current), outfit: outfitRef.current, ...next });
    void api.saveScore(args).catch(() => {});
  }, []);

  // Measure the game frame.
  useEffect(() => {
    const el = frameRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => {
      setFrameSize({ w: el.clientWidth, h: el.clientHeight });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Altura realmente visible: en Android la barra del navegador y el
  // teclado recortan la ventana; visualViewport da el alto útil y lo
  // publicamos como --app-h/--app-top para que la carcasa y los paneles
  // fijos quepan siempre (con el chat abierto, el juego se encoge y el
  // cuadro de escribir queda sobre el teclado). Sin visualViewport manda
  // el CSS (vh/svh/dvh con alternativas).
  useEffect(() => {
    const root = document.documentElement;
    const update = () => {
      const vv = window.visualViewport;
      const h = vv ? vv.height : window.innerHeight;
      const top = vv ? vv.offsetTop : 0;
      root.style.setProperty("--app-h", `${Math.round(h)}px`);
      root.style.setProperty("--app-top", `${Math.round(top)}px`);
    };
    update();
    window.addEventListener("resize", update);
    window.addEventListener("orientationchange", update);
    window.visualViewport?.addEventListener("resize", update);
    window.visualViewport?.addEventListener("scroll", update);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("orientationchange", update);
      window.visualViewport?.removeEventListener("resize", update);
      window.visualViewport?.removeEventListener("scroll", update);
      root.style.removeProperty("--app-h");
      root.style.removeProperty("--app-top");
    };
  }, []);

  // Video starts muted so autoplay is allowed; sound toggle unmutes it.
  useEffect(() => {
    const video = videoRef.current;
    if (video) {
      video.muted = true;
      void video.play().catch(() => {});
    }
  }, []);

  const toggleSound = () => {
    const next = !sound;
    setSound(next);
    const video = videoRef.current;
    if (video) {
      video.muted = !next;
      video.volume = 0.45;
      if (next) void video.play().catch(() => {});
    }
    if (next) window.setTimeout(() => blip(660, 0.1), 50);
  };

  const interact = useCallback(
    (spot: Spot) => {
      if (spot.id === "futbolin") setMinigame("futbolin");
      else if (spot.id === "pingpong") setMinigame("pingpong");
      else if (spot.id === "tv") {
        setTvOn((on) => {
          showPlayerBubble(on ? "Apago la tele un rato." : "¡A ver qué echan!");
          return !on;
        });
        blip(520, 0.15);
      } else if (spot.id === "cocina") {
        setCocinaFx(Date.now());
        showPlayerBubble(pick(DISHES));
        blip(740, 0.12);
        window.setTimeout(() => setCocinaFx(0), 4200);
      } else if (spot.id === "bano") {
        setBanoFx(Date.now());
        showPlayerBubble("¡Burbujas!");
        blip(920, 0.16);
        window.setTimeout(() => setBanoFx(0), 5200);
      }
    },
    [blip, showPlayerBubble],
  );
  const interactRef = useRef(interact);
  interactRef.current = interact;

  // Keyboard movement + E to interact.
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
      const key = e.key.toLowerCase();
      if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) e.preventDefault();
      if (key === "e" && !modalRef.current && !minigameRef.current) {
        const spot = SPOTS.find((s) => s.id === spotRef.current);
        if (spot) interactRef.current(spot);
      }
      if (!e.repeat && !modalRef.current && !minigameRef.current) {
        const dirs: Record<string, Pt> = {
          arrowleft: { x: -1, y: 0 }, a: { x: -1, y: 0 },
          arrowright: { x: 1, y: 0 }, d: { x: 1, y: 0 },
          arrowup: { x: 0, y: -1 }, w: { x: 0, y: -1 },
          arrowdown: { x: 0, y: 1 }, s: { x: 0, y: 1 },
        };
        const dir = dirs[key];
        if (dir) {
          const player = playerRef.current;
          player.path = [];
          player.dest = null;
          moveWithCollision(player.pos, dir.x * 17.6, dir.y * 14.4, solidBlockers());
          if (dir.x !== 0) player.facing = dir.x < 0 ? -1 : 1;
        }
      }
      keysRef.current.add(key);
      if (e.shiftKey) keysRef.current.add("shift");
    };
    const up = (e: KeyboardEvent) => {
      keysRef.current.delete(e.key.toLowerCase());
      if (!e.shiftKey) keysRef.current.delete("shift");
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, []);

  // Main game loop: movement, real players, camera, zone/spot detection.
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    // Follow a path from findPath. Segments are collision-free for the
    // feet, so walk them directly; if a corner cell or a person gets in
    // the way, slide with collision instead, and drop waypoints we are
    // already next to. `blocked` means no progress at all this frame.
    const stepActor = (
      pos: Pt,
      path: Pt[],
      speed: number,
      dt: number,
      blockers: Pt[] = [],
    ): { moving: boolean; facing: 1 | -1 | 0; blocked: boolean } => {
      // Corner clip left the feet in a non-walkable cell: step back
      // onto walkable floor before following the path any further.
      if (!isWalkable(pos)) {
        const escape = nearestWalkable(pos);
        if (escape) {
          const dx = escape.x - pos.x;
          const dy = escape.y - pos.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 1) {
            const step = Math.min(dist, speed * dt);
            pos.x += (dx / dist) * step;
            pos.y += (dy / dist) * step;
            return { moving: true, facing: dx < -2 ? -1 : dx > 2 ? 1 : 0, blocked: false };
          }
        }
      }
      let target = path[0];
      while (target && Math.hypot(target.x - pos.x, target.y - pos.y) < 6) {
        path.shift();
        target = path[0];
      }
      if (!target) return { moving: false, facing: 0, blocked: false };
      const dx = target.x - pos.x;
      const dy = target.y - pos.y;
      const dist = Math.hypot(dx, dy);
      const step = Math.min(dist, speed * dt);
      const mx = (dx / dist) * step;
      const my = (dy / dist) * step;
      const next = { x: pos.x + mx, y: pos.y + my };
      const facing = dx < -2 ? -1 : dx > 2 ? 1 : 0;
      if (isWalkable(next) && bodyClear(pos, next, blockers)) {
        pos.x = next.x;
        pos.y = next.y;
        return { moving: true, facing, blocked: false };
      }
      if (moveWithCollision(pos, mx, my, blockers)) {
        return { moving: true, facing, blocked: false };
      }
      if (dist < 30) {
        path.shift();
        return { moving: path.length > 0, facing: 0, blocked: false };
      }
      return { moving: false, facing: 0, blocked: true };
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const player = playerRef.current;
      const blocked = modalRef.current !== null || minigameRef.current !== null;

      // --- player movement
      let moving = false;
      if (!blocked) {
        const keys = keysRef.current;
        let kx = 0;
        let ky = 0;
        if (keys.has("arrowleft") || keys.has("a")) kx -= 1;
        if (keys.has("arrowright") || keys.has("d")) kx += 1;
        if (keys.has("arrowup") || keys.has("w")) ky -= 1;
        if (keys.has("arrowdown") || keys.has("s")) ky += 1;
        const running = keys.has("shift");
        const joy = joystickRef.current;
        const joyMag = Math.hypot(joy.x, joy.y);
        // Zona muerta pequeña para que el pulgar apoyado no mueva al personaje.
        const joyActive = joyMag > 0.14;
        if (kx !== 0 || ky !== 0 || joyActive) {
          player.path = [];
          player.dest = null;
          let vx: number;
          let vy: number;
          let speed: number;
          if (kx !== 0 || ky !== 0) {
            const len = Math.hypot(kx, ky);
            vx = kx / len;
            vy = ky / len;
            // Velocidades a 0,8× de las originales, misma proporción.
            speed = running ? 212 : 126.4;
          } else {
            vx = joy.x / joyMag;
            vy = joy.y / joyMag;
            // Analógico: empujón corto = pasitos, a fondo = correr (0,8×).
            const push = Math.min(1, (joyMag - 0.14) / 0.86);
            speed = 49.6 + 162.4 * Math.pow(push, 1.15);
          }
          moveWithCollision(player.pos, vx * speed * dt, vy * speed * 0.84 * dt, solidBlockers());
          if (Math.abs(vx) > 0.18) player.facing = vx < 0 ? -1 : 1;
          moving = true;
        } else if (player.path.length > 0) {
          const result = stepActor(player.pos, player.path, running ? 200 : 134.4, dt, solidBlockers());
          moving = result.moving;
          if (result.facing !== 0) player.facing = result.facing;
          if (result.blocked) {
            // A real player is standing in the way; if we are still
            // stuck after a moment, re-route around them.
            if (player.stuckSince === 0) player.stuckSince = now;
            else if (now - player.stuckSince > 1400 && player.dest) {
              player.path = findPath(player.pos, player.dest, solidPositions());
              player.stuckSince = 0;
            }
          } else {
            player.stuckSince = 0;
          }
          if (player.path.length === 0) player.dest = null;
        }
      }
      if (moving !== player.moving) {
        player.moving = moving;
        setPlayerMoving(moving);
      }

      // --- jugadores reales: interpolación suave entre posiciones de red
      const mp = multiplayerRef.current;
      if (mp) {
        for (const remote of mp.remotes.values()) {
          stepRemote(remote, dt, now);
          const el = remoteElRefs.current[remote.id];
          if (el) {
            el.style.transform = `translate(${remote.pos.x - 26}px, ${remote.pos.y - 66}px)`;
            el.style.zIndex = String(Math.round(remote.pos.y));
          }
          const flip = remoteFlipRefs.current[remote.id];
          if (flip) {
            flip.style.transform = `scaleX(${remote.facing})`;
            flip.classList.toggle("blob-walking", remote.movingVisual);
          }
        }
        // El gestor limita la frecuencia (~10/s y solo si te mueves).
        mp.maybeSendMove(player.pos, player.facing, moving);
      }

      // --- player DOM
      const playerEl = playerElRef.current;
      if (playerEl) {
        playerEl.style.transform = `translate(${player.pos.x - 27}px, ${player.pos.y - 70}px)`;
        playerEl.style.zIndex = String(Math.round(player.pos.y) + 2);
      }
      if (playerFlipRef.current) playerFlipRef.current.style.transform = `scaleX(${player.facing})`;

      // --- zone + spot detection
      const zone = zoneAt(player.pos);
      if (zone && zone.id !== zoneRef.current) {
        zoneRef.current = zone.id;
        if (!blocked) setZoneToast({ label: zone.label, key: Date.now() });
      }
      const spot =
        SPOTS.find((s) => Math.hypot(s.at.x - player.pos.x, s.at.y - player.pos.y) < s.radius) ?? null;
      if ((spot?.id ?? null) !== spotRef.current) {
        spotRef.current = spot?.id ?? null;
        setNearSpot(spot);
      }

      // --- camera
      const { w: fw, h: fh } = frameSizeRef.current;
      // Sin acercar, la casa se ve completa y centrada en cualquier
      // pantalla (también en vertical): la escala es la que hace caber
      // todo el escenario en el marco. Con «Acercar» la cámara sigue al
      // personaje a 2,15× esa escala.
      const contain = Math.min(fw / WORLD_W, fh / WORLD_H);
      const targetScale = zoomRef.current ? contain * 2.15 : contain;
      const follow = zoomRef.current;
      let targetCx = follow ? player.pos.x : WORLD_W / 2;
      let targetCy = follow ? player.pos.y - 30 : WORLD_H / 2;
      const halfW = fw / (2 * targetScale);
      const halfH = fh / (2 * targetScale);
      targetCx = halfW >= WORLD_W / 2 ? WORLD_W / 2 : Math.max(halfW, Math.min(WORLD_W - halfW, targetCx));
      targetCy = halfH >= WORLD_H / 2 ? WORLD_H / 2 : Math.max(halfH, Math.min(WORLD_H - halfH, targetCy));
      const cam = cameraRef.current;
      const ease = Math.min(1, dt * 4.5);
      cam.scale += (targetScale - cam.scale) * ease;
      cam.cx += (targetCx - cam.cx) * ease;
      cam.cy += (targetCy - cam.cy) * ease;
      if (worldRef.current) {
        worldRef.current.style.transform = `translate(${fw / 2 - cam.cx * cam.scale}px, ${fh / 2 - cam.cy * cam.scale}px) scale(${cam.scale})`;
      }

      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    if (!zoneToast) return;
    const t = window.setTimeout(() => setZoneToast(null), 2300);
    return () => window.clearTimeout(t);
  }, [zoneToast]);

  const tapFloor = (e: React.PointerEvent) => {
    if (modal || minigame) return;
    const target = e.target as HTMLElement;
    if (target.closest("button, input, [data-ui]")) return;
    const frame = frameRef.current;
    if (!frame) return;
    const rect = frame.getBoundingClientRect();
    const cam = cameraRef.current;
    const worldPt = {
      x: cam.cx + (e.clientX - rect.left - rect.width / 2) / cam.scale,
      y: cam.cy + (e.clientY - rect.top - rect.height / 2) / cam.scale,
    };
    const path = findPath(playerRef.current.pos, worldPt, solidPositions());
    if (path.length > 0) {
      playerRef.current.path = path;
      const end = path[path.length - 1];
      playerRef.current.dest = end ?? null;
      playerRef.current.stuckSince = 0;
      if (end) setRipple({ x: end.x, y: end.y, key: Date.now() });
    }
  };

  const sendChat = () => {
    const text = sanitizeChat(chatInput);
    if (!text) return;
    const now = performance.now();
    if (now - lastChatAtRef.current < 800) {
      setChatError("Espera un segundo entre mensajes…");
      return;
    }
    lastChatAtRef.current = now;
    setChatError("");
    setChatInput("");
    showPlayerBubble(text);
    addMessage(sanitizeName(name) || "Tú", text);
    blip(700, 0.08);
    // A quien esté conectado le llega por Supabase Realtime (o por el
    // transporte local de prueba). Si no hay nadie más, nadie responde:
    // solo hablan las personas reales que están en casa.
    multiplayerRef.current?.sendChat(text);
  };

  // Joystick virtual: la palanca sigue al pulgar dentro de la base y el
  // vector resultante (dirección + cuánto empujas) mueve al personaje.
  const updateJoystick = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const maxTravel = rect.width / 2 - 30;
    let dx = e.clientX - (rect.left + rect.width / 2);
    let dy = e.clientY - (rect.top + rect.height / 2);
    const dist = Math.hypot(dx, dy);
    if (dist > maxTravel) {
      dx = (dx / dist) * maxTravel;
      dy = (dy / dist) * maxTravel;
    }
    joystickRef.current = { x: dx / maxTravel, y: dy / maxTravel };
    if (joystickKnobRef.current) {
      joystickKnobRef.current.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    }
  };
  const resetJoystick = () => {
    joystickPointerRef.current = null;
    joystickRef.current = { x: 0, y: 0 };
    if (joystickKnobRef.current) {
      joystickKnobRef.current.style.transform = "translate(-50%, -50%)";
    }
  };

  const displayName = enteredName || sanitizeName(name) || "Tú";
  const population = remoteList.length + (enteredName ? 1 : 0);
  const presenceDot =
    connection.status === "connected"
      ? "bg-[#3fae5a]"
      : connection.status === "full"
        ? "bg-[#d64545]"
        : "bg-[#e8a33d]";

  return (
    <div className="app-shell flex flex-col overflow-hidden bg-[#d8d8e0] text-[#1d1d22]">
      {/* Header, La ofi style */}
      <header className="app-header mx-auto flex w-full max-w-[1400px] shrink-0 items-center justify-between gap-2">
        <div className="flex shrink-0 items-center gap-1.5 text-lg font-black leading-none tracking-tight min-[480px]:gap-2 min-[480px]:text-xl sm:text-[28px]" aria-label="La casa">
          <span>La</span>
          <span className="-rotate-2 rounded-xl border-2 border-[#1d1d22] bg-[#f4b8c9] px-2 py-0.5 shadow-[0_3px_0_#1d1d22] min-[480px]:px-2.5">
            casa
          </span>
        </div>
        <div className="flex min-w-0 gap-1.5 sm:gap-2">
          <button type="button" className="btn-hard min-h-10 whitespace-nowrap px-2 py-1.5 text-xs font-bold min-[480px]:px-4 min-[480px]:text-sm" onClick={() => setModal("personaje")}>
            Mi personaje
          </button>
          <button type="button" className="btn-hard min-h-10 whitespace-nowrap px-2 py-1.5 text-xs font-bold min-[480px]:px-4 min-[480px]:text-sm" onClick={() => setModal("ayuda")}>
            <span className="hidden h-5 w-5 items-center justify-center rounded-full bg-[#1d1d22] text-xs font-black text-white min-[420px]:flex">?</span>
            Cómo se juega
          </button>
        </div>
      </header>

      {/* Game frame */}
      <main className="mx-auto flex min-h-0 w-full max-w-[1400px] flex-1 flex-col justify-center">
        <div
          ref={frameRef}
          className="game-frame relative mx-auto min-h-0 touch-none overflow-hidden rounded-[20px] border-2 border-[#1d1d22] bg-[#d8d8e0] shadow-[0_6px_0_rgba(29,29,34,0.85)] sm:rounded-[26px]"
          onPointerDown={tapFloor}
          role="application"
          aria-label="La casa: toca el suelo para caminar, usa el joystick o las flechas del teclado"
        >
          {/* World: living video + characters, moved together by the camera */}
          <div
            ref={worldRef}
            className="absolute left-0 top-0 origin-top-left will-change-transform"
            style={{ width: WORLD_W, height: WORLD_H }}
          >
            <video
              ref={videoRef}
              src={casaVideo}
              poster={casaPoster}
              autoPlay
              muted
              loop
              playsInline
              className="absolute inset-0 h-full w-full object-cover [filter:saturate(1.07)_contrast(1.015)]"
              aria-label="La casa ilustrada, con sus muñequitos en cada estancia"
            />
            {ripple && (
              <div
                key={ripple.key}
                className="tap-ripple pointer-events-none absolute h-12 w-12 rounded-full border-4 border-[#1d1d22]/70"
                style={{ left: ripple.x, top: ripple.y, zIndex: 5 }}
                aria-hidden
              />
            )}
            {tvOn && (
              <div
                className="tv-glow pointer-events-none absolute rounded-[40px]"
                style={{
                  left: 552,
                  top: 552,
                  width: 236,
                  height: 118,
                  zIndex: 6,
                  background:
                    "radial-gradient(ellipse at center, rgba(150,200,255,0.85), rgba(244,184,201,0.45) 55%, transparent 75%)",
                }}
                aria-hidden
              />
            )}
            {cocinaFx > 0 &&
              [0, 1, 2].map((i) => (
                <div
                  key={`steam-${cocinaFx}-${i}`}
                  className="steam pointer-events-none absolute rounded-full bg-white/80 blur-[3px]"
                  style={{ left: 1252 + i * 30, top: 138, width: 22, height: 34, zIndex: 700, animationDelay: `${i * 0.45}s` }}
                  aria-hidden
                />
              ))}
            {banoFx > 0 &&
              [0, 1, 2, 3, 4, 5].map((i) => (
                <div
                  key={`bubble-${banoFx}-${i}`}
                  className="rise-bubble pointer-events-none absolute rounded-full border-2 border-white bg-white/50"
                  style={{
                    left: 1438 + (i % 3) * 20,
                    top: 548 - Math.floor(i / 3) * 26,
                    width: 16 + (i % 3) * 7,
                    height: 16 + (i % 3) * 7,
                    zIndex: 700,
                    animationDelay: `${i * 0.32}s`,
                  }}
                  aria-hidden
                />
              ))}

            {/* Jugadores reales conectados */}
            {remoteList.map((remote) => (
              <div
                key={remote.id}
                ref={(el) => {
                  remoteElRefs.current[remote.id] = el;
                }}
                className="pointer-events-none absolute left-0 top-0"
                style={{ width: 52, height: 73 }}
              >
                {remoteBubbles[remote.id] && (
                  <div
                    key={remoteBubbles[remote.id]?.key}
                    className="chat-bubble absolute bottom-[calc(100%+34px)] left-1/2 z-20 w-max max-w-[190px] -translate-x-1/2 rounded-2xl border-2 border-[#1d1d22] bg-white px-3 py-1.5 text-center text-[15px] font-semibold leading-snug shadow-[0_3px_0_#1d1d22]"
                  >
                    {remoteBubbles[remote.id]?.text}
                  </div>
                )}
                <div className="absolute -top-7 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-full border border-[#5c4a38]/70 bg-[#e3f0fb]/90 px-2.5 py-0.5 text-[14px] font-extrabold leading-none text-[#3d2f22] shadow-[0_2px_5px_rgba(92,74,56,0.25)]">
                  {remote.name}
                </div>
                <div className="absolute bottom-[-5px] left-1/2 h-3.5 w-12 -translate-x-1/2 rounded-full bg-[#5c4a38]/25 blur-[4px]" aria-hidden />
                <div
                  ref={(el) => {
                    remoteFlipRefs.current[remote.id] = el;
                  }}
                  className="h-full w-full"
                >
                  <Blob outfit={remote.outfit} title={remote.name} />
                </div>
              </div>
            ))}

            {/* Player: solo apareces en casa tras entrar con tu nombre */}
            {enteredName && (
            <div ref={playerElRef} className="absolute left-0 top-0" style={{ width: 54, height: 76 }}>
              {playerBubble && (
                <div
                  key={playerBubble.key}
                  className={`chat-bubble absolute left-1/2 z-20 w-max max-w-[210px] -translate-x-1/2 rounded-2xl border-2 border-[#1d1d22] bg-[#fff7cf] px-3 py-1.5 text-center text-[15px] font-semibold leading-snug shadow-[0_3px_0_#1d1d22] bottom-[calc(100%+36px)]`}
                >
                  {playerBubble.text}
                </div>
              )}
              <div className="absolute -top-7 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-full border border-[#5c4a38]/70 bg-[#f9d7e0]/90 px-2.5 py-0.5 text-[14px] font-extrabold leading-none text-[#3d2f22] shadow-[0_2px_5px_rgba(92,74,56,0.25)]">
                {displayName}
              </div>
              <div className="absolute bottom-[-6px] left-1/2 h-4 w-13 -translate-x-1/2 rounded-full bg-[#5c4a38]/25 blur-[4px]" aria-hidden />
              <div ref={playerFlipRef} className="h-full w-full">
                <div className={`h-full w-full ${playerMoving ? "blob-walking" : ""}`}>
                  <Blob outfit={outfit} title="Tu personaje" />
                </div>
              </div>
            </div>
            )}
            {/* Grano de papel y velo cálido sobre todo el mundo —vídeo y
                muñequitos por igual— para que parezcan dibujados en la
                misma hoja de la ilustración. */}
            <div
              className="pointer-events-none absolute inset-0 opacity-[0.05] mix-blend-overlay"
              style={{
                zIndex: 940,
                backgroundImage:
                  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2'/%3E%3C/filter%3E%3Crect width='180' height='180' filter='url(%23n)'/%3E%3C/svg%3E\")",
              }}
              aria-hidden
            />
            <div
              className="pointer-events-none absolute inset-0 mix-blend-multiply"
              style={{
                zIndex: 941,
                background:
                  "radial-gradient(ellipse at center, rgba(255,244,214,0.05) 55%, rgba(122,96,64,0.10) 100%)",
              }}
              aria-hidden
            />
          </div>

          {/* Fixed UI inside the frame */}
          <div className="absolute left-2 top-2 z-30 flex gap-1.5 sm:left-3 sm:top-3 sm:gap-2" data-ui>
            <button
              type="button"
              className={`btn-hard min-h-10 whitespace-nowrap px-2.5 py-1.5 text-xs font-extrabold min-[480px]:px-3 min-[480px]:text-sm ${zoom ? "" : "bg-[#f7e8a0]"}`}
              onClick={() => setZoom((z) => !z)}
              aria-pressed={zoom}
              aria-label={zoom ? "Alejar: ver toda la casa" : "Acercar la cámara a tu personaje"}
            >
              {zoom ? "Alejar" : "Acercar"}
            </button>
            <button
              type="button"
              className={`btn-hard min-h-10 whitespace-nowrap px-2.5 py-1.5 text-xs font-extrabold min-[480px]:px-3 min-[480px]:text-sm ${sound ? "bg-[#f7e8a0]" : ""}`}
              onClick={toggleSound}
              aria-pressed={sound}
              aria-label={sound ? "Silenciar el ambiente de la casa" : "Activar el sonido ambiente de la casa"}
            >
              <span>
                Sonido<span className="hidden min-[480px]:inline">{sound ? ": sí" : ": no"}</span>
              </span>
            </button>
          </div>

          <div className="absolute right-2 top-2 z-30 max-w-[52vw] sm:right-3 sm:top-3" data-ui>
            <button
              type="button"
              className="btn-hard min-h-10 max-w-full rounded-full px-2.5 py-1.5 text-xs font-extrabold min-[480px]:px-3 min-[480px]:text-sm"
              onClick={() => setPresenceOpen((o) => !o)}
              aria-expanded={presenceOpen}
              aria-label={
                connection.status === "connected"
                  ? population <= 1
                    ? "Conectado: solo tú en casa. Ver quién está"
                    : `Conectado: ${population} personas en casa. Ver quién está`
                  : connection.status === "full"
                    ? "La casa está llena. Ver detalles"
                    : connection.status === "reconnecting"
                      ? "Sin conexión, reconectando. Solo tú en casa. Ver detalles"
                      : connection.status === "connecting"
                        ? "Conectando. Ver quién está en casa"
                        : "Sin conexión. Solo tú en casa. Ver detalles"
              }
            >
              <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${presenceDot}`} aria-hidden />
              {connection.status === "connected" ? (
                <>
                  <span className="hidden sm:inline">{connection.simulated ? "Prueba local · " : "Conectado · "}</span>
                  {population <= 1 ? "Solo tú en casa" : `${population} en casa`}
                </>
              ) : connection.status === "full" ? (
                "Casa llena"
              ) : connection.status === "reconnecting" ? (
                <>
                  <span className="hidden sm:inline">Sin conexión · </span>Solo tú
                </>
              ) : connection.status === "connecting" ? (
                "Conectando…"
              ) : enteredName ? (
                <>
                  <span className="hidden sm:inline">Sin conexión · </span>Solo tú en casa
                </>
              ) : (
                "Sin conexión"
              )}
            </button>
            {presenceOpen && (
              <div className="presence-panel absolute right-0 top-full mt-2 w-64 max-w-[calc(100vw-1.5rem)] rounded-2xl border-2 border-[#1d1d22] bg-white p-3 shadow-[0_4px_0_#1d1d22]">
                <p className="mb-1.5 text-xs font-extrabold uppercase tracking-wide text-neutral-500">
                  Jugadores conectados
                </p>
                <ul className="space-y-1.5 text-sm font-semibold">
                  {enteredName && (
                    <li className="flex items-center gap-2">
                      <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${presenceDot}`} aria-hidden /> {enteredName} (tú)
                    </li>
                  )}
                  {remoteList.map((remote) => (
                    <li key={remote.id} className="flex items-center gap-2">
                      <span className="h-2.5 w-2.5 rounded-full bg-[#3fae5a]" aria-hidden /> {remote.name}
                    </li>
                  ))}
                </ul>
                {!enteredName && (
                  <p className="mt-2 text-xs leading-snug text-neutral-500">
                    Pon tu nombre en «Mi personaje» para entrar en casa. Solo aparecen las
                    personas reales que han entrado con su nombre.
                  </p>
                )}
                {connection.status === "solo" && enteredName && (
                  <p className="mt-2 text-xs leading-snug text-neutral-500">
                    Sin conexión con el resto de la casa: ahora mismo solo estás tú. Cuando la
                    conexión esté activa, aquí verás a las personas reales que entren con su
                    nombre.
                  </p>
                )}
                {connection.status === "connected" && connection.simulated && (
                  <p className="mt-2 text-xs leading-snug text-neutral-500">
                    Modo de prueba local: abre el juego en otra pestaña con ?simulado=1 y tu otro
                    personaje aparecerá aquí.
                  </p>
                )}
                {connection.status === "connected" && !connection.simulated && remoteList.length === 0 && (
                  <p className="mt-2 text-xs leading-snug text-neutral-500">
                    Todavía no ha entrado nadie más. Comparte el enlace del juego y quien entre
                    con su nombre aparecerá paseando por casa.
                  </p>
                )}
                {connection.status === "reconnecting" && (
                  <p className="mt-2 text-xs leading-snug text-neutral-500">
                    Se ha perdido la conexión y estamos reconectando. Mientras tanto solo
                    apareces tú en casa.
                  </p>
                )}
                {connection.status === "full" && (
                  <p className="mt-2 text-xs leading-snug text-neutral-500">
                    La casa está llena ahora mismo ({MAX_PLAYERS} personas). Puedes seguir
                    paseando por casa y probar a entrar dentro de un rato recargando la página.
                  </p>
                )}
              </div>
            )}
          </div>

          {pendingHost && (
            <div
              className="presence-panel fixed left-1/2 z-50 w-[min(440px,calc(100vw-1.5rem))] -translate-x-1/2 rounded-3xl border-2 border-[#1d1d22] bg-white p-4 shadow-[0_5px_0_#1d1d22]"
              style={{ top: "calc(var(--app-top, 0px) + 3.5rem)" }}
              role="alertdialog"
              aria-label="Confirmar conexión multijugador"
              data-ui
            >
              <p className="font-extrabold">¿Conectar a este proyecto de Supabase?</p>
              <p className="mt-1 text-sm leading-snug text-neutral-600">
                El enlace que has abierto indica un servidor multijugador distinto del habitual
                (<span className="font-bold text-[#1d1d22]">{pendingHost}</span>). Si conectas, tu
                nombre, tu personaje y tus mensajes de chat irán a ese proyecto. Si no lo
                reconoces, no conectes.
              </p>
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  className="btn-hard flex-1 bg-[#f7e8a0] px-3 py-2 font-extrabold"
                  onClick={() => {
                    urlConnectionRef.current = "accepted";
                    setPendingHost(null);
                    ensureMultiplayer(nameRef.current, outfitRef.current);
                  }}
                >
                  Sí, conectar
                </button>
                <button
                  type="button"
                  className="btn-hard flex-1 px-3 py-2 font-extrabold"
                  onClick={() => {
                    urlConnectionRef.current = "declined";
                    setPendingHost(null);
                  }}
                >
                  No conectar
                </button>
              </div>
            </div>
          )}

          {fullToast && (
            <div
              className="zone-toast absolute left-1/2 top-14 z-30 w-max max-w-[calc(100%-1rem)] -translate-x-1/2 rounded-2xl border-2 border-[#1d1d22] bg-[#fff7cf] px-4 py-2 text-center text-sm font-extrabold shadow-[0_3px_0_#1d1d22]"
              role="status"
            >
              La casa está llena ahora mismo. Puedes pasear por casa y probar a entrar dentro de
              un rato.
            </div>
          )}

          {zoneToast && (
            <div
              key={zoneToast.key}
              className="zone-toast pointer-events-none absolute left-1/2 top-14 z-30 max-w-[calc(100%-1rem)] -translate-x-1/2 whitespace-nowrap rounded-full border-2 border-[#1d1d22] bg-white px-4 py-1 text-sm font-extrabold shadow-[0_3px_0_#1d1d22] min-[480px]:text-base"
              role="status"
            >
              {zoneToast.label}
            </div>
          )}

          {/* Chat, bottom-left */}
          <div className="absolute bottom-2 left-2 z-30 sm:bottom-3 sm:left-3" data-ui>
            {chatOpen && (
              <div className="chat-panel mb-2 flex w-[min(300px,calc(100vw-1rem))] flex-col rounded-2xl border-2 border-[#1d1d22] bg-white p-3 shadow-[0_4px_0_#1d1d22]">
                <div className="chat-messages mb-2 min-h-0 space-y-1 overflow-y-auto text-sm" aria-live="polite">
                  {messages.length === 0 && <p className="text-neutral-500">Saluda a quien esté en casa…</p>}
                  {messages.map((m, i) => (
                    <p key={i}>
                      <strong>{m.who}:</strong> {m.text}
                    </p>
                  ))}
                </div>
                <form
                  className="flex shrink-0 gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    sendChat();
                  }}
                >
                  <input
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder="Escribe algo…"
                    aria-label="Mensaje de chat"
                    maxLength={120}
                    className="min-w-0 flex-1 rounded-xl border-2 border-[#1d1d22] px-3 py-2 text-base outline-none focus:bg-[#fff7cf]"
                  />
                  <button type="submit" className="btn-hard shrink-0 bg-[#f7e8a0] px-3 py-1.5 text-sm font-extrabold">
                    Enviar
                  </button>
                </form>
                {chatError && (
                  <p className="mt-1.5 text-xs font-semibold text-[#b3261e]" role="alert">
                    {chatError}
                  </p>
                )}
              </div>
            )}
            <button
              type="button"
              className={`btn-hard min-h-11 px-4 py-2 font-extrabold ${chatOpen ? "bg-[#f4b8c9]" : ""}`}
              onClick={() => setChatOpen((o) => !o)}
              aria-expanded={chatOpen}
            >
              Chat
            </button>
          </div>

          {/* Joystick analógico, abajo a la derecha: en pantallas táctiles y
              estrechas sustituye a las flechas; en escritorio manda el
              teclado y no se muestra. Tocar el suelo sigue funcionando. */}
          {enteredName && !modal && !minigame && !chatOpen && (
            <div
              data-ui
              role="application"
              aria-label="Joystick para moverte: arrastra la palanca en la dirección que quieras; cuanto más la empujes, más rápido caminas"
              className="joystick-size absolute bottom-3 right-3 z-30 hidden touch-none select-none rounded-full border-2 border-[#1d1d22]/80 bg-white/35 shadow-[0_4px_14px_rgba(29,29,34,0.25)] backdrop-blur-[2px] max-[900px]:block [@media(pointer:coarse)]:block sm:bottom-4 sm:right-4"
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                joystickPointerRef.current = e.pointerId;
                e.currentTarget.setPointerCapture(e.pointerId);
                updateJoystick(e);
              }}
              onPointerMove={(e) => {
                if (joystickPointerRef.current === e.pointerId) updateJoystick(e);
              }}
              onPointerUp={(e) => {
                if (joystickPointerRef.current === e.pointerId) resetJoystick();
              }}
              onPointerCancel={resetJoystick}
              onContextMenu={(e) => e.preventDefault()}
            >
              <span className="absolute left-1/2 top-1.5 -translate-x-1/2 text-[11px] font-black text-[#1d1d22]/45" aria-hidden>▲</span>
              <span className="absolute bottom-1.5 left-1/2 -translate-x-1/2 text-[11px] font-black text-[#1d1d22]/45" aria-hidden>▼</span>
              <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[11px] font-black text-[#1d1d22]/45" aria-hidden>◀</span>
              <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[11px] font-black text-[#1d1d22]/45" aria-hidden>▶</span>
              <div
                ref={joystickKnobRef}
                className="absolute left-1/2 top-1/2 h-[44%] w-[44%] rounded-full border-2 border-[#1d1d22] bg-[#f7e8a0] shadow-[0_3px_0_#1d1d22]"
                style={{ transform: "translate(-50%, -50%)" }}
                aria-hidden
              >
                <span className="absolute left-1/2 top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#1d1d22]/15" />
              </div>
            </div>
          )}

          {/* Botón táctil de interacción: aparece solo cerca de un elemento
              interactivo, grande y fijo sobre el joystick (sin taparlo ni
              tapar el chat). En escritorio sigue valiendo la tecla E. */}
          {nearSpot && enteredName && !modal && !minigame && !chatOpen && (
            <div className="interact-btn-wrap absolute bottom-6 right-6 z-30" data-ui>
              <button
                type="button"
                className="btn-hard min-h-12 max-w-[calc(100vw-1.5rem)] bg-[#f7e8a0] px-4 py-2.5 text-center text-base font-extrabold leading-tight shadow-[0_4px_0_#1d1d22] min-[480px]:px-5 min-[480px]:py-3 min-[480px]:text-lg"
                onClick={() => interact(nearSpot)}
                aria-label={`${nearSpot.id === "tv" && tvOn ? "Apagar la tele" : nearSpot.label} (toca el botón o pulsa la tecla E)`}
              >
                ▶ {nearSpot.id === "tv" && tvOn ? "Apagar la tele" : nearSpot.label}
                <span className="hidden text-sm font-bold text-neutral-500 md:inline">· E</span>
              </button>
            </div>
          )}

          {/* Minigames */}
          {minigame === "futbolin" && (
            <Futbolin
              onClose={() => setMinigame(null)}
              blip={blip}
              onWin={() => recordScore({ futbolinWin: true })}
            />
          )}
          {minigame === "pingpong" && (
            <PingPong
              onClose={() => setMinigame(null)}
              blip={blip}
              best={records.bestPingpong}
              onScore={(score) => recordScore({ pingpong: score })}
            />
          )}

          {/* Mi personaje modal */}
          {modal === "personaje" && (
            <div className="modal-overlay bg-black/30" data-ui>
              <div className="modal-panel character-panel w-full max-w-[620px] rounded-3xl border-2 border-[#1d1d22] bg-white p-3 shadow-[0_6px_0_#1d1d22] sm:p-5">
                <h2 className="mb-3 text-xl font-extrabold">Mi personaje</h2>
                <div className="flex flex-col gap-3 sm:flex-row sm:gap-4">
                  <div className="character-preview mx-auto flex shrink-0 items-end justify-center rounded-3xl border-2 border-[#1d1d22] bg-[#f6c3d2] p-2 sm:p-3">
                    <div className="h-full">
                      <Blob outfit={outfit} title="Vista previa de tu personaje" />
                    </div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <label htmlFor="nombre" className="mb-1 block text-sm font-extrabold">
                      Tu nombre
                    </label>
                    <input
                      id="nombre"
                      maxLength={24}
                      autoComplete="off"
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value);
                        setNameError("");
                      }}
                      placeholder="¿Cómo te llamas?"
                      className="w-full rounded-xl border-2 border-[#1d1d22] px-3 py-2 text-base font-semibold outline-none focus:bg-[#fff7cf]"
                    />
                    {nameError && (
                      <p className="mt-1 text-sm font-semibold text-[#b3261e]" role="alert">
                        {nameError}
                      </p>
                    )}
                    <div className="mt-3 flex flex-wrap gap-1.5" role="tablist" aria-label="Accesorios">
                      {(Object.keys(ACCESSORIES) as Array<keyof Outfit>).map((key) => (
                        <button
                          key={key}
                          type="button"
                          role="tab"
                          aria-selected={tab === key}
                          className={`btn-hard min-h-9 px-2 py-1 text-xs font-bold sm:px-3 sm:text-sm ${tab === key ? "bg-[#1d1d22] text-white" : ""}`}
                          onClick={() => setTab(key)}
                        >
                          {ACCESSORIES[key].tab}
                        </button>
                      ))}
                    </div>
                    <div className="options-grid mt-3 grid grid-cols-4 gap-1.5 sm:gap-2">
                      {ACCESSORIES[tab].options.map((option) => {
                        const preview: Outfit = { ...EMPTY_OUTFIT, [tab]: option.id };
                        const selected = outfit[tab] === option.id;
                        return (
                          <button
                            key={option.id}
                            type="button"
                            aria-pressed={selected}
                            aria-label={`${ACCESSORIES[tab].tab}: ${option.label}`}
                            className={`option-btn flex flex-col items-center gap-1 rounded-2xl border-2 p-2 ${
                              selected
                                ? "border-[#1d1d22] bg-[#fff7cf] shadow-[0_3px_0_#1d1d22]"
                                : "border-neutral-300 bg-white hover:border-[#1d1d22]"
                            }`}
                            onClick={() => setOutfit((prev) => ({ ...prev, [tab]: option.id }))}
                          >
                            <span className="option-icon">
                              <Blob outfit={preview} title={option.label} />
                            </span>
                            <span className="text-center text-[11px] font-bold leading-tight sm:text-xs">{option.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
                <div className="character-footer mt-4 flex flex-wrap items-center justify-between gap-3">
                  <p className="min-w-[170px] flex-1 text-sm text-neutral-500">
                    {records.bestPingpong > 0 || records.futbolinWins > 0
                      ? `Récord ping pong: ${records.bestPingpong} · Partidos de futbolín ganados: ${records.futbolinWins}`
                      : "Tu nombre se verá sobre tu muñequito."}
                  </p>
                  <button
                    type="button"
                    className="btn-hard min-h-11 shrink-0 bg-[#f7e8a0] px-6 py-2 text-lg font-extrabold"
                    onClick={handleSaveProfile}
                  >
                    Guardar
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Cómo se juega modal */}
          {modal === "ayuda" && (
            <div className="modal-overlay bg-black/35" data-ui>
              <div className="modal-panel help-panel w-full max-w-[520px] rounded-3xl border-2 border-[#1d1d22] bg-[#23232b] p-4 text-white shadow-[0_6px_0_#1d1d22] sm:p-6">
                <h2 className="mb-3 text-xl font-extrabold sm:text-2xl">Cómo se juega</h2>
                <ul className="help-list space-y-2 text-sm font-medium leading-snug sm:space-y-2.5 sm:text-base">
                  <li>Muévete con las flechas del teclado o tocando el suelo. En el móvil, arrastra el joystick de la esquina: cuanto más lo empujes, más rápido caminas (a fondo, corres).</li>
                  <li>Con Mayús corres.</li>
                  <li>Mi personaje: tu nombre y tus accesorios.</li>
                  <li>Chat, abajo a la izquierda: habla con quien esté en casa.</li>
                  <li>
                    Si hay más gente conectada, la verás pasear por casa con su nombre en azul y
                    podréis hablar por el chat. Arriba a la derecha ves quién está dentro.
                  </li>
                  <li>Acércate a los minijuegos para jugar: futbolín, ping pong, la tele, la cocina y la bañera. Cuando estés cerca aparecerá un botón grande con la acción: tócalo para jugar (en el ordenador también vale la tecla E).</li>
                  <li>La casa se ve entera y centrada; con «Acercar» la cámara te sigue de cerca y con «Alejar» vuelves a verla completa. En el móvil, en horizontal se ve más grande.</li>
                </ul>
                <button
                  type="button"
                  className="btn-hard mt-5 min-h-11 w-full bg-[#f7e8a0] px-6 py-2.5 text-lg font-extrabold"
                  onClick={() => setModal(null)}
                >
                  ¡A explorar la casa!
                </button>
              </div>
            </div>
          )}
        </div>
      </main>

      <footer className="app-footer mx-auto w-full max-w-[1400px] shrink-0 py-2.5 text-center text-sm font-medium text-[#5c5c66]">
        Flechas o WASD para moverte · Mayús para correr · en el móvil, el joystick de la esquina · toca el botón de acción o pulsa E para interactuar · toca el suelo para caminar hasta allí
      </footer>
    </div>
  );
}
