import type { ThemeId } from "./card";

export function cardPath(npub: string, theme: ThemeId): string {
  return theme === "purple" ? `/card/${npub}` : `/card/${npub}?theme=${theme}`;
}
