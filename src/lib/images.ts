import sharp from "sharp";
import { fetchPublicImage } from "./safe-fetch";

/** A simple contact-card glyph, drawn with shapes only so no fonts are needed. */
export function logoSvg(background: string, foreground: string, rounded = true): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <rect width="100" height="100" rx="${rounded ? 22 : 0}" fill="${background}"/>
  <rect x="16" y="26" width="68" height="48" rx="8" fill="none" stroke="${foreground}" stroke-width="6"/>
  <circle cx="36" cy="44" r="7" fill="${foreground}"/>
  <path d="M25 63c2-8 7-11 11-11s9 3 11 11z" fill="${foreground}"/>
  <rect x="54" y="40" width="22" height="5" rx="2.5" fill="${foreground}"/>
  <rect x="54" y="52" width="16" height="5" rx="2.5" fill="${foreground}"/>
</svg>`;
}

export async function renderLogo(size: number, background: string, foreground: string, rounded = true): Promise<Buffer> {
  return sharp(Buffer.from(logoSvg(background, foreground, rounded)), { density: 300 })
    .resize(size, size)
    .png()
    .toBuffer();
}

/** Downloads a profile picture and returns a square PNG, or null if it can't be used. */
export async function renderAvatar(url: string | undefined, size: number): Promise<Buffer | null> {
  if (!url) return null;
  const input = await fetchPublicImage(url);
  if (!input) return null;
  try {
    return await sharp(input, { limitInputPixels: 40_000_000, animated: false })
      .resize(size, size, { fit: "cover" })
      .png()
      .toBuffer();
  } catch {
    return null;
  }
}
