// Perfil propio guardado en el navegador (localStorage): así el juego
// funciona como sitio estático en GitHub Pages sin depender de ningún
// backend. En la versión de Muse se sincroniza además con el servidor
// del Space para no perder el personaje ya guardado allí.
import { EMPTY_OUTFIT, normalizeOutfit, type Outfit } from "./Blob";
import { sanitizeName } from "./multiplayer";

export interface LocalProfile {
  name: string;
  outfit: Outfit;
  bestPingpong: number;
  futbolinWins: number;
}

const STORAGE_KEY = "la-casa:perfil:v1";

export const EMPTY_PROFILE: LocalProfile = {
  name: "",
  outfit: { ...EMPTY_OUTFIT },
  bestPingpong: 0,
  futbolinWins: 0,
};

function clampScore(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(0, Math.min(100000, Math.floor(value)))
    : 0;
}

export function loadLocalProfile(): LocalProfile | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LocalProfile> & Partial<Outfit>;
    return {
      name: sanitizeName(parsed.name),
      outfit: normalizeOutfit(parsed.outfit ?? parsed),
      bestPingpong: clampScore(parsed.bestPingpong),
      futbolinWins: clampScore(parsed.futbolinWins),
    };
  } catch {
    return null;
  }
}

export function saveLocalProfile(profile: LocalProfile): void {
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        name: sanitizeName(profile.name),
        outfit: normalizeOutfit(profile.outfit),
        bestPingpong: clampScore(profile.bestPingpong),
        futbolinWins: clampScore(profile.futbolinWins),
      }),
    );
  } catch {
    // Sin almacenamiento (modo privado, etc.) el juego sigue en memoria.
  }
}
