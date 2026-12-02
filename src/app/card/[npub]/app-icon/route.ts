import type { NextRequest } from "next/server";
import { THEMES, parseTheme } from "@/lib/card";
import { renderAvatar, renderLogo } from "@/lib/images";
import { parsePubkey } from "@/lib/nostr";
import { getCachedProfile } from "@/lib/profile-cache";

const SIZES = [180, 192, 512];

/** Home-screen icon: the profile picture, or a card glyph if there isn't a usable one. */
export async function GET(request: NextRequest, ctx: RouteContext<"/card/[npub]/app-icon">) {
  const { npub } = await ctx.params;
  const pubkey = parsePubkey(npub);
  if (!pubkey) return new Response("Invalid npub", { status: 400 });

  const requested = Number(request.nextUrl.searchParams.get("size"));
  const size = SIZES.includes(requested) ? requested : 192;
  const theme = THEMES[parseTheme(request.nextUrl.searchParams.get("theme"))];

  const profile = await getCachedProfile(pubkey);
  const png = (await renderAvatar(profile.picture, size)) ?? (await renderLogo(size, theme.background, theme.accent, false));
  return new Response(new Uint8Array(png), {
    headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=3600" },
  });
}
