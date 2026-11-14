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
    // Sem Firebase: hidrata só o persist local.
    if (!firebase) setHydrated(true);
  }, [firebase, setHydrated]);

  useEffect(() => {
    if (!user) return;
    void ensureNotificationPermission();
  }, [user?.id]);

  return (
    <ThemeProvider>
      {firebase ? <FirebaseAuthBridge /> : null}
      {children}
    </ThemeProvider>
  );
}
