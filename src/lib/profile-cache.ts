import { cacheLife } from "next/cache";
import { fetchProfile, type NostrProfile } from "./nostr";

/** Relay lookups are slow (a few seconds), so card pages share a short-lived cache. */
export async function getCachedProfile(pubkey: string): Promise<NostrProfile> {
  "use cache";
  cacheLife("minutes");
  return fetchProfile(pubkey);
}
