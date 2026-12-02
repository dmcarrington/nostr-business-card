import type { NextRequest } from "next/server";
import { THEMES, parseTheme } from "@/lib/card";
import { cardPath } from "@/lib/card-url";
import { displayName, parsePubkey } from "@/lib/nostr";
import { getCachedProfile } from "@/lib/profile-cache";

// One manifest per card, so the home-screen shortcut opens that card.
export async function GET(request: NextRequest, ctx: RouteContext<"/card/[npub]/manifest.webmanifest">) {
  const { npub } = await ctx.params;
  const pubkey = parsePubkey(npub);
  if (!pubkey) return new Response("Invalid npub", { status: 400 });

  const themeId = parseTheme(request.nextUrl.searchParams.get("theme"));
  const theme = THEMES[themeId];
  const profile = await getCachedProfile(pubkey);
  const name = displayName(profile);
  const icon = (size: number) => ({
    src: `/card/${profile.npub}/app-icon?size=${size}&theme=${themeId}`,
    sizes: `${size}x${size}`,
    type: "image/png",
    purpose: "any",
  });

  return Response.json(
    {
      id: `/card/${profile.npub}`,
      name: `${name} · Nostr card`,
      short_name: name.slice(0, 12),
      description: `Nostr business card for ${name}`,
      start_url: cardPath(profile.npub, themeId),
      scope: `/card/${profile.npub}`,
      display: "standalone",
      orientation: "any",
      background_color: theme.background,
      theme_color: theme.background,
      icons: [icon(192), icon(512)],
    },
    { headers: { "Content-Type": "application/manifest+json" } },
  );
}
