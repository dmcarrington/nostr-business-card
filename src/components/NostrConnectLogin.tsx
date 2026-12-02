"use client";

import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { generateSecretKey, getPublicKey } from "nostr-tools";
import { BunkerSigner, createNostrConnectURI, parseBunkerInput } from "nostr-tools/nip46";
import { bytesToHex } from "nostr-tools/utils";
import type { Platform } from "@/lib/platform";
import styles from "./NostrConnectLogin.module.css";

// Relays the page and the signer use to talk to each other. Requests are encrypted
// (NIP-44) and short-lived, so these see only that a connection happened.
const CONNECT_RELAYS = ["wss://relay.nsec.app", "wss://relay.damus.io", "wss://nos.lol"];
const WAIT_MS = 5 * 60 * 1000;

interface Props {
  platform: Platform;
  onPubkey: (pubkey: string) => void;
}

/**
 * NIP-46 (Nostr Connect) sign-in. Works with any remote signer, including ones on
 * iPhone, because the page and the signer talk over relays instead of the browser.
 * Only the public key is asked for; nothing is signed.
 */
export default function NostrConnectLogin({ platform, onPubkey }: Props) {
  const [uri, setUri] = useState<string>();
  const [qr, setQr] = useState<string>();
  const [status, setStatus] = useState<"idle" | "waiting" | "connected" | "error">("idle");
  const [message, setMessage] = useState<string>();
  const [bunkerInput, setBunkerInput] = useState("");
  const [copied, setCopied] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  async function finish(signer: BunkerSigner) {
    try {
      setStatus("connected");
      setMessage("Connected. Fetching your public key…");
      const pubkey = await signer.getPublicKey();
      onPubkey(pubkey);
    } finally {
      // The session is only used to learn the public key.
      signer.close().catch(() => {});
    }
  }

  function fail(e: unknown) {
    setStatus("error");
    setMessage(e instanceof Error ? e.message : String(e));
  }

  async function start() {
    abortRef.current?.abort();
    const abort = new AbortController();
    abortRef.current = abort;

    const clientSecret = generateSecretKey();
    const connectUri = createNostrConnectURI({
      clientPubkey: getPublicKey(clientSecret),
      relays: CONNECT_RELAYS,
      secret: bytesToHex(generateSecretKey()).slice(0, 16),
      name: "Nostr Business Card",
      url: window.location.origin,
    });
    setUri(connectUri);
    setStatus("waiting");
    setMessage(undefined);
    setQr(await QRCode.toDataURL(connectUri, { margin: 1, width: 320, errorCorrectionLevel: "L" }));

    const timer = setTimeout(() => abort.abort(), WAIT_MS);
    try {
      const signer = await BunkerSigner.fromURI(
        clientSecret,
        connectUri,
        { onauth: (url) => window.open(url, "_blank", "noopener") },
        abort.signal,
      );
      await finish(signer);
    } catch (e) {
      // A newer attempt replaced this one: stay quiet.
      if (abortRef.current !== abort) return;
      if (abort.signal.aborted) {
        setStatus("error");
        setMessage("No signer connected. Tap Try again to make a new link.");
      } else fail(e);
    } finally {
      clearTimeout(timer);
    }
  }

  async function connectBunker(e: React.FormEvent) {
    e.preventDefault();
    abortRef.current?.abort();
    const attempt = new AbortController();
    abortRef.current = attempt;
    setUri(undefined);
    setStatus("waiting");
    setMessage("Connecting to your signer… approve the request there if it asks.");
    try {
      const pointer = await parseBunkerInput(bunkerInput.trim());
      if (!pointer) throw new Error("That isn't a valid bunker:// link.");
      const signer = BunkerSigner.fromBunker(generateSecretKey(), pointer, {
        onauth: (url) => window.open(url, "_blank", "noopener"),
      });
      await signer.connect({ name: "Nostr Business Card", url: window.location.origin });
      if (abortRef.current !== attempt) return signer.close();
      await finish(signer);
    } catch (err) {
      if (abortRef.current === attempt) fail(err);
    }
  }

  async function copy() {
    if (!uri) return;
    await navigator.clipboard.writeText(uri);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  const onPhone = platform !== "desktop";

  return (
    <div className={styles.box}>
      {!uri && (
        <button className={`${styles.start} ${platform === "ios" ? styles.primary : ""}`} onClick={start}>
          Sign in with Nostr Connect
        </button>
      )}

      {status !== "idle" && uri && (
        <div className={styles.connect}>
          {onPhone && (
            <a className={styles.open} href={uri}>
              Open signer app
            </a>
          )}
          {/* eslint-disable-next-line @next/next/no-img-element -- data URL */}
          {qr && <img className={styles.qr} src={qr} alt="Nostr Connect QR code" />}
          <p className={styles.hint}>
            {onPhone
              ? "Tap Open signer app, approve the connection, then come back to this page. Or scan the code from a signer on another device."
              : "Scan this with your signer app (Amber, nsec.app, or any NIP-46 signer), or copy the link into it."}
          </p>
          <div className={styles.row}>
            <button onClick={copy}>{copied ? "Copied" : "Copy link"}</button>
            <button onClick={start}>{status === "error" ? "Try again" : "New link"}</button>
          </div>
        </div>
      )}

      {status === "waiting" && uri && <p className={styles.hint}>Waiting for your signer…</p>}
      {message && <p className={status === "error" ? styles.error : styles.hint}>{message}</p>}

      <form className={styles.bunker} onSubmit={connectBunker}>
        <input
          value={bunkerInput}
          onChange={(e) => setBunkerInput(e.target.value)}
          placeholder="or paste a bunker:// link"
          aria-label="bunker link"
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
        />
        <button type="submit" disabled={!bunkerInput.trim()}>
          Connect
        </button>
      </form>
    </div>
  );
}
