"use client";

import { useCallback, useEffect, useState } from "react";
import QRCode from "qrcode";
import { nip19 } from "nostr-tools";
import { THEMES, type ThemeId } from "@/lib/card";
import { cardPath } from "@/lib/card-url";
import { parsePubkey, type NostrProfile } from "@/lib/nostr";
import { detectPlatform, type Platform } from "@/lib/platform";
import BusinessCard from "./BusinessCard";
import NostrConnectLogin from "./NostrConnectLogin";
import styles from "./CardBuilder.module.css";

declare global {
  interface Window {
    nostr?: { getPublicKey(): Promise<string> };
  }
}

const STORAGE_KEY = "nostr-card:npub";
// Amber (NIP-55) returns the public key by appending it to this query parameter.
const AMBER_PARAM = "amber";

/** NIP-55 request asking an Android signer app (Amber) for the user's public key. */
function amberLoginUrl(): string {
  const callbackUrl = `${window.location.origin}${window.location.pathname}?${AMBER_PARAM}=`;
  return `nostrsigner:?compressionType=none&returnType=signature&type=get_public_key&callbackUrl=${encodeURIComponent(callbackUrl)}`;
}

export default function CardBuilder() {
  const [npub, setNpub] = useState<string | null>(null);
  const [profile, setProfile] = useState<NostrProfile | null>(null);
  const [theme, setTheme] = useState<ThemeId>("purple");
  const [manualInput, setManualInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [hasExtension, setHasExtension] = useState(true);
  const [platform, setPlatform] = useState<Platform>("desktop");
  const isAndroid = platform === "android";
  const [phoneQr, setPhoneQr] = useState<string>();

  const loadProfile = useCallback(async (pubkey: string) => {
    setBusy(true);
    setError(undefined);
    try {
      const res = await fetch(`/api/profile/${nip19.npubEncode(pubkey)}`);
      if (!res.ok) throw new Error((await res.json()).error ?? "Could not load profile");
      const data: NostrProfile = await res.json();
      setProfile(data);
      setNpub(data.npub);
      localStorage.setItem(STORAGE_KEY, data.npub);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    // Browser-only facts, so they can only be read after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPlatform(detectPlatform());

    // Returning from Amber: the public key (hex or npub) is in the URL.
    const url = new URL(window.location.href);
    const fromAmber = url.searchParams.get(AMBER_PARAM);
    if (fromAmber !== null) {
      url.searchParams.delete(AMBER_PARAM);
      window.history.replaceState(null, "", url);
    }
    const amberPubkey = fromAmber && parsePubkey(fromAmber);
    if (fromAmber !== null && !amberPubkey) setError("Amber didn't return a public key. Please try again.");

    const saved = localStorage.getItem(STORAGE_KEY);
    const pubkey = amberPubkey || (saved && parsePubkey(saved));
    if (pubkey) loadProfile(pubkey);
    // Extensions inject window.nostr shortly after load.
    const timer = setTimeout(() => setHasExtension(Boolean(window.nostr)), 800);
    return () => clearTimeout(timer);
  }, [loadProfile]);

  const cardHref = npub ? cardPath(npub, theme) : null;

  useEffect(() => {
    if (!cardHref) return;
    QRCode.toDataURL(new URL(cardHref, window.location.href).toString(), { margin: 1, width: 240 }).then(setPhoneQr);
  }, [cardHref]);

  async function signInWithExtension() {
    if (!window.nostr) {
      setHasExtension(false);
      setError("No Nostr extension found. Install Alby (getalby.com) or another NIP-07 extension, then reload.");
      return;
    }
    try {
      const pubkey = await window.nostr.getPublicKey();
      await loadProfile(pubkey);
    } catch (e) {
      setError(e instanceof Error ? e.message : "The extension refused the request.");
    }
  }

  function signInWithAmber() {
    setError(undefined);
    // If Amber isn't installed, the browser silently ignores the link and the page stays visible.
    let left = false;
    const onHide = () => {
      if (document.visibilityState === "hidden") left = true;
    };
    document.addEventListener("visibilitychange", onHide);
    setTimeout(() => {
      document.removeEventListener("visibilitychange", onHide);
      if (!left) setError("Amber didn't open. Is it installed? Get it from github.com/greenart7c3/Amber or Zapstore.");
    }, 2000);
    window.location.href = amberLoginUrl();
  }

  function submitManualKey(e: React.FormEvent) {
    e.preventDefault();
    const pubkey = parsePubkey(manualInput);
    if (!pubkey) {
      setError("That doesn't look like an npub or hex public key.");
      return;
    }
    loadProfile(pubkey);
  }

  function signOut() {
    localStorage.removeItem(STORAGE_KEY);
    setNpub(null);
    setProfile(null);
    setPhoneQr(undefined);
  }

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <h1>Nostr Business Card</h1>
        <p>Turn your Nostr profile into a business card with a QR code to your Primal profile, then save it to your phone&apos;s home screen.</p>
      </header>

      {!profile && (
        <section className={styles.panel}>
          <h2>Sign in</h2>
          <p className={styles.muted}>
            Your signer shares only your public key. Nothing is signed and your private key never leaves it.
          </p>
          {isAndroid && (
            <button className={styles.primary} onClick={signInWithAmber} disabled={busy}>
              {busy ? "Loading profile…" : "Sign in with Amber"}
            </button>
          )}
          {(platform === "desktop" || hasExtension) && (
            <button
              className={platform === "desktop" ? styles.primary : undefined}
              onClick={signInWithExtension}
              disabled={busy}
            >
              {busy && platform === "desktop" ? "Loading profile…" : "Sign in with extension (Alby, nos2x…)"}
            </button>
          )}
          <NostrConnectLogin platform={platform} onPubkey={loadProfile} />
          {!hasExtension && platform === "desktop" && (
            <p className={styles.muted}>
              No extension detected. <a href="https://getalby.com" target="_blank" rel="noreferrer">Get Alby</a>, or enter
              your npub below.
            </p>
          )}
          <form className={styles.manual} onSubmit={submitManualKey}>
            <input
              value={manualInput}
              onChange={(e) => setManualInput(e.target.value)}
              placeholder="or paste an npub…"
              aria-label="npub or public key"
              spellCheck={false}
            />
            <button type="submit" disabled={busy || !manualInput.trim()}>
              Load
            </button>
          </form>
          {error && <p className={styles.error}>{error}</p>}
        </section>
      )}

      {profile && (
        <>
          <section className={styles.preview}>
            <BusinessCard profile={profile} theme={theme} />
          </section>

          <section className={styles.panel}>
            <div className={styles.row}>
              <h2>Style</h2>
              <div className={styles.actions}>
                <button onClick={() => loadProfile(profile.pubkey)} disabled={busy}>
                  {busy ? "Refreshing…" : "Refresh profile"}
                </button>
                <button onClick={() => window.print()}>Print</button>
                <button onClick={signOut}>Sign out</button>
              </div>
            </div>
            <div className={styles.swatches} role="radiogroup" aria-label="Card theme">
              {(Object.keys(THEMES) as ThemeId[]).map((id) => (
                <button
                  key={id}
                  role="radio"
                  aria-checked={theme === id}
                  className={styles.swatch}
                  style={{ background: THEMES[id].background, color: THEMES[id].foreground }}
                  onClick={() => setTheme(id)}
                >
                  <span style={{ background: THEMES[id].accent }} />
                  {THEMES[id].label}
                </button>
              ))}
            </div>
            {!profile.name && !profile.displayName && (
              <p className={styles.muted}>
                No profile metadata was found on the relays for this key. Set a name and picture in your Nostr client, then
                refresh.
              </p>
            )}
            {error && <p className={styles.error}>{error}</p>}
          </section>

          <section className={styles.panel}>
            <h2>Save to your phone</h2>
            {cardHref && (
              <a className={styles.primary} href={cardHref}>
                Add to home screen
              </a>
            )}
            {phoneQr && (
              <div className={styles.phone}>
                {/* eslint-disable-next-line @next/next/no-img-element -- data URL */}
                <img src={phoneQr} alt="QR code linking to your card" />
                <p className={styles.muted}>
                  On a computer? Scan this with your phone&apos;s camera to open your card, then tap{" "}
                  <strong>Add to home screen</strong>. The shortcut opens your card full screen, ready to show.
                </p>
              </div>
            )}
          </section>
        </>
      )}
    </main>
  );
}
