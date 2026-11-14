"use client";

import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import type { PostStatus } from "@/lib/types";
import { STATUS_COLOR, STATUS_LABEL } from "@/lib/types";
import { cn } from "@/lib/utils";

/* ───────────────────────── Cabeçalho de página ───────────────────────── */

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  actions,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <header className="mb-6 flex flex-col gap-4 md:mb-8 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0">
        {eyebrow ? (
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-[0.16em] text-brand">
            {eyebrow}
          </p>
        ) : null}
        <h1 className="font-display text-[28px] leading-tight text-foreground md:text-[34px]">
          {title}
        </h1>
        {subtitle ? (
          <p className="mt-1.5 max-w-2xl text-sm text-muted md:text-[15px]">{subtitle}</p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      ) : null}
    </header>
  );
}

/* ───────────────────────── Botões ───────────────────────── */

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger" | "dark";
  size?: "sm" | "md" | "lg";
};

export function Button({
  className,
  variant = "primary",
  size = "md",
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        "inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-xl font-medium transition-colors disabled:pointer-events-none disabled:opacity-50",
        size === "sm" && "h-8 px-2.5 text-[13px]",
        size === "md" && "h-10 px-4 text-sm",
        size === "lg" && "h-12 px-5 text-[15px]",
        variant === "primary" && "bg-brand text-white hover:bg-brand-hover dark:text-[#0a0e06] dark:font-semibold",
        variant === "secondary" &&
          "border border-line bg-panel text-foreground hover:border-soft hover:bg-background",
        variant === "ghost" &&
          "text-muted hover:bg-black/[0.05] hover:text-foreground dark:hover:bg-white/10",
        variant === "danger" &&
          "border border-[#f3c4c8] bg-panel text-[#b4111f] hover:bg-[#fff1f2] dark:border-[#7f1d1d] dark:hover:bg-[#3f1518]",
        variant === "dark" &&
          "bg-foreground text-background hover:opacity-90 dark:bg-zinc-100 dark:text-zinc-900",
        className,
      )}
      {...props}
    />
  );
}

export function IconButton({
  className,
  label,
  type = "button",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cn(
        "inline-flex h-9 w-9 items-center justify-center rounded-xl text-soft transition-colors hover:bg-black/[0.05] hover:text-foreground dark:hover:bg-white/10",
        className,
      )}
      {...props}
    />
  );
}

/* ───────────────────────── Campos ───────────────────────── */

const fieldBase =
  "w-full rounded-xl border border-line bg-panel text-sm text-foreground outline-none transition placeholder:text-soft hover:border-soft focus:border-brand/50 focus:ring-4 focus:ring-brand/10 aria-[invalid=true]:border-brand aria-[invalid=true]:ring-4 aria-[invalid=true]:ring-brand/10";

export function Input({
  className,
  icon,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { icon?: React.ReactNode }) {
  if (icon) {
    return (
      <div className={cn("relative", className)}>
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-soft">
          {icon}
        </span>
        <input className={cn(fieldBase, "h-10 pl-9 pr-3")} {...props} />
      </div>
    );
  }
  return <input className={cn(fieldBase, "h-10 px-3", className)} {...props} />;
}

export function Textarea({
  className,
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea className={cn(fieldBase, "resize-y px-3 py-2.5 leading-relaxed", className)} {...props} />
  );
}

export function Select({
  className,
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cn(fieldBase, "h-10 cursor-pointer px-3", className)} {...props}>
      {children}
    </select>
  );
}

export function Field({
  label,
  hint,
  error,
  children,
  htmlFor,
}: {
  label: string;
  hint?: React.ReactNode;
  error?: string | null;
  children: React.ReactNode;
  htmlFor?: string;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={htmlFor} className="text-[13px] font-medium text-foreground">
          {label}
        </label>
        {hint ? <span className="text-xs text-soft">{hint}</span> : null}
      </div>
      {children}
      {error ? (
        <p className="text-xs font-medium text-[#b4111f]" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/* ───────────────────────── Seletor em pílulas ───────────────────────── */

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
  className,
  size = "md",
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string; color?: string }[];
  label: string;
  className?: string;
  size?: "sm" | "md";
}) {
  const compact = size === "sm";
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn(
        "inline-flex max-w-full overflow-x-auto rounded-xl border border-line bg-panel",
        compact ? "gap-0.5 p-0.5" : "gap-1 p-1",
        className,
      )}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(opt.value)}
            className={cn(
              "inline-flex shrink-0 items-center font-medium transition-colors",
              compact
                ? "h-7 gap-1 rounded-md px-2 text-xs"
                : "h-8 gap-1.5 rounded-lg px-3 text-[13px]",
              active
                ? "bg-brand text-white dark:text-[#0a0e06]"
                : "text-muted hover:bg-black/[0.04] hover:text-foreground dark:hover:bg-white/10",
            )}
          >
            {opt.color ? (
              <span
                className={cn("rounded-full", compact ? "h-1.5 w-1.5" : "h-2 w-2")}
                style={{ backgroundColor: opt.color }}
                aria-hidden
              />
            ) : null}
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

/* ───────────────────────── Etiquetas ───────────────────────── */

export function Badge({
  children,
  color,
  className,
}: {
  children: React.ReactNode;
  color?: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold",
        className,
      )}
      style={{
        backgroundColor: color ? `${color}22` : "color-mix(in srgb, var(--foreground) 8%, transparent)",
        color: color || "var(--foreground)",
      }}
    >
      {children}
    </span>
  );
}

export function StatusPill({ status }: { status: PostStatus }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted">
      <span
        className="h-2 w-2 rounded-full"
        style={{ backgroundColor: STATUS_COLOR[status] }}
        aria-hidden
      />
      {STATUS_LABEL[status]}
    </span>
  );
}

/* ───────────────────────── Superfícies ───────────────────────── */

export function Card({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "rounded-2xl border border-line bg-panel shadow-[0_1px_2px_rgba(17,17,19,0.04)] dark:shadow-[0_10px_28px_-24px_rgba(0,0,0,0.85)]",
        className,
      )}
      {...props}
    />
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-line bg-panel/60 px-6 py-12 text-center">
      {icon ? (
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-panel text-soft shadow-[0_1px_2px_rgba(17,17,19,0.06)] ring-1 ring-line">
          {icon}
        </div>
      ) : null}
      <p className="font-display text-lg text-foreground">{title}</p>
      {description ? <p className="mt-1 max-w-sm text-sm text-muted">{description}</p> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

/* ───────────────────────── Modal acessível ───────────────────────── */

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    const first = panel?.querySelector<HTMLElement>(
      "input:not([disabled]), textarea:not([disabled]), select:not([disabled])",
    );
    (first ?? panel)?.focus();

    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        onCloseRef.current();
        return;
      }
      if (e.key !== "Tab" || !panel) return;
      const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (items.length === 0) return;
      const firstItem = items[0];
      const lastItem = items[items.length - 1];
      if (e.shiftKey && document.activeElement === firstItem) {
        e.preventDefault();
        lastItem.focus();
      } else if (!e.shiftKey && document.activeElement === lastItem) {
        e.preventDefault();
        firstItem.focus();
      }
    }

    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = originalOverflow;
      previouslyFocused?.focus?.();
    };
  }, [open]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
      <div
        className="animate-fade-in absolute inset-0 bg-[#0b0b0c]/50 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
        className="animate-pop-in relative flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-3xl bg-panel shadow-[0_30px_80px_rgba(0,0,0,0.25)] outline-none sm:rounded-3xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-line px-5 pb-4 pt-5 sm:px-6">
          <div>
            <h2 id={titleId} className="font-display text-xl text-foreground">
              {title}
            </h2>
            {description ? (
              <p id={descId} className="mt-0.5 text-sm text-muted">
                {description}
              </p>
            ) : null}
          </div>
          <IconButton label="Fechar" onClick={onClose} className="-mr-2 -mt-1">
            <X className="h-5 w-5" />
          </IconButton>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
        {footer ? (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line px-5 py-4 sm:px-6">
            {footer}
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}
