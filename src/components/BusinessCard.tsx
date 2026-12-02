"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { THEMES, type ThemeId } from "@/lib/card";
import { displayName, prettyNip05, primalProfileUrl, type NostrProfile } from "@/lib/nostr";
import styles from "./BusinessCard.module.css";

export default function BusinessCard({ profile, theme }: { profile: NostrProfile; theme: ThemeId }) {
  const colors = THEMES[theme];
  const url = primalProfileUrl(profile.npub);
  const [qr, setQr] = useState<string>();

  useEffect(() => {
    QRCode.toDataURL(url, { margin: 1, width: 360, errorCorrectionLevel: "M" }).then(setQr);
  }, [url]);

  const website = profile.website?.replace(/^https?:\/\//, "").replace(/\/$/, "");
  const nip05 = prettyNip05(profile.nip05);

  return (
    <div
      className={styles.card}
      style={
        {
          "--card-bg": colors.background,
          "--card-fg": colors.foreground,
          "--card-accent": colors.accent,
          backgroundImage: profile.banner
            ? `linear-gradient(${colors.background}d9, ${colors.background}f2), url("${encodeURI(profile.banner)}")`
            : undefined,
        } as React.CSSProperties
      }
    >
      <div className={styles.main}>
        <div className={styles.identity}>
          {profile.picture ? (
            // eslint-disable-next-line @next/next/no-img-element -- arbitrary remote avatars
            <img className={styles.avatar} src={profile.picture} alt="" referrerPolicy="no-referrer" />
          ) : (
            <div className={styles.avatar} />
          )}
          <div className={styles.names}>
            <h2 className={styles.name}>{displayName(profile)}</h2>
            {nip05 && <p className={styles.nip05}>{nip05}</p>}
          </div>
        </div>

        {profile.about && <p className={styles.about}>{profile.about}</p>}

        <dl className={styles.details}>
          {profile.lud16 && (
            <>
              <dt>⚡</dt>
              <dd>{profile.lud16}</dd>
            </>
          )}
          {website && (
            <>
              <dt>🔗</dt>
              <dd>{website}</dd>
            </>
          )}
          <dt>🔑</dt>
          <dd className={styles.npub}>{profile.npub}</dd>
        </dl>
      </div>

      <div className={styles.qrColumn}>
        <div className={styles.qr}>
          {/* eslint-disable-next-line @next/next/no-img-element -- data URL */}
          {qr && <img src={qr} alt={`QR code linking to ${url}`} />}
        </div>
        <span className={styles.qrLabel}>primal.net</span>
      </div>
    </div>
  );
}
