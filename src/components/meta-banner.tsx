"use client";

import { useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { getFirebaseAuth, isFirebaseConfigured } from "@/lib/firebase/client";
import { useMarketingStore } from "@/store/marketing-store";

type Status = { connected: boolean; igUserId?: string; expiresAt?: string };

/**
 * "pending": Firebase has not restored the session yet (never call the API).
 * "out": no signed-in user. "in": signed in (or Firebase not configured, local dev).
 */
type AuthPhase = "pending" | "in" | "out";

async function authHeaders(): Promise<HeadersInit> {
  const token = await getFirebaseAuth()?.currentUser?.getIdToken();
  return token ? { authorization: `Bearer ${token}` } : {};
}

function useFirebaseAuthPhase(): AuthPhase {
  const hydrated = useMarketingStore((s) => s.hydrated);
  const hasUser = useMarketingStore((s) => Boolean(s.user));
  // Local mode (Firebase not configured): session lives only in the store.
  const localMode = !isFirebaseConfigured();
  const [firebasePhase, setFirebasePhase] = useState<AuthPhase>("pending");

  useEffect(() => {
    const auth = localMode ? null : getFirebaseAuth();
    if (!auth) return;
    // Fires once Firebase has restored (or failed to restore) the session.
    return onAuthStateChanged(auth, (fbUser) => {
      setFirebasePhase(fbUser ? "in" : "out");
    });
  }, [localMode]);

  if (!hydrated) return "pending";
  if (localMode) return hasUser ? "in" : "out";
  if (firebasePhase === "pending") return "pending";
  if (firebasePhase === "out" || !hasUser) return "out";
  return "in";
}

export function MetaBanner() {
  const phase = useFirebaseAuthPhase();
  const isAdmin = useMarketingStore((s) => s.user?.role === "admin");
  const [status, setStatus] = useState<Status | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (phase !== "in") return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/meta/status", {
          headers: await authHeaders(),
          cache: "no-store",
        });
        if (!res.ok) throw new Error("status");
        const data = (await res.json()) as Status;
        if (!cancelled) setStatus(data);
      } catch {
        if (!cancelled) setStatus({ connected: false });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [phase]);

  async function connect() {
    if (phase !== "in") return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/meta/oauth/start", {
        method: "POST",
        headers: await authHeaders(),
      });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        throw new Error(data.error || "Não foi possível iniciar a conexão");
      }
      window.location.assign(data.url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Falha ao conectar");
      setBusy(false);
    }
  }

  if (phase !== "in" || !status) return null;

  if (status.connected) {
    return (
      <p className="mb-4 text-xs text-muted">
        Instagram nexalab.co conectado
      </p>
    );
  }

  return (
    <div className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm">
      <span>Instagram nexalab.co não conectado.</span>
      {isAdmin ? (
        <button
          type="button"
          onClick={connect}
          disabled={busy}
          className="rounded-md bg-amber-500 px-3 py-1 text-xs font-medium text-black disabled:opacity-60"
        >
          {busy ? "Abrindo…" : "Conectar Instagram"}
        </button>
      ) : (
        <span className="text-xs text-muted">
          Peça a um administrador para conectar.
        </span>
      )}
      {error ? <span className="text-xs text-red-500">{error}</span> : null}
    </div>
  );
}
