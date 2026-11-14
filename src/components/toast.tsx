"use client";

import { useEffect } from "react";
import { create } from "zustand";
import { CheckCircle2, X } from "lucide-react";
import { uid } from "@/lib/utils";

type Toast = {
  id: string;
  message: string;
  action?: { label: string; onClick: () => void };
};

type ToastState = {
  toasts: Toast[];
  push: (t: Omit<Toast, "id">) => void;
  dismiss: (id: string) => void;
};

const useToastStore = create<ToastState>((set, get) => ({
  toasts: [],
  push: (t) => set({ toasts: [...get().toasts.slice(-2), { ...t, id: uid("toast") }] }),
  dismiss: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
}));

/** Mostra um aviso curto no canto da tela. */
export function toast(message: string, action?: Toast["action"]) {
  useToastStore.getState().push({ message, action });
}

function ToastItem({ toast: t }: { toast: Toast }) {
  const dismiss = useToastStore((s) => s.dismiss);

  useEffect(() => {
    const timer = window.setTimeout(() => dismiss(t.id), t.action ? 6000 : 3500);
    return () => window.clearTimeout(timer);
  }, [t.id, t.action, dismiss]);

  return (
    <div className="animate-pop-in pointer-events-auto flex w-full items-center gap-3 rounded-2xl bg-[#111113] px-4 py-3 text-sm text-white shadow-[0_18px_40px_rgba(0,0,0,0.25)] sm:w-auto sm:min-w-[300px]">
      <CheckCircle2 className="h-4 w-4 shrink-0 text-[#4ADE80]" aria-hidden />
      <span className="flex-1">{t.message}</span>
      {t.action ? (
        <button
          type="button"
          onClick={() => {
            t.action?.onClick();
            dismiss(t.id);
          }}
          className="rounded-lg px-2 py-1 text-sm font-semibold text-white underline-offset-2 hover:underline"
        >
          {t.action.label}
        </button>
      ) : null}
      <button
        type="button"
        onClick={() => dismiss(t.id)}
        className="rounded-lg p-1 text-white/60 hover:bg-white/10 hover:text-white"
        aria-label="Fechar aviso"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

export function Toaster() {
  const toasts = useToastStore((s) => s.toasts);
  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-[60] flex flex-col items-center gap-2 p-4 sm:items-end"
    >
      {toasts.map((t) => (
        <ToastItem key={t.id} toast={t} />
      ))}
    </div>
  );
}
