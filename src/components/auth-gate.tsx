"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useMarketingStore } from "@/store/marketing-store";

function Splash({ label }: { label: string }) {
  return (
    <div
      className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-surface text-white/60"
      role="status"
      aria-live="polite"
    >
      <span
        className="h-6 w-6 animate-spin rounded-full border-2 border-white/15 border-t-brand"
        aria-hidden
      />
      <span className="text-sm">{label}</span>
    </div>
  );
}

/**
 * Mantém `children` sempre montados (escondidos) para a validação de instant
 * navigation do Next não dropar o layout `(app)`.
 */
export function AuthGate({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const user = useMarketingStore((s) => s.user);
  const hydrated = useMarketingStore((s) => s.hydrated);
  const onLogin = pathname === "/login";

  useEffect(() => {
    if (!hydrated) return;
    if (!user && !onLogin) router.replace("/login");
    if (user && onLogin) router.replace("/calendario");
  }, [hydrated, user, onLogin, router]);

  const blocking =
    !hydrated || (!user && !onLogin) || (Boolean(user) && onLogin);

  const splashLabel = !hydrated
    ? "Carregando painel..."
    : user && onLogin
      ? "Entrando..."
      : "Redirecionando...";

  return (
    <>
      {blocking ? <Splash label={splashLabel} /> : null}
      <div
        className={blocking ? "hidden" : "contents"}
        aria-hidden={blocking || undefined}
      >
        {children}
      </div>
    </>
  );
}
