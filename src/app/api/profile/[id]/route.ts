import { fetchProfile, parsePubkey } from "@/lib/nostr";

export async function GET(_req: Request, ctx: RouteContext<"/api/profile/[id]">) {
  const { id } = await ctx.params;
  const pubkey = parsePubkey(id);
  if (!pubkey) return Response.json({ error: "Not a valid npub or pubkey" }, { status: 400 });
  const profile = await fetchProfile(pubkey);
  return Response.json(profile, { headers: { "Cache-Control": "public, s-maxage=60" } });
}
