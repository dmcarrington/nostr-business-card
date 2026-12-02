import { SimplePool, verifyEvent, type Event } from "nostr-tools";
import { nip19 } from "nostr-tools";

export const DEFAULT_RELAYS = [
  "wss://relay.primal.net",
  "wss://relay.damus.io",
  "wss://nos.lol",
  "wss://purplepag.es",
  "wss://relay.nostr.band",
];

export interface NostrProfile {
  pubkey: string;
  npub: string;
  name?: string;
  displayName?: string;
  about?: string;
  picture?: string;
  banner?: string;
  website?: string;
  nip05?: string;
  lud16?: string;
}

/** Accepts an npub, nprofile or 64-char hex pubkey and returns the hex pubkey. */
export function parsePubkey(input: string): string | null {
  const value = input.trim().replace(/^nostr:/, "");
  if (/^[0-9a-f]{64}$/i.test(value)) return value.toLowerCase();
  try {
    const decoded = nip19.decode(value);
    if (decoded.type === "npub") return decoded.data;
    if (decoded.type === "nprofile") return decoded.data.pubkey;
  } catch {
    // fall through
  }
  return null;
}

export function primalProfileUrl(npub: string): string {
  return `https://primal.net/p/${npub}`;
}

function str(value: unknown, max = 500): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : undefined;
}

function httpUrl(value: unknown): string | undefined {
  const s = str(value, 2000);
  if (!s) return undefined;
  try {
    const withScheme = /^https?:\/\//i.test(s) ? s : `https://${s}`;
    const url = new URL(withScheme);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

export function profileFromEvent(pubkey: string, event: Event | null): NostrProfile {
  let meta: Record<string, unknown> = {};
  if (event) {
    try {
      const parsed = JSON.parse(event.content);
      if (parsed && typeof parsed === "object") meta = parsed;
    } catch {
      // malformed metadata: treat as empty
    }
  }
  return {
    pubkey,
    npub: nip19.npubEncode(pubkey),
    name: str(meta.name, 100),
    displayName: str(meta.display_name ?? meta.displayName, 100),
    about: str(meta.about, 1000),
    picture: httpUrl(meta.picture),
    banner: httpUrl(meta.banner),
    website: httpUrl(meta.website),
    nip05: str(meta.nip05, 200),
    lud16: str(meta.lud16, 200),
  };
}

/** Fetches the newest kind-0 metadata event for a pubkey from a set of relays. */
export async function fetchProfile(pubkey: string, relays = DEFAULT_RELAYS): Promise<NostrProfile> {
  const pool = new SimplePool();
  try {
    const events = await pool.querySync(relays, { kinds: [0], authors: [pubkey] }, { maxWait: 4000 });
    const newest = events
      .filter((e) => e.pubkey === pubkey && verifyEvent(e))
      .sort((a, b) => b.created_at - a.created_at)[0];
    return profileFromEvent(pubkey, newest ?? null);
  } finally {
    pool.close(relays);
  }
}

export function displayName(p: NostrProfile): string {
  return p.displayName || p.name || `${p.npub.slice(0, 12)}…`;
}

/** NIP-05 identifiers like "_@example.com" are shown as just the domain. */
export function prettyNip05(nip05?: string): string | undefined {
  return nip05?.startsWith("_@") ? nip05.slice(2) : nip05;
}
