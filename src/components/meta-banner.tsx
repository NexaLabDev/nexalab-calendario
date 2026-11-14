"use client";

import { useEffect, useState } from "react";
import { getFirebaseAuth } from "@/lib/firebase/client";

type Status = { connected: boolean; igUserId?: string; expiresAt?: string };

async function authHeaders(): Promise<HeadersInit> {
  const token = await getFirebaseAuth()?.currentUser?.getIdToken();
  return token ? { authorization: `Bearer ${token}` } : {};
}

export function MetaBanner() {
  const [status, setStatus] = useState<Status | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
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
  }, []);

  async function connect() {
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

  if (!status) return null;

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
      <button
        type="button"
        onClick={connect}
        disabled={busy}
        className="rounded-md bg-amber-500 px-3 py-1 text-xs font-medium text-black disabled:opacity-60"
      >
        {busy ? "Abrindo…" : "Conectar Instagram"}
      </button>
      {error ? <span className="text-xs text-red-500">{error}</span> : null}
    </div>
  );
}
