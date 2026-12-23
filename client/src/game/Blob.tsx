// The pale-yellow blob character (dot eyes, no mouth, long arms, short legs)
// drawn as SVG so accessories can be swapped live. The torso slot is a
// Christmas jumper ("Jersey navideño") with knitted sleeves and a big motif
// that stays legible at the small in-world size. Rendered in the house
// illustration's own hand-drawn style (warm thin ink, pastel watercolour
// fill, slight line wobble) so players blend into the scene instead of
// looking pasted on top of it.
import { useId } from "react";

export interface Outfit {
  head: string;
  neck: string;
  shirt: string;
  backpack: string;
}

export const EMPTY_OUTFIT: Outfit = { head: "nada", neck: "nada", shirt: "nada", backpack: "nada" };

export interface AccessoryOption {
  id: string;
  label: string;
}

export const ACCESSORIES: Record<keyof Outfit, { tab: string; options: AccessoryOption[] }> = {
  head: {
    tab: "Cabeza",
    options: [
      { id: "nada", label: "Nada" },
      { id: "cascos", label: "Cascos" },
      { id: "gorra", label: "Gorra" },
      { id: "gorro-lana", label: "Gorro de lana" },
      { id: "gorro-papa-noel", label: "Gorro de Papá Noel" },
      { id: "cuernos-reno", label: "Cuernos de reno" },
    ],
  },
  neck: {
    tab: "Cuello",
    options: [
      { id: "nada", label: "Nada" },
      { id: "bufanda-rosa", label: "Bufanda rosa" },
      { id: "bufanda-verde", label: "Bufanda verde" },
      { id: "bufanda-navidena", label: "Bufanda navideña" },
      { id: "medallon", label: "Medallón" },
    ],
  },
  shirt: {
    tab: "Jersey navideño",
    options: [
      { id: "nada", label: "Nada" },
      { id: "jersey-reno", label: "Reno" },
      { id: "jersey-arbol", label: "Árbol" },
      { id: "jersey-copos", label: "Copos" },
      { id: "jersey-papa-noel", label: "Papá Noel" },
      { id: "jersey-rayas", label: "Rayas" },
      { id: "jersey-muneco", label: "Muñeco de nieve" },
    ],
  },
  backpack: {
    tab: "Mochila",
    options: [
      { id: "nada", label: "Nada" },
      { id: "mochila-rosa", label: "Mochila rosa" },
      { id: "mochila-azul", label: "Mochila azul" },
      { id: "mochila-verde", label: "Mochila verde" },
      { id: "mochila-regalo", label: "Mochila regalo" },
    ],
  },
};

// Saved profiles from before the Christmas wardrobe: old t-shirts become the
// closest jumper (same colour family) and the old Santa hat keeps its slot,
// so nobody loses their name or their other accessories. Anything unknown
// falls back to "nada" instead of breaking the character.
const LEGACY_IDS: Record<keyof Outfit, Record<string, string>> = {
  head: { "gorrito-navidad": "gorro-papa-noel" },
  neck: {},
  shirt: {
    "camiseta-rosa": "jersey-reno",
    "camiseta-azul": "jersey-copos",
    "camiseta-rayas": "jersey-rayas",
  },
  backpack: {},
};

export function normalizeOutfit(raw: Partial<Outfit>): Outfit {
  const out: Outfit = { ...EMPTY_OUTFIT };
  (Object.keys(ACCESSORIES) as Array<keyof Outfit>).forEach((key) => {
    const saved = raw[key] ?? "nada";
    const mapped = LEGACY_IDS[key][saved] ?? saved;
    out[key] = ACCESSORIES[key].options.some((option) => option.id === mapped) ? mapped : "nada";
  });
  return out;
}

const INK = "#5c4a38";
const BODY = "#f8ecc0";
const BODY_SHADE = "#efdc9f";
const CREAM = "#fdf6e3";
const RED = "#cf5b52";
const GOLD = "#e9bd63";

function Backpack({ id }: { id: string }) {
  if (id === "mochila-regalo") {
    // A wrapped present worn on the back: red box panels either side of the
    // body, gold ribbon and a bow peeking over each shoulder.
    return (
      <g stroke={INK} strokeWidth="3" strokeLinejoin="round">
        <path d="M30 58 Q50 46 70 58" fill="none" strokeWidth="7" />
        <path d="M30 58 Q50 46 70 58" fill="none" stroke={GOLD} strokeWidth="4" />
        <rect x="6" y="52" width="18" height="52" rx="9" fill={RED} />
        <rect x="76" y="52" width="18" height="52" rx="9" fill={RED} />
        <g fill={GOLD} stroke="none">
          <rect x="13" y="54" width="4.5" height="48" />
          <rect x="82.5" y="54" width="4.5" height="48" />
          <rect x="8" y="74" width="14" height="4.5" />
          <rect x="78" y="74" width="14" height="4.5" />
        </g>
        <g fill={GOLD}>
          <ellipse cx="9" cy="46" rx="8" ry="5" transform="rotate(-32 9 46)" />
          <ellipse cx="21" cy="46" rx="8" ry="5" transform="rotate(32 21 46)" />
          <ellipse cx="79" cy="46" rx="8" ry="5" transform="rotate(-32 79 46)" />
          <ellipse cx="91" cy="46" rx="8" ry="5" transform="rotate(32 91 46)" />
          <circle cx="15" cy="48" r="3.6" />
          <circle cx="85" cy="48" r="3.6" />
        </g>
        <rect x="79" y="86" width="12" height="9" rx="2" fill={CREAM} transform="rotate(-10 85 90)" />
      </g>
    );
  }
  const color =
    id === "mochila-rosa" ? "#f2a7bd" : id === "mochila-azul" ? "#8fb8dd" : id === "mochila-verde" ? "#9fd8b4" : null;
  if (!color) return null;
  return (
    <g stroke={INK} strokeWidth="3" strokeLinejoin="round">
      <rect x="6" y="52" width="18" height="52" rx="9" fill={color} />
      <rect x="76" y="52" width="18" height="52" rx="9" fill={color} />
      <path d="M30 58 Q50 46 70 58" fill="none" strokeWidth="5" />
    </g>
  );
}

const TORSO = "M26 58 Q50 50 74 58 L76 105 Q50 113 24 105 Z";

interface JumperStyle {
  base: string;
  trim: string;
  cuff: string;
}

const JUMPERS: Record<string, JumperStyle> = {
  "jersey-reno": { base: "#d9776b", trim: CREAM, cuff: CREAM },
  "jersey-arbol": { base: "#6fae86", trim: "#c25a52", cuff: "#c25a52" },
  "jersey-copos": { base: "#7fa8cc", trim: CREAM, cuff: CREAM },
  "jersey-papa-noel": { base: RED, trim: CREAM, cuff: CREAM },
  "jersey-rayas": { base: CREAM, trim: RED, cuff: "#3e7d54" },
  "jersey-muneco": { base: "#5b8a99", trim: RED, cuff: RED },
};

function Flake({ cx, cy, r }: { cx: number; cy: number; r: number }) {
  const spokes = [0, 60, 120].map((deg) => {
    const rad = (deg * Math.PI) / 180;
    const dx = r * Math.cos(rad);
    const dy = r * Math.sin(rad);
    return <line key={deg} x1={cx - dx} y1={cy - dy} x2={cx + dx} y2={cy + dy} />;
  });
  return (
    <g stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round">
      {spokes}
      <circle cx={cx} cy={cy} r="1.7" fill="#ffffff" stroke="none" />
    </g>
  );
}

function SnowDots({ points }: { points: Array<[number, number]> }) {
  return (
    <g fill="#ffffff" opacity="0.9">
      {points.map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="1.6" />
      ))}
    </g>
  );
}

function JumperMotif({ id }: { id: string }) {
  if (id === "jersey-reno") {
    return (
      <g strokeLinejoin="round" strokeLinecap="round">
        <SnowDots points={[[32, 68], [68, 66], [30, 90], [70, 92]]} />
        <g stroke="#8a5a33" strokeWidth="3.4" fill="none">
          <path d="M43 73 Q39 66 34 62" />
          <path d="M40 67 L34 67" />
          <path d="M57 73 Q61 66 66 62" />
          <path d="M60 67 L66 67" />
        </g>
        <ellipse cx="36" cy="78" rx="6.5" ry="4" fill="#c98d54" stroke={INK} strokeWidth="2.2" transform="rotate(-28 36 78)" />
        <ellipse cx="64" cy="78" rx="6.5" ry="4" fill="#c98d54" stroke={INK} strokeWidth="2.2" transform="rotate(28 64 78)" />
        <ellipse cx="50" cy="84" rx="13" ry="12" fill="#d9a05f" stroke={INK} strokeWidth="2.5" />
        <ellipse cx="50" cy="90" rx="8" ry="6" fill="#f3ddba" />
        <circle cx="45" cy="81" r="1.9" fill={INK} />
        <circle cx="55" cy="81" r="1.9" fill={INK} />
        <circle cx="50" cy="87.5" r="3.4" fill={RED} stroke={INK} strokeWidth="1.6" />
        <circle cx="40" cy="87" r="2.6" fill="#f2a7bd" opacity="0.85" />
        <circle cx="60" cy="87" r="2.6" fill="#f2a7bd" opacity="0.85" />
      </g>
    );
  }
  if (id === "jersey-arbol") {
    return (
      <g strokeLinejoin="round">
        <SnowDots points={[[32, 70], [68, 72], [31, 92], [69, 90]]} />
        <rect x="47" y="93" width="6" height="6" fill="#8a5a33" stroke={INK} strokeWidth="2" />
        <g fill="#2f6b4a" stroke={INK} strokeWidth="2.2">
          <path d="M50 65 L60 78 L40 78 Z" />
          <path d="M50 73 L63 88 L37 88 Z" />
          <path d="M50 81 L65 96 L35 96 Z" />
        </g>
        <polygon
          points="50,58 52,62.5 56.5,62.8 53,65.8 54.2,70 50,67.4 45.8,70 47,65.8 43.5,62.8 48,62.5"
          fill={GOLD}
          stroke={INK}
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <g stroke={INK} strokeWidth="1.2">
          <circle cx="46" cy="74" r="2.3" fill={RED} />
          <circle cx="55" cy="77" r="2.3" fill="#f2a7bd" />
          <circle cx="44" cy="84" r="2.3" fill={GOLD} />
          <circle cx="56" cy="85" r="2.3" fill={RED} />
          <circle cx="50" cy="91" r="2.3" fill="#a9cbe8" />
          <circle cx="41" cy="92" r="2.1" fill="#f2a7bd" />
          <circle cx="60" cy="92" r="2.1" fill={GOLD} />
        </g>
      </g>
    );
  }
  if (id === "jersey-copos") {
    return (
      <g>
        <Flake cx={39} cy={71} r={6} />
        <Flake cx={61} cy={75} r={7.5} />
        <Flake cx={47} cy={90} r={6.5} />
        <Flake cx={65} cy={92} r={4.2} />
        <Flake cx={33} cy={89} r={4} />
        <SnowDots points={[[52, 64], [30, 78], [70, 84], [57, 98]]} />
      </g>
    );
  }
  if (id === "jersey-papa-noel") {
    return (
      <g strokeLinejoin="round">
        <rect x="45" y="58" width="10" height="52" fill={CREAM} />
        <path d="M45 58 L45 108 M55 58 L55 108" stroke={INK} strokeWidth="2" fill="none" />
        <circle cx="50" cy="68" r="2.5" fill={INK} />
        <circle cx="50" cy="78" r="2.5" fill={INK} />
        <rect x="22" y="86" width="56" height="11" fill={INK} />
        <rect x="43.5" y="87.5" width="13" height="8" fill="none" stroke={GOLD} strokeWidth="3" />
      </g>
    );
  }
  if (id === "jersey-rayas") {
    return (
      <g>
        <rect x="22" y="63" width="56" height="7.5" fill={RED} />
        <rect x="22" y="72.5" width="56" height="6" fill="#3e7d54" />
        <rect x="22" y="80.5" width="56" height="7.5" fill={RED} />
        <rect x="22" y="90" width="56" height="6" fill="#3e7d54" />
        <g fill={CREAM}>
          <circle cx="38" cy="84" r="1.7" />
          <circle cx="50" cy="84" r="1.7" />
          <circle cx="62" cy="84" r="1.7" />
          <circle cx="44" cy="67" r="1.7" />
          <circle cx="56" cy="67" r="1.7" />
        </g>
      </g>
    );
  }
  if (id === "jersey-muneco") {
    return (
      <g strokeLinejoin="round" strokeLinecap="round">
        <SnowDots points={[[32, 68], [68, 70], [31, 88], [69, 90]]} />
        <g stroke="#8a5a33" strokeWidth="2.8" fill="none">
          <path d="M41 88 L32 80" />
          <path d="M35 83 L32 76" />
          <path d="M59 88 L68 80" />
          <path d="M65 83 L68 76" />
        </g>
        <circle cx="50" cy="91" r="10.5" fill="#ffffff" stroke={INK} strokeWidth="2.5" />
        <circle cx="50" cy="75" r="8" fill="#ffffff" stroke={INK} strokeWidth="2.5" />
        <rect x="44.5" y="56" width="11" height="11" fill={INK} />
        <rect x="44.5" y="63.5" width="11" height="3.5" fill={RED} />
        <rect x="40.5" y="67" width="19" height="3.6" rx="1.8" fill={INK} />
        <circle cx="47" cy="74" r="1.5" fill={INK} />
        <circle cx="53" cy="74" r="1.5" fill={INK} />
        <polygon points="50,76.5 59,78.5 50,80" fill="#f08c3c" stroke={INK} strokeWidth="1.4" />
        <path d="M42 81 Q50 85 58 81 L58 85 Q50 89 42 85 Z" fill={RED} stroke={INK} strokeWidth="2" />
        <circle cx="50" cy="92" r="1.8" fill={INK} />
        <circle cx="50" cy="97.5" r="1.8" fill={INK} />
      </g>
    );
  }
  return null;
}

function Jumper({ id }: { id: string }) {
  const clipId = useId().replace(/[^a-zA-Z0-9]/g, "");
  const style = JUMPERS[id];
  if (!style) return null;
  const { base, trim, cuff } = style;
  return (
    <g strokeLinejoin="round">
      {/* knitted sleeves over the long arms, hands poking out of the cuffs */}
      <g fill="none" strokeLinecap="round">
        <path d="M29 63 L21 90" stroke={INK} strokeWidth="15.6" />
        <path d="M71 63 L79 90" stroke={INK} strokeWidth="15.6" />
        <path d="M29 63 L21 90" stroke={base} strokeWidth="13.4" />
        <path d="M71 63 L79 90" stroke={base} strokeWidth="13.4" />
        {id === "jersey-rayas" && (
          <>
            <path d="M26.3 72 L24.3 79" stroke={RED} strokeWidth="13" />
            <path d="M73.7 72 L75.7 79" stroke={RED} strokeWidth="13" />
          </>
        )}
        <path d="M22.2 85.5 L21 90" stroke={cuff} strokeWidth="13" />
        <path d="M77.8 85.5 L79 90" stroke={cuff} strokeWidth="13" />
      </g>
      <clipPath id={clipId}>
        <path d={TORSO} />
      </clipPath>
      <g clipPath={`url(#${clipId})`}>
        <path d={TORSO} fill={base} />
        {/* ribbed hem */}
        <path d="M22 97 Q50 105 78 97 L78 114 L22 114 Z" fill={trim} />
        <g stroke={INK} strokeWidth="1.6" opacity="0.35">
          <path d="M32 99.5 L32 106" />
          <path d="M41 101 L41 107.5" />
          <path d="M50 101.8 L50 108.5" />
          <path d="M59 101 L59 107.5" />
          <path d="M68 99.5 L68 106" />
        </g>
      </g>
      {/* ribbed crew collar, under the motif so antlers and hats stay visible */}
      <path
        d="M37 53 Q50 61 63 53 L63 61 Q50 69 37 61 Z"
        fill={trim}
        stroke={INK}
        strokeWidth="2.5"
      />
      <g clipPath={`url(#${clipId})`}>
        <JumperMotif id={id} />
      </g>
      <path d={TORSO} fill="none" stroke={INK} strokeWidth="2.6" />
    </g>
  );
}

function Neck({ id }: { id: string }) {
  if (id === "bufanda-rosa" || id === "bufanda-verde" || id === "bufanda-navidena") {
    const festive = id === "bufanda-navidena";
    const color = id === "bufanda-rosa" ? "#ef9db6" : id === "bufanda-verde" ? "#8fd0a8" : RED;
    return (
      <g stroke={INK} strokeWidth="3" strokeLinejoin="round">
        <path d="M60 62 L70 62 L68 90 L57 88 Z" fill={color} />
        {festive && (
          <g strokeWidth="3.2">
            <path d="M59 72 L69.3 72.6" stroke={CREAM} />
            <path d="M58.2 80 L68.6 80.6" stroke="#3e7d54" />
          </g>
        )}
        {festive && (
          <g stroke={RED} strokeWidth="2.6" strokeLinecap="round">
            <path d="M58.5 89 L58 95" />
            <path d="M61.5 89.4 L61.2 95.4" />
            <path d="M64.5 89.7 L64.4 95.7" />
            <path d="M67.3 90 L67.4 95.8" />
          </g>
        )}
        <path d="M28 52 Q50 62 72 52 L72 64 Q50 74 28 64 Z" fill={color} />
        {festive && (
          <g strokeWidth="3.2">
            <path d="M38 56.5 L38 67.5" stroke={CREAM} />
            <path d="M50 58.5 L50 69.5" stroke="#3e7d54" />
            <path d="M62 56.5 L62 67.5" stroke={CREAM} />
          </g>
        )}
      </g>
    );
  }
  if (id === "medallon") {
    return (
      <g stroke={INK} strokeWidth="2.5">
        <path d="M36 52 Q50 70 64 52" fill="none" />
        <circle cx="50" cy="68" r="7" fill="#ffd94d" />
        <circle cx="50" cy="68" r="3" fill="#f4b8c9" stroke="none" />
      </g>
    );
  }
  return null;
}

function Holly({ cx, cy }: { cx: number; cy: number }) {
  return (
    <g stroke={INK} strokeWidth="1.6" strokeLinejoin="round">
      <ellipse cx={cx - 4.5} cy={cy} rx="5" ry="2.8" fill="#3e7d54" transform={`rotate(-30 ${cx - 4.5} ${cy})`} />
      <ellipse cx={cx + 4.5} cy={cy} rx="5" ry="2.8" fill="#3e7d54" transform={`rotate(30 ${cx + 4.5} ${cy})`} />
      <circle cx={cx - 2} cy={cy + 2.5} r="2.2" fill={RED} />
      <circle cx={cx + 2.2} cy={cy + 2.5} r="2.2" fill={RED} />
      <circle cx={cx} cy={cy - 0.5} r="2.2" fill={RED} />
    </g>
  );
}

function Head({ id }: { id: string }) {
  if (id === "cascos") {
    return (
      <g stroke={INK} strokeWidth="3" strokeLinejoin="round">
        <path d="M24 40 Q26 8 50 8 Q74 8 76 40" fill="none" strokeWidth="6" stroke="#cf5b52" />
        <rect x="14" y="34" width="16" height="30" rx="8" fill="#d96a61" />
        <rect x="70" y="34" width="16" height="30" rx="8" fill="#d96a61" />
        <circle cx="22" cy="49" r="4" fill="#ffd94d" stroke="none" />
        <circle cx="78" cy="49" r="4" fill="#ffd94d" stroke="none" />
      </g>
    );
  }
  if (id === "gorra") {
    return (
      <g stroke={INK} strokeWidth="3" strokeLinejoin="round">
        <path d="M26 30 Q28 8 50 8 Q72 8 74 30 Z" fill="#7fb3d9" />
        <path d="M70 28 Q92 26 94 34 Q80 40 70 36 Z" fill="#5d97c4" />
        <circle cx="50" cy="9" r="4" fill="#f4b8c9" />
      </g>
    );
  }
  if (id === "gorro-lana") {
    return (
      <g stroke={INK} strokeWidth="3" strokeLinejoin="round">
        <path d="M25 34 Q24 6 50 6 Q76 6 75 34 Z" fill="#a8d5ba" />
        <rect x="23" y="30" width="54" height="12" rx="6" fill="#8fc7a6" />
        <circle cx="50" cy="6" r="7" fill="#fdfdf8" />
      </g>
    );
  }
  if (id === "gorro-papa-noel") {
    return (
      <g stroke={INK} strokeWidth="3" strokeLinejoin="round">
        <path d="M26 32 Q30 4 58 2 Q84 0 80 22 Q78 34 66 30 Q76 16 60 14 Q38 12 36 32 Z" fill={RED} />
        <rect x="24" y="28" width="54" height="13" rx="6.5" fill="#fdfdf8" />
        <circle cx="80" cy="26" r="8.5" fill="#fdfdf8" />
        <Holly cx={34} cy={33} />
      </g>
    );
  }
  if (id === "cuernos-reno") {
    return (
      <g strokeLinejoin="round" strokeLinecap="round">
        <g fill="none">
          <g stroke={INK} strokeWidth="8.5">
            <path d="M37 25 Q29 17 25 5" />
            <path d="M31 16 Q25 14 21 8" />
            <path d="M28 10 Q32 6 32 2.5" />
            <path d="M63 25 Q71 17 75 5" />
            <path d="M69 16 Q75 14 79 8" />
            <path d="M72 10 Q68 6 68 2.5" />
          </g>
          <g stroke="#a06a38" strokeWidth="5">
            <path d="M37 25 Q29 17 25 5" />
            <path d="M31 16 Q25 14 21 8" />
            <path d="M28 10 Q32 6 32 2.5" />
            <path d="M63 25 Q71 17 75 5" />
            <path d="M69 16 Q75 14 79 8" />
            <path d="M72 10 Q68 6 68 2.5" />
          </g>
        </g>
        <ellipse cx="29" cy="29" rx="8.5" ry="5" fill="#d9a05f" stroke={INK} strokeWidth="2.5" transform="rotate(-26 29 29)" />
        <ellipse cx="71" cy="29" rx="8.5" ry="5" fill="#d9a05f" stroke={INK} strokeWidth="2.5" transform="rotate(26 71 29)" />
        <path d="M25 30 Q50 20 75 30 L75 39 Q50 29 25 39 Z" fill={RED} stroke={INK} strokeWidth="2.8" />
        <Holly cx={50} cy={29.5} />
      </g>
    );
  }
  return null;
}

const BODY_PATH =
  "M50 6 Q76 6 77 44 Q78 84 74 108 Q72 120 50 120 Q28 120 26 108 Q22 84 23 44 Q24 6 50 6 Z";

// Dibujado para fundirse con la ilustración de la casa: tinta cálida y fina
// en vez de contorno negro duro, relleno amarillo pálido con degradado y
// manchas suaves tipo acuarela, y un leve temblor de trazo a mano
// (feTurbulence) sobre todo el muñequito, accesorios incluidos.
export function Blob({ outfit, title }: { outfit: Outfit; title?: string }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const gradId = `cuerpo-${uid}`;
  const clipId = `recorte-${uid}`;
  const wobbleId = `trazo-${uid}`;
  return (
    <svg viewBox="0 0 100 140" role="img" aria-label={title ?? "Muñequito amarillo"} className="block h-full w-full">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0.35" y2="1">
          <stop offset="0%" stopColor="#fdf3cd" />
          <stop offset="55%" stopColor={BODY} />
          <stop offset="100%" stopColor="#efdb9e" />
        </linearGradient>
        <clipPath id={clipId}>
          <path d={BODY_PATH} />
        </clipPath>
        <filter id={wobbleId} x="-6%" y="-6%" width="112%" height="112%">
          <feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="2" seed="7" result="ruido" />
          <feDisplacementMap in="SourceGraphic" in2="ruido" scale="1.7" />
        </filter>
      </defs>
      <g filter={`url(#${wobbleId})`} strokeLinecap="round">
        <Backpack id={outfit.backpack} />
        {/* legs */}
        <g fill={BODY} stroke={INK} strokeWidth="2.4" strokeLinejoin="round">
          <path d="M34 112 L34 132 Q34 137 40 137 L46 137 Q50 137 50 131 L50 112 Z" />
          <path d="M50 112 L50 131 Q50 137 54 137 L60 137 Q66 137 66 132 L66 112 Z" />
        </g>
        {/* long arms */}
        <g fill={BODY_SHADE} stroke={INK} strokeWidth="2.4" strokeLinejoin="round">
          <path d="M28 58 Q14 66 15 96 Q15 112 22 113 Q29 114 30 100 L32 70 Z" />
          <path d="M72 58 Q86 66 85 96 Q85 112 78 113 Q71 114 70 100 L68 70 Z" />
        </g>
        {/* body: degradado pastel + manchas de acuarela recortadas al cuerpo */}
        <path d={BODY_PATH} fill={`url(#${gradId})`} />
        <g clipPath={`url(#${clipId})`}>
          <ellipse cx="38" cy="30" rx="17" ry="22" fill="#fff8dc" opacity="0.4" />
          <ellipse cx="66" cy="86" rx="15" ry="26" fill="#e8cf8f" opacity="0.28" />
          <ellipse cx="34" cy="98" rx="12" ry="16" fill="#f3ddba" opacity="0.35" />
          {/* sombra suave del borde derecho, como en los personajes dibujados */}
          <path d="M68 12 Q78 40 76 84 Q75 108 66 118 L78 118 L78 8 Z" fill="#e3c98c" opacity="0.3" />
        </g>
        <path d={BODY_PATH} fill="none" stroke={INK} strokeWidth="2.4" strokeLinejoin="round" opacity="0.88" />
        <Jumper id={outfit.shirt} />
        {/* dot eyes, no mouth */}
        <circle cx="42" cy="38" r="2.5" fill={INK} />
        <circle cx="58" cy="38" r="2.5" fill={INK} />
        {/* mejillas apenas insinuadas, tono pastel de la ilustración */}
        <ellipse cx="34" cy="46" rx="4.6" ry="2.8" fill="#f2b8a0" opacity="0.35" />
        <ellipse cx="66" cy="46" rx="4.6" ry="2.8" fill="#f2b8a0" opacity="0.35" />
        <Neck id={outfit.neck} />
        <Head id={outfit.head} />
      </g>
    </svg>
  );
}
