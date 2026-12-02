"use client";

import { useCallback, useEffect, useRef, useState } from "react";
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
// Older links may still return a key in this query parameter (NIP-55 callbackUrl).
const AMBER_PARAM = "amber";

/**
 * NIP-55 request asking an Android signer app (Amber) for the user's public key.
 * No callbackUrl: Amber's callback relies on Android opening a browser tab, which
 * fails silently on some phones and browsers. Without one, Amber copies the key
 * to the clipboard and the user pastes it back here.
 */
function amberLoginUrl(): string {
  return "nostrsigner:?compressionType=none&returnType=signature&type=get_public_key";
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
  // Set while waiting for Amber; "returned" once the user is back without a key.
  const [amberState, setAmberState] = useState<"idle" | "pending" | "returned">("idle");
  // Lets the window listeners below see the current profile without re-subscribing.
  const profileRef = useRef<NostrProfile | null>(null);
  const manualInputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  const loadProfile = useCallback(async (pubkey: string) => {
    setBusy(true);
    setError(undefined);
    try {
      const res = await fetch(`/api/profile/${nip19.npubEncode(pubkey)}`);
      if (!res.ok) throw new Error((await res.json()).error ?? "Could not load profile");
      const data: NostrProfile = await res.json();
      setProfile(data);
      setNpub(data.npub);
      setAmberState("idle");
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

    // Amber returns the key by opening the callback URL, usually in a new tab.
    // That tab saves the npub, and this tab picks it up from the storage event.
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY || !e.newValue || profileRef.current?.npub === e.newValue) return;
      const key = parsePubkey(e.newValue);
      if (key) loadProfile(key);
    };
    window.addEventListener("storage", onStorage);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("storage", onStorage);
    };
  }, [loadProfile]);

  // Back in this tab after Amber: try to read the key Amber copied, and show
  // the manual paste options only if the browser won't allow it.
  useEffect(() => {
    if (amberState !== "pending") return;
    let timers: ReturnType<typeof setTimeout>[] = [];
    let done = false;

    const tryClipboard = async () => {
      if (done || profileRef.current) return true;
      // Browsers only allow reads from a focused page, and Chromium-based ones
      // only without a tap once clipboard permission has been granted.
      if (!document.hasFocus() || !navigator.clipboard?.readText) return false;
      try {
        const key = parsePubkey(await navigator.clipboard.readText());
        if (!key || done) return false;
        done = true;
        await loadProfile(key);
        return true;
      } catch {
        return false;
      }
    };

    const onReturn = () => {
      if (document.visibilityState !== "visible") return;
      timers.forEach(clearTimeout);
      // The page regains focus a moment after Amber closes, so retry briefly.
      timers = [300, 900, 1800].map((ms, i, all) =>
        setTimeout(async () => {
          const ok = await tryClipboard();
          if (!ok && i === all.length - 1 && !profileRef.current) setAmberState("returned");
        }, ms),
      );
    };
    document.addEventListener("visibilitychange", onReturn);
    window.addEventListener("focus", onReturn);
    return () => {
      done = true;
      timers.forEach(clearTimeout);
      document.removeEventListener("visibilitychange", onReturn);
      window.removeEventListener("focus", onReturn);
    };
  }, [amberState, loadProfile]);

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
    // Amber opens on top of the browser, often without the page ever becoming
    // hidden, so whether it opened can't be detected reliably. Wait for the user
    // to come back instead, and offer fallbacks if no key arrived.
    setAmberState("pending");
    window.location.href = amberLoginUrl();
  }

  function focusManualInput() {
    manualInputRef.current?.focus();
    manualInputRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }

  async function pasteFromClipboard() {
    setError(undefined);
    let text: string;
    try {
      text = await navigator.clipboard.readText();
    } catch {
      // Some browsers refuse page clipboard reads; a normal paste always works.
      setError("Your browser won't let the page read the clipboard. Long-press the box below and tap Paste.");
      focusManualInput();
      return;
    }
    const key = parsePubkey(text);
    if (!key) {
      setError("The clipboard doesn't contain a public key. Try Sign in with Amber again.");
      return;
    }
    await loadProfile(key);
  }

  function onManualInputChange(value: string) {
    setManualInput(value);
    // Pasting a valid key signs in straight away; no need to tap Load.
    const key = parsePubkey(value);
    if (key && !busy) loadProfile(key);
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
          {isAndroid && amberState === "returned" && (
            <div className={styles.notice}>
              <p>
                Amber copied your public key, but this browser needs a tap to paste it. Tap{" "}
                <strong>Paste key from Amber</strong>, or long-press the box below and tap Paste. If Amber didn&apos;t open,{" "}
                <a href="https://github.com/greenart7c3/Amber" target="_blank" rel="noreferrer">install it</a> and try again.
              </p>
              <button onClick={pasteFromClipboard} disabled={busy}>
                Paste key from Amber
              </button>
            </div>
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
              ref={manualInputRef}
              value={manualInput}
              onChange={(e) => onManualInputChange(e.target.value)}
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
