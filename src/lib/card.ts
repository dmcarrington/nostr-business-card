export const THEMES = {
  purple: { label: "Nostr purple", background: "#4b1d8f", accent: "#c084fc", foreground: "#ffffff" },
  midnight: { label: "Midnight", background: "#0f172a", accent: "#38bdf8", foreground: "#f8fafc" },
  sunset: { label: "Sunset", background: "#9a3412", accent: "#fdba74", foreground: "#fff7ed" },
  forest: { label: "Forest", background: "#14532d", accent: "#86efac", foreground: "#f0fdf4" },
  paper: { label: "Paper", background: "#f5f5f4", accent: "#7c3aed", foreground: "#1c1917" },
} as const;

export type ThemeId = keyof typeof THEMES;

export function parseTheme(value: string | null | undefined): ThemeId {
  return value && value in THEMES ? (value as ThemeId) : "purple";
}

export function hexToRgb(hex: string): string {
  const n = parseInt(hex.replace("#", ""), 16);
  return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
}
