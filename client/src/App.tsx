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
  randomNpcSpot,
  stepAsidePoint,
  zoneAt,
  type Pt,
  type Spot,
} from "./game/world";

interface Npc {
  id: string;
  name: string;
  outfit: Outfit;
  pos: Pt;
  path: Pt[];
  pauseUntil: number;
  facing: 1 | -1;
  blockedSince: number;
  asideCooldownUntil: number;
}

const NPC_DEFS: Array<{ id: string; name: string; outfit: Outfit; start: Pt }> = [
  { id: "marta", name: "Marta", outfit: { head: "gorra", neck: "nada", shirt: "jersey-arbol", backpack: "nada" }, start: { x: 760, y: 255 } },
  { id: "leo", name: "Leo", outfit: { head: "cascos", neck: "nada", shirt: "jersey-copos", backpack: "mochila-verde" }, start: { x: 1148, y: 318 } },
  { id: "sofia", name: "Sofía", outfit: { head: "cuernos-reno", neck: "bufanda-navidena", shirt: "jersey-reno", backpack: "mochila-rosa" }, start: { x: 493, y: 480 } },
];

const NPC_PHRASES = [
  "Qué bien se está en esta casa.",
  "¿Alguien se apunta a un futbolín?",
  "La cocina huele de maravilla.",
  "Me encanta la zona de la tele.",
  "Luego me echo un baño de burbujas.",
  "¿Has visto qué luz entra en el salón?",
  "Ping pong después, ¿vale?",
  "Esta casa es mi sitio favorito.",
];
const NPC_REPLIES = [
  "¡Hola! Qué alegría verte por casa.",
  "Totalmente de acuerdo.",
  "Jaja, ¡buenísimo!",
  "¿Te apetece un partido luego?",
  "Yo estaba pensando lo mismo.",
  "Cuéntame más…",
];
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
  const [npcBubbles, setNpcBubbles] = useState<Record<string, { text: string; key: number }>>({});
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
  const npcElRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const npcFlipRefs = useRef<Record<string, HTMLDivElement | null>>({});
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
  const npcsRef = useRef<Npc[]>(
    NPC_DEFS.map((d) => ({
      id: d.id, name: d.name, outfit: d.outfit, pos: { ...d.start }, path: [],
      pauseUntil: 0, facing: 1, blockedSince: 0, asideCooldownUntil: 0,
    })),
  );
  const keysRef = useRef<Set<string>>(new Set());
  const dpadRef = useRef<Pt>({ x: 0, y: 0 });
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

  const showNpcBubble = useCallback((npc: Npc, text: string) => {
    setNpcBubbles((prev) => ({ ...prev, [npc.id]: { text, key: Date.now() + Math.random() } }));
    window.setTimeout(() => {
      setNpcBubbles((prev) => {
        const next = { ...prev };
        delete next[npc.id];
        return next;
      });
    }, 4200);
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
  // Sin claves de Supabase (o sin conexión) el gestor queda en «solo» y el
  // juego funciona como siempre, con Marta, Leo y Sofía de compañeros.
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
    saveLocalProfile({ name: cleanName, outfit, ...recordsRef.current });
    // Sincroniza con el servidor de Muse si existe; en GitHub Pages no hay
    // servidor y el fallo se ignora (manda localStorage).
    void api.saveProfile({ name: cleanName, ...outfit }).catch(() => {});
    ensureMultiplayer(cleanName, outfit);
    multiplayerRef.current?.updateProfile(cleanName, outfit);
    setModal(null);
    showPlayerBubble(`¡Hola! Soy ${cleanName}`);
    if ((multiplayerRef.current?.remotes.size ?? 0) === 0) {
      window.setTimeout(() => showNpcBubble(pick(npcsRef.current), "¡Hola! Pasa, pasa."), 1400);
    }
  }, [name, outfit, ensureMultiplayer, showPlayerBubble, showNpcBubble]);

  // Personajes sólidos para colisiones y rutas: compañeros y jugadores reales.
  const solidBlockers = useCallback(
    () => [
      ...npcsRef.current.map((n) => ({ ...n.pos, radius: 18 })),
      ...[...(multiplayerRef.current?.remotes.values() ?? [])].map((r) => ({ ...r.pos, radius: 16 })),
    ],
    [],
  );
  const solidPositions = useCallback(
    () => [
      ...npcsRef.current.map((n) => n.pos),
      ...[...(multiplayerRef.current?.remotes.values() ?? [])].map((r) => r.pos),
    ],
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

  // Ambient NPC chatter.
  useEffect(() => {
    const id = window.setInterval(() => {
      if (modalRef.current || minigameRef.current) return;
      if (Math.random() < 0.75) showNpcBubble(pick(npcsRef.current), pick(NPC_PHRASES));
    }, 13000);
    return () => window.clearInterval(id);
  }, [showNpcBubble]);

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
          moveWithCollision(player.pos, dir.x * 22, dir.y * 18, solidBlockers());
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

  // Main game loop: movement, NPCs, camera, zone/spot detection.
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
        let vx = dpadRef.current.x;
        let vy = dpadRef.current.y;
        if (keys.has("arrowleft") || keys.has("a")) vx -= 1;
        if (keys.has("arrowright") || keys.has("d")) vx += 1;
        if (keys.has("arrowup") || keys.has("w")) vy -= 1;
        if (keys.has("arrowdown") || keys.has("s")) vy += 1;
        const running = keys.has("shift");
        if (vx !== 0 || vy !== 0) {
          player.path = [];
          player.dest = null;
          const len = Math.hypot(vx, vy);
          const speed = running ? 265 : 158;
          moveWithCollision(player.pos, (vx / len) * speed * dt, (vy / len) * speed * 0.84 * dt, solidBlockers());
          if (vx !== 0) player.facing = vx < 0 ? -1 : 1;
          moving = true;
        } else if (player.path.length > 0) {
          const result = stepActor(player.pos, player.path, running ? 250 : 168, dt, solidBlockers());
          moving = result.moving;
          if (result.facing !== 0) player.facing = result.facing;
          if (result.blocked) {
            // Someone is standing in the way: they step aside (below);
            // if we are still stuck after a moment, re-route.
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

      // --- NPC wandering. They pause only in open spots inside rooms,
      // never in doorways or corridors, and they are solid — so when
      // the player comes close or their route is blocked, they step
      // aside to a nearby point further from the player instead of
      // parking where the player needs to pass.
      const wanderPath = (npc: Npc): Pt[] => {
        for (let tries = 0; tries < 12; tries++) {
          const remotePositions = [...(multiplayerRef.current?.remotes.values() ?? [])].map((r) => r.pos);
          const target = randomNpcSpot([
            player.pos,
            ...npcsRef.current.filter((n) => n !== npc).map((n) => n.pos),
            ...remotePositions,
          ]);
          const path = findPath(npc.pos, target, [
            player.pos,
            ...npcsRef.current.filter((n) => n !== npc).map((n) => n.pos),
            ...remotePositions,
          ]);
          const end = path[path.length - 1];
          if (end && Math.hypot(end.x - target.x, end.y - target.y) < 20) return path;
        }
        return [];
      };
      const stepAside = (npc: Npc): boolean => {
        if (now < npc.asideCooldownUntil) return false;
        const aside = stepAsidePoint(npc.pos, player.pos);
        if (!aside) return false;
        npc.path = [aside];
        npc.pauseUntil = 0;
        npc.asideCooldownUntil = now + 2600;
        return true;
      };
      for (const npc of npcsRef.current) {
        let npcMoving = false;
        const distToPlayer = Math.hypot(npc.pos.x - player.pos.x, npc.pos.y - player.pos.y);
        if (distToPlayer < 92) {
          // Yield the corridor unless already heading away from the
          // player: a visitor ambling the same way at half speed, or
          // queued behind another visitor, must not wall the player in.
          const heading = npc.path[npc.path.length - 1];
          const headingAway =
            heading !== undefined &&
            Math.hypot(heading.x - player.pos.x, heading.y - player.pos.y) > distToPlayer + 60 &&
            now >= npc.pauseUntil;
          if (!headingAway) stepAside(npc);
        }
        if (now >= npc.pauseUntil) {
          if (npc.path.length === 0) {
            npc.path = wanderPath(npc);
            if (npc.path.length === 0) npc.pauseUntil = now + 1500;
          }
          const others = [
            { ...player.pos, radius: 30 },
            ...npcsRef.current.filter((n) => n !== npc).map((n) => ({ ...n.pos, radius: 24 })),
            ...[...(multiplayerRef.current?.remotes.values() ?? [])].map((r) => ({ ...r.pos, radius: 24 })),
          ];
          const result = stepActor(npc.pos, npc.path, now < npc.asideCooldownUntil ? 95 : 56, dt, others);
          npcMoving = result.moving;
          if (result.facing !== 0) npc.facing = result.facing;
          if (result.blocked) {
            if (npc.blockedSince === 0) npc.blockedSince = now;
            else if (now - npc.blockedSince > 700) {
              npc.blockedSince = 0;
              if (!stepAside(npc)) {
                npc.path = wanderPath(npc);
                if (npc.path.length === 0) npc.pauseUntil = now + 900 + Math.random() * 1400;
              }
            }
          } else {
            npc.blockedSince = 0;
          }
          if (npc.path.length === 0 && !npcMoving && !result.blocked) {
            npc.pauseUntil = now + 2200 + Math.random() * 4200;
          }
        }
        const el = npcElRefs.current[npc.id];
        if (el) {
          el.style.transform = `translate(${npc.pos.x - 26}px, ${npc.pos.y - 66}px)`;
          el.style.zIndex = String(Math.round(npc.pos.y));
        }
        const flip = npcFlipRefs.current[npc.id];
        if (flip) {
          flip.style.transform = `scaleX(${npc.facing})`;
          flip.classList.toggle("blob-walking", npcMoving);
        }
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
        playerEl.style.transform = `translate(${player.pos.x - 29}px, ${player.pos.y - 74}px)`;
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
      const contain = Math.min(fw / WORLD_W, fh / WORLD_H);
      const cover = Math.max(fw / WORLD_W, fh / WORLD_H);
      const portrait = fw < fh * 1.15;
      const targetScale = zoomRef.current ? Math.max(contain * 2.15, cover * 1.25) : portrait ? cover * 0.98 : contain;
      const follow = zoomRef.current || portrait;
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
    // transporte local de prueba). En solitario responden los compañeros.
    const sent = multiplayerRef.current?.sendChat(text) ?? false;
    const someoneReal = (multiplayerRef.current?.remotes.size ?? 0) > 0;
    if (!sent || !someoneReal) {
      if (Math.random() < 0.8) {
        const npc = pick(npcsRef.current);
        window.setTimeout(() => {
          const reply = pick(NPC_REPLIES);
          showNpcBubble(npc, reply);
          addMessage(npc.name, reply);
        }, 1300 + Math.random() * 900);
      }
    }
  };

  const dpadButton = (label: string, dir: Pt, glyph: string) => (
    <button
      type="button"
      aria-label={label}
      className="btn-hard h-11 w-11 text-lg font-extrabold sm:h-12 sm:w-12"
      onPointerDown={(e) => {
        e.preventDefault();
        dpadRef.current = dir;
        // A short tap still takes a step; holding walks continuously.
        const player = playerRef.current;
        player.path = [];
        player.dest = null;
        moveWithCollision(player.pos, dir.x * 30, dir.y * 25, solidBlockers());
        if (dir.x !== 0) player.facing = dir.x < 0 ? -1 : 1;
      }}
      onPointerUp={() => (dpadRef.current = { x: 0, y: 0 })}
      onPointerLeave={() => (dpadRef.current = { x: 0, y: 0 })}
      onPointerCancel={() => (dpadRef.current = { x: 0, y: 0 })}
      onContextMenu={(e) => e.preventDefault()}
    >
      {glyph}
    </button>
  );

  const displayName = sanitizeName(name) || "Tú";
  const population = connection.status === "connected" ? remoteList.length + 1 : remoteList.length;
  const presenceDot =
    connection.status === "connected"
      ? "bg-[#3fae5a]"
      : connection.status === "full"
        ? "bg-[#d64545]"
        : "bg-[#e8a33d]";

  return (
    <div className="flex h-dvh flex-col bg-[#d8d8e0] px-3 pb-safe pt-safe text-[#1d1d22] sm:px-5">
      {/* Header, La ofi style */}
      <header className="mx-auto flex w-full max-w-[1400px] items-center justify-between gap-3 py-3">
        <div className="flex shrink-0 items-center gap-2 text-xl font-black leading-none tracking-tight sm:text-[28px]" aria-label="La casa">
          <span>La</span>
          <span className="-rotate-2 rounded-xl border-2 border-[#1d1d22] bg-[#f4b8c9] px-2.5 py-0.5 shadow-[0_3px_0_#1d1d22]">
            casa
          </span>
        </div>
        <div className="flex gap-1.5 sm:gap-2">
          <button type="button" className="btn-hard whitespace-nowrap px-2 py-1.5 text-xs font-bold sm:px-4 sm:text-sm" onClick={() => setModal("personaje")}>
            Mi personaje
          </button>
          <button type="button" className="btn-hard whitespace-nowrap px-2 py-1.5 text-xs font-bold sm:px-4 sm:text-sm" onClick={() => setModal("ayuda")}>
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#1d1d22] text-xs font-black text-white">?</span>
            Cómo se juega
          </button>
        </div>
      </header>

      {/* Game frame */}
      <main className="mx-auto flex min-h-0 w-full max-w-[1400px] flex-1 flex-col justify-center">
        <div
          ref={frameRef}
          className="relative mx-auto min-h-0 w-full flex-1 touch-none overflow-hidden rounded-[26px] border-2 border-[#1d1d22] bg-[#d8d8e0] shadow-[0_6px_0_rgba(29,29,34,0.85)] md:aspect-[1680/720] md:w-[min(1400px,100%,calc((100dvh-152px)*2.3333))] md:flex-none"
          onPointerDown={tapFloor}
          role="application"
          aria-label="La casa: toca el suelo para caminar o usa las flechas del teclado"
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
              className="absolute inset-0 h-full w-full object-cover"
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

            {/* NPC visitors */}
            {NPC_DEFS.map((def) => (
              <div
                key={def.id}
                ref={(el) => {
                  npcElRefs.current[def.id] = el;
                }}
                className="pointer-events-none absolute left-0 top-0"
                style={{ width: 52, height: 73 }}
              >
                {npcBubbles[def.id] && (
                  <div
                    key={npcBubbles[def.id]?.key}
                    className="chat-bubble absolute bottom-[calc(100%+34px)] left-1/2 z-20 w-max max-w-[190px] -translate-x-1/2 rounded-2xl border-2 border-[#1d1d22] bg-white px-3 py-1.5 text-center text-[15px] font-semibold leading-snug shadow-[0_3px_0_#1d1d22]"
                  >
                    {npcBubbles[def.id]?.text}
                  </div>
                )}
                <div className="absolute -top-7 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-full border-2 border-[#1d1d22] bg-white/95 px-2.5 py-0.5 text-[14px] font-bold leading-none">
                  {def.name}
                </div>
                <div className="absolute bottom-[-4px] left-1/2 h-3 w-10 -translate-x-1/2 rounded-full bg-black/20 blur-[2px]" aria-hidden />
                <div
                  ref={(el) => {
                    npcFlipRefs.current[def.id] = el;
                  }}
                  className="h-full w-full"
                >
                  <Blob outfit={def.outfit} title={def.name} />
                </div>
              </div>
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
                <div className="absolute -top-7 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-full border-2 border-[#1d1d22] bg-[#cfe8ff] px-2.5 py-0.5 text-[14px] font-extrabold leading-none">
                  {remote.name}
                </div>
                <div className="absolute bottom-[-4px] left-1/2 h-3 w-10 -translate-x-1/2 rounded-full bg-black/20 blur-[2px]" aria-hidden />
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

            {/* Player */}
            <div ref={playerElRef} className="absolute left-0 top-0" style={{ width: 58, height: 81 }}>
              {playerBubble && (
                <div
                  key={playerBubble.key}
                  className={`chat-bubble absolute left-1/2 z-20 w-max max-w-[210px] -translate-x-1/2 rounded-2xl border-2 border-[#1d1d22] bg-[#fff7cf] px-3 py-1.5 text-center text-[15px] font-semibold leading-snug shadow-[0_3px_0_#1d1d22] ${nearSpot && !modal && !minigame ? "bottom-[calc(100%+78px)]" : "bottom-[calc(100%+36px)]"}`}
                >
                  {playerBubble.text}
                </div>
              )}
              {nearSpot && !modal && !minigame && (
                <button
                  type="button"
                  data-ui
                  className="btn-hard absolute bottom-[calc(100%+34px)] left-1/2 z-20 -translate-x-1/2 whitespace-nowrap bg-[#f7e8a0] px-3 py-1 text-[15px] font-extrabold"
                  onClick={() => interact(nearSpot)}
                  aria-label={`${nearSpot.label} (tecla E)`}
                >
                  {nearSpot.id === "tv" && tvOn ? "Apagar la tele" : nearSpot.label} · E
                </button>
              )}
              <div className="absolute -top-7 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-full border-2 border-[#1d1d22] bg-[#f4b8c9] px-2.5 py-0.5 text-[14px] font-extrabold leading-none">
                {displayName}
              </div>
              <div className="absolute bottom-[-5px] left-1/2 h-3.5 w-11 -translate-x-1/2 rounded-full bg-black/25 blur-[2px]" aria-hidden />
              <div ref={playerFlipRef} className="h-full w-full">
                <div className={`h-full w-full ${playerMoving ? "blob-walking" : ""}`}>
                  <Blob outfit={outfit} title="Tu personaje" />
                </div>
              </div>
            </div>
          </div>

          {/* Fixed UI inside the frame */}
          <div className="absolute left-3 top-3 z-30 flex gap-2" data-ui>
            <button
              type="button"
              className={`btn-hard px-3 py-1.5 text-sm font-extrabold ${zoom ? "" : "bg-[#f7e8a0]"}`}
              onClick={() => setZoom((z) => !z)}
              aria-pressed={zoom}
            >
              {zoom ? "Ver toda la casa" : "Acercar"}
            </button>
            <button
              type="button"
              className="btn-hard px-3 py-1.5 text-sm font-extrabold"
              onClick={toggleSound}
              aria-pressed={sound}
              aria-label={sound ? "Silenciar el ambiente de la casa" : "Activar el sonido ambiente de la casa"}
            >
              {sound ? "Sonido: sí" : "Sonido: no"}
            </button>
          </div>

          <div className="absolute right-3 top-3 z-30" data-ui>
            <button
              type="button"
              className="btn-hard rounded-full px-3 py-1.5 text-sm font-extrabold"
              onClick={() => setPresenceOpen((o) => !o)}
              aria-expanded={presenceOpen}
              aria-label={
                connection.status === "connected"
                  ? `Conectado: ${population} en casa. Ver quién está`
                  : connection.status === "full"
                    ? "La casa está llena. Ver detalles"
                    : connection.status === "reconnecting"
                      ? "Reconectando. Ver quién está en casa"
                      : connection.status === "connecting"
                        ? "Conectando. Ver quién está en casa"
                        : "En solitario. Ver quién está en casa"
              }
            >
              <span className={`h-2.5 w-2.5 rounded-full ${presenceDot}`} aria-hidden />
              {connection.status === "connected" ? (
                <>
                  <span className="hidden sm:inline">{connection.simulated ? "Prueba local · " : "Conectado · "}</span>
                  {population} en casa
                </>
              ) : connection.status === "full" ? (
                "Casa llena"
              ) : connection.status === "reconnecting" ? (
                "Reconectando…"
              ) : connection.status === "connecting" ? (
                "Conectando…"
              ) : (
                "En solitario"
              )}
            </button>
            {presenceOpen && (
              <div className="absolute right-0 top-full mt-2 w-64 max-w-[80vw] rounded-2xl border-2 border-[#1d1d22] bg-white p-3 shadow-[0_4px_0_#1d1d22]">
                <p className="mb-1.5 text-xs font-extrabold uppercase tracking-wide text-neutral-500">
                  Jugadores conectados
                </p>
                <ul className="space-y-1.5 text-sm font-semibold">
                  <li className="flex items-center gap-2">
                    <span className={`h-2.5 w-2.5 rounded-full ${presenceDot}`} aria-hidden /> {displayName} (tú)
                  </li>
                  {remoteList.map((remote) => (
                    <li key={remote.id} className="flex items-center gap-2">
                      <span className="h-2.5 w-2.5 rounded-full bg-[#3fae5a]" aria-hidden /> {remote.name}
                    </li>
                  ))}
                </ul>
                {connection.status === "solo" && (
                  <p className="mt-2 text-xs leading-snug text-neutral-500">
                    Ahora juegas en solitario. Cuando el multijugador esté activado, aquí verás a
                    quien entre en casa y podréis pasear y chatear juntos.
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
                    aparecerá paseando por casa.
                  </p>
                )}
                {connection.status === "reconnecting" && (
                  <p className="mt-2 text-xs leading-snug text-neutral-500">
                    Se ha perdido la conexión y estamos reconectando. Mientras tanto sigues en
                    casa en solitario.
                  </p>
                )}
                {connection.status === "full" && (
                  <p className="mt-2 text-xs leading-snug text-neutral-500">
                    La casa está llena ahora mismo ({MAX_PLAYERS} personas). Puedes seguir jugando
                    en solitario y probar a entrar dentro de un rato recargando la página.
                  </p>
                )}
                <p className="mb-1.5 mt-3 text-xs font-extrabold uppercase tracking-wide text-neutral-500">
                  Compañeros de casa
                </p>
                <ul className="space-y-1.5 text-sm font-semibold text-neutral-600">
                  {NPC_DEFS.map((npc) => (
                    <li key={npc.id} className="flex items-center gap-2">
                      <span className="h-2.5 w-2.5 rounded-full bg-[#c9c9d4]" aria-hidden /> {npc.name}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {pendingHost && (
            <div
              className="absolute left-1/2 top-14 z-50 w-[min(440px,92%)] -translate-x-1/2 rounded-3xl border-2 border-[#1d1d22] bg-white p-4 shadow-[0_5px_0_#1d1d22]"
              role="alertdialog"
              aria-label="Confirmar conexión multijugador"
              data-ui
            >
              <p className="font-extrabold">¿Conectar a este proyecto de Supabase?</p>
              <p className="mt-1 text-sm leading-snug text-neutral-600">
                El enlace que has abierto indica un servidor multijugador distinto del habitual
                (<span className="font-bold text-[#1d1d22]">{pendingHost}</span>). Si conectas, tu
                nombre, tu personaje y tus mensajes de chat irán a ese proyecto. Si no lo
                reconoces, juega en solitario.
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
                  Jugar en solitario
                </button>
              </div>
            </div>
          )}

          {fullToast && (
            <div
              className="zone-toast absolute left-1/2 top-14 z-30 w-max max-w-[92%] -translate-x-1/2 rounded-2xl border-2 border-[#1d1d22] bg-[#fff7cf] px-4 py-2 text-center text-sm font-extrabold shadow-[0_3px_0_#1d1d22]"
              role="status"
            >
              La casa está llena ahora mismo. Puedes jugar en solitario y probar a entrar dentro de
              un rato.
            </div>
          )}

          {zoneToast && (
            <div
              key={zoneToast.key}
              className="zone-toast pointer-events-none absolute left-1/2 top-14 z-30 -translate-x-1/2 rounded-full border-2 border-[#1d1d22] bg-white px-4 py-1 text-base font-extrabold shadow-[0_3px_0_#1d1d22]"
              role="status"
            >
              {zoneToast.label}
            </div>
          )}

          {/* Chat, bottom-left */}
          <div className="absolute bottom-3 left-3 z-30" data-ui>
            {chatOpen && (
              <div className="mb-2 w-[min(300px,72vw)] rounded-2xl border-2 border-[#1d1d22] bg-white p-3 shadow-[0_4px_0_#1d1d22]">
                <div className="mb-2 max-h-32 space-y-1 overflow-y-auto text-sm" aria-live="polite">
                  {messages.length === 0 && <p className="text-neutral-500">Saluda a quien esté en casa…</p>}
                  {messages.map((m, i) => (
                    <p key={i}>
                      <strong>{m.who}:</strong> {m.text}
                    </p>
                  ))}
                </div>
                <form
                  className="flex gap-2"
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
                    className="min-w-0 flex-1 rounded-xl border-2 border-[#1d1d22] px-3 py-1.5 text-sm outline-none focus:bg-[#fff7cf]"
                  />
                  <button type="submit" className="btn-hard bg-[#f7e8a0] px-3 py-1.5 text-sm font-extrabold">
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
              className={`btn-hard px-4 py-2 font-extrabold ${chatOpen ? "bg-[#f4b8c9]" : ""}`}
              onClick={() => setChatOpen((o) => !o)}
              aria-expanded={chatOpen}
            >
              Chat
            </button>
          </div>

          {/* D-pad, bottom-right */}
          <div className="absolute bottom-3 right-3 z-30 grid grid-cols-3 gap-1.5" data-ui aria-label="Flechas para moverte">
            <span />
            {dpadButton("Mover hacia arriba", { x: 0, y: -1 }, "↑")}
            <span />
            {dpadButton("Mover hacia la izquierda", { x: -1, y: 0 }, "←")}
            {dpadButton("Mover hacia abajo", { x: 0, y: 1 }, "↓")}
            {dpadButton("Mover hacia la derecha", { x: 1, y: 0 }, "→")}
          </div>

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
            <div className="absolute inset-0 z-40 flex items-center justify-center overflow-y-auto bg-black/30 p-3" data-ui>
              <div className="w-full max-w-[620px] rounded-3xl border-2 border-[#1d1d22] bg-white p-4 shadow-[0_6px_0_#1d1d22] sm:p-5">
                <h2 className="mb-3 text-xl font-extrabold">Mi personaje</h2>
                <div className="flex flex-col gap-4 sm:flex-row">
                  <div className="mx-auto flex h-36 w-28 shrink-0 items-end justify-center rounded-3xl border-2 border-[#1d1d22] bg-[#f6c3d2] p-2 sm:h-64 sm:w-48 sm:p-3">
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
                      className="w-full rounded-xl border-2 border-[#1d1d22] px-3 py-2 font-semibold outline-none focus:bg-[#fff7cf]"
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
                          className={`btn-hard px-2 py-1 text-xs font-bold sm:px-3 sm:text-sm ${tab === key ? "bg-[#1d1d22] text-white" : ""}`}
                          onClick={() => setTab(key)}
                        >
                          {ACCESSORIES[key].tab}
                        </button>
                      ))}
                    </div>
                    <div className="mt-3 grid grid-cols-4 gap-1.5 sm:gap-2">
                      {ACCESSORIES[tab].options.map((option) => {
                        const preview: Outfit = { ...EMPTY_OUTFIT, [tab]: option.id };
                        const selected = outfit[tab] === option.id;
                        return (
                          <button
                            key={option.id}
                            type="button"
                            aria-pressed={selected}
                            aria-label={`${ACCESSORIES[tab].tab}: ${option.label}`}
                            className={`flex flex-col items-center gap-1 rounded-2xl border-2 p-2 ${
                              selected
                                ? "border-[#1d1d22] bg-[#fff7cf] shadow-[0_3px_0_#1d1d22]"
                                : "border-neutral-300 bg-white hover:border-[#1d1d22]"
                            }`}
                            onClick={() => setOutfit((prev) => ({ ...prev, [tab]: option.id }))}
                          >
                            <span className="h-12 w-9 sm:h-16 sm:w-12">
                              <Blob outfit={preview} title={option.label} />
                            </span>
                            <span className="text-center text-[11px] font-bold leading-tight sm:text-xs">{option.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
                <div className="mt-4 flex items-center justify-between gap-3">
                  <p className="text-sm text-neutral-500">
                    {records.bestPingpong > 0 || records.futbolinWins > 0
                      ? `Récord ping pong: ${records.bestPingpong} · Partidos de futbolín ganados: ${records.futbolinWins}`
                      : "Tu nombre se verá sobre tu muñequito."}
                  </p>
                  <button
                    type="button"
                    className="btn-hard shrink-0 bg-[#f7e8a0] px-6 py-2 text-lg font-extrabold"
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
            <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/35 p-3" data-ui>
              <div className="w-full max-w-[520px] rounded-3xl border-2 border-[#1d1d22] bg-[#23232b] p-5 text-white shadow-[0_6px_0_#1d1d22] sm:p-6">
                <h2 className="mb-3 text-2xl font-extrabold">Cómo se juega</h2>
                <ul className="space-y-2.5 font-medium leading-snug">
                  <li>Muévete con las flechas o tocando el suelo (en el móvil, con las flechas de la esquina).</li>
                  <li>Con Mayús corres.</li>
                  <li>Mi personaje: tu nombre y tus accesorios.</li>
                  <li>Chat, abajo a la izquierda: habla con quien esté en casa.</li>
                  <li>
                    Si hay más gente conectada, la verás pasear por casa con su nombre en azul y
                    podréis hablar por el chat. Arriba a la derecha ves quién está dentro.
                  </li>
                  <li>Acércate a los minijuegos para jugar: futbolín, ping pong, la tele, la cocina y la bañera.</li>
                  <li>Con «Acercar» la cámara te sigue por la casa.</li>
                </ul>
                <button
                  type="button"
                  className="btn-hard mt-5 w-full bg-[#f7e8a0] px-6 py-2.5 text-lg font-extrabold"
                  onClick={() => setModal(null)}
                >
                  ¡A explorar la casa!
                </button>
              </div>
            </div>
          )}
        </div>
      </main>

      <footer className="mx-auto hidden w-full max-w-[1400px] py-2.5 text-center text-sm font-medium text-[#5c5c66] sm:block">
        Flechas o WASD para moverte · Mayús para correr · E para interactuar · toca el suelo para caminar hasta allí
      </footer>
    </div>
  );
}
