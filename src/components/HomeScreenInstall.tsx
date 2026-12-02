"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { detectPlatform, type Platform } from "@/lib/platform";
import styles from "./HomeScreenInstall.module.css";

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

/**
 * Chrome/Edge/Samsung Internet expose an install prompt; Safari on iOS has no
 * API for it, so iPhone users get the Share-sheet steps instead.
 */
export default function HomeScreenInstall({ name }: { name: string }) {
  const [platform, setPlatform] = useState<Platform>();
  const [standalone, setStandalone] = useState(false);
  const [promptEvent, setPromptEvent] = useState<BeforeInstallPromptEvent>();
  const [showSteps, setShowSteps] = useState(false);
  const [added, setAdded] = useState(false);
  const [qr, setQr] = useState<string>();

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setPromptEvent(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => setAdded(true);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);

    const p = detectPlatform();
    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    // Browser-only facts, so they can only be read after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPlatform(p);
    setStandalone(isStandalone);
    if (p === "desktop") QRCode.toDataURL(window.location.href, { margin: 1, width: 240 }).then(setQr);

    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  // Opened from the home screen: show just the card.
  if (!platform || standalone) return null;

  async function install() {
    if (promptEvent) {
      await promptEvent.prompt();
      const { outcome } = await promptEvent.userChoice;
      setPromptEvent(undefined);
      if (outcome === "accepted") setAdded(true);
    } else {
      setShowSteps((s) => !s);
    }
  }

  return (
    <section className={styles.panel}>
      {added ? (
        <p className={styles.done}>Added. Open {name}&apos;s card from your home screen any time.</p>
      ) : platform === "desktop" && !promptEvent ? (
        <div className={styles.desktop}>
          {/* eslint-disable-next-line @next/next/no-img-element -- data URL */}
          {qr && <img src={qr} alt="QR code for this card's link" />}
          <p>
            Scan this with your phone to open the card there, then tap <strong>Add to home screen</strong>.
          </p>
        </div>
      ) : (
        <>
          <button className={styles.button} onClick={install}>
            Add to home screen
          </button>
          {showSteps && platform === "ios" && (
            <ol className={styles.steps}>
              <li>
                Tap the <strong>Share</strong> button <ShareIcon /> in Safari&apos;s toolbar.
              </li>
              <li>
                Scroll down and tap <strong>Add to Home Screen</strong>.
              </li>
              <li>
                Tap <strong>Add</strong>.
              </li>
            </ol>
          )}
          {showSteps && platform !== "ios" && (
            <ol className={styles.steps}>
              <li>
                Open your browser&apos;s menu (<strong>⋮</strong>).
              </li>
              <li>
                Tap <strong>Add to Home screen</strong> or <strong>Install app</strong>.
              </li>
            </ol>
          )}
        </>
      )}
    </section>
  );
}

function ShareIcon() {
  return (
    <svg className={styles.shareIcon} viewBox="0 0 24 24" aria-label="Share">
      <path d="M12 3v12M7 8l5-5 5 5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <path d="M5 11v9h14v-9" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}
