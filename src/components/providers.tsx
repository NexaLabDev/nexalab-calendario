"use client";

import { useEffect } from "react";
import { FirebaseAuthBridge } from "@/components/firebase-auth-bridge";
import { ThemeProvider } from "@/components/theme-provider";
import { isFirebaseConfigured } from "@/lib/firebase/client";
import { ensureNotificationPermission } from "@/lib/notifications";
import { useMarketingStore } from "@/store/marketing-store";

export function Providers({ children }: { children: React.ReactNode }) {
  const setHydrated = useMarketingStore((s) => s.setHydrated);
  const user = useMarketingStore((s) => s.user);
  const firebase = isFirebaseConfigured();

  useEffect(() => {
    if (firebase) return;
    let cancelled = false;

    // No modo demo, incorpora o arquivo durável gravado pela API da agência.
    void fetch("/api/agency/posts")
      .then((response) => (response.ok ? response.json() : { posts: [] }))
      .then((data: { posts?: ReturnType<typeof useMarketingStore.getState>["posts"] }) => {
        if (cancelled || !Array.isArray(data.posts)) return;
        useMarketingStore.setState((state) => {
          const agencyIds = new Set(data.posts!.map((post) => post.id));
          return {
            posts: [
              ...data.posts!,
              ...state.posts.filter((post) => !agencyIds.has(post.id)),
            ],
          };
        });
      })
      .finally(() => {
        if (!cancelled) setHydrated(true);
      });

    return () => {
      cancelled = true;
    };
  }, [firebase, setHydrated]);

  useEffect(() => {
    if (!user) return;
    void ensureNotificationPermission();
  }, [user]);

  return (
    <ThemeProvider>
      {firebase ? <FirebaseAuthBridge /> : null}
      {children}
    </ThemeProvider>
  );
}
