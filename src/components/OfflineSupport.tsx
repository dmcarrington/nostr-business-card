"use client";

import { useEffect, useState } from "react";
import styles from "./OfflineSupport.module.css";

/** Registers the service worker that saves this card for offline use. */
export default function OfflineSupport() {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);

    // In development, a service worker would serve stale builds.
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/card/" })
        .then(() => navigator.serviceWorker.ready)
        .then(async (registration) => {
          // Wait until the avatar and banner have loaded so they're in the list.
          if (document.readyState !== "complete") {
            await new Promise((resolve) => window.addEventListener("load", resolve, { once: true }));
          }
          // Save everything this page has already loaded, including itself.
          const urls = [
            window.location.href,
            ...performance.getEntriesByType("resource").map((entry) => entry.name),
          ];
          registration.active?.postMessage({ type: "cache-urls", urls });
        })
        .catch(() => {});
    }

    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  return offline ? <p className={styles.badge}>Offline · showing saved card</p> : null;
}
