import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import BusinessCard from "@/components/BusinessCard";
import HomeScreenInstall from "@/components/HomeScreenInstall";
import OfflineSupport from "@/components/OfflineSupport";
import { THEMES, parseTheme } from "@/lib/card";
import { displayName, parsePubkey } from "@/lib/nostr";
import { getCachedProfile } from "@/lib/profile-cache";
import styles from "./page.module.css";

type Props = PageProps<"/card/[npub]">;

async function resolve({ params, searchParams }: Props) {
  const { npub } = await params;
  const pubkey = parsePubkey(npub);
  if (!pubkey) notFound();
  const theme = parseTheme((await searchParams).theme as string | undefined);
  return { pubkey, theme };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { pubkey, theme } = await resolve(props);
  const profile = await getCachedProfile(pubkey);
  const name = displayName(profile);
  const query = `theme=${theme}`;
  return {
    title: `${name} · Nostr card`,
    description: profile.about ?? `Nostr business card for ${name}`,
    manifest: `/card/${profile.npub}/manifest.webmanifest?${query}`,
    icons: { apple: `/card/${profile.npub}/app-icon?size=180&${query}` },
    appleWebApp: { capable: true, title: name.slice(0, 20), statusBarStyle: "black-translucent" },
  };
}

// Static so the page shell can prerender; the per-card colour comes from the manifest.
export const viewport: Viewport = { viewportFit: "cover" };

async function Card(props: Props) {
  const { pubkey, theme } = await resolve(props);
  const profile = await getCachedProfile(pubkey);
  return (
    <main
      className={styles.page}
      style={{ "--bg": THEMES[theme].background, "--fg": THEMES[theme].foreground } as React.CSSProperties}
    >
      <div className={styles.card}>
        <BusinessCard profile={profile} theme={theme} />
      </div>
      <HomeScreenInstall name={displayName(profile)} />
      <OfflineSupport />
    </main>
  );
}

export default function CardPage(props: Props) {
  return (
    <Suspense fallback={<main className={styles.page} />}>
      <Card {...props} />
    </Suspense>
  );
}
