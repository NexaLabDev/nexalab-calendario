"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  CalendarDays,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  House,
  Image as ImageIcon,
  LogOut,
  Menu,
  Layers,
  Settings,
  Users,
  X,
} from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { NexaBrand } from "@/components/nexa-brand";
import { getFirebaseAuth } from "@/lib/firebase/client";
import { cn } from "@/lib/utils";
import { useMarketingStore } from "@/store/marketing-store";

const principalLinks = [
  { href: "/hoje", label: "Dashboard", icon: House },
  { href: "/ideias", label: "Banco de ideias", icon: Layers },
  { href: "/calendario", label: "Calendário de Postagem", icon: CalendarDays },
  { href: "/ideias-diversas", label: "Posts & Vídeos", icon: ImageIcon },
  { href: "/tarefas", label: "Tarefas", icon: CheckSquare },
];

const gestaoLinks = [
  { href: "#analytics", label: "Analytics", icon: BarChart3, disabled: true },
  { href: "#equipe", label: "Equipe", icon: Users, disabled: true },
];

function useLogout() {
  const logout = useMarketingStore((s) => s.logout);
  return async () => {
    const auth = getFirebaseAuth();
    if (auth) await auth.signOut().catch(() => undefined);
    logout();
  };
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "NX";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function roleLabel(role?: string) {
  if (role === "admin") return "Admin";
  if (role === "editor") return "Marketing";
  return "Marketing";
}

function NavItem({
  href,
  label,
  icon: Icon,
  active,
  expanded,
  disabled,
  onClick,
}: {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  active?: boolean;
  expanded: boolean;
  disabled?: boolean;
  onClick?: () => void;
}) {
  const className = cn(
    "flex h-10 items-center transition",
    expanded ? "gap-3 rounded-xl px-3 text-[13px] font-medium" : "w-10 justify-center rounded-xl",
    disabled && "pointer-events-none opacity-40",
    active
      ? "bg-[#baff23] text-[#0b0d08] font-semibold shadow-[0_6px_20px_-8px_rgba(186,255,35,0.4)]"
      : "text-white/75 hover:bg-white/[0.06] hover:text-white",
  );

  const content = (
    <>
      <Icon className="h-[18px] w-[18px] shrink-0" strokeWidth={1.8} />
      {expanded ? <span className="truncate">{label}</span> : null}
    </>
  );

  if (disabled) {
    return (
      <span className={className} title={label} aria-hidden>
        {content}
      </span>
    );
  }

  return (
    <Link
      href={href}
      title={label}
      aria-label={label}
      aria-current={active ? "page" : undefined}
      onClick={onClick}
      className={className}
    >
      {content}
    </Link>
  );
}

export function Sidebar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [expanded, setExpanded] = useState(true);
  const pathname = usePathname();
  const logout = useLogout();
  const user = useMarketingStore((s) => s.user);
  const current =
    [...principalLinks, { href: "/config", label: "Configurações", icon: Settings }].find((l) =>
      pathname.startsWith(l.href),
    )?.label;

  useEffect(() => {
    try {
      const saved = localStorage.getItem("nexa-sidebar-expanded");
      if (saved === "0") setExpanded(false);
      if (saved === "1") setExpanded(true);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem("nexa-sidebar-expanded", expanded ? "1" : "0");
    } catch {
      /* ignore */
    }
  }, [expanded]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMobileOpen(false);
    document.addEventListener("keydown", onKey);
    const original = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = original;
    };
  }, [mobileOpen]);

  const displayName = user?.name || "Admin";
  const displayRole = roleLabel(user?.role);

  return (
    <>
      {/* Desktop — layout da imagem em dark */}
      <aside
        className={cn(
          "sidebar-dock sticky top-0 z-30 hidden h-dvh shrink-0 flex-col overflow-visible transition-[width] duration-200 lg:flex",
          expanded ? "w-[252px]" : "w-[76px]",
        )}
      >
        <div
          className={cn(
            "relative flex items-center border-b border-white/10 px-4 py-4",
            expanded ? "gap-2" : "flex-col gap-3",
          )}
        >
          <Link
            href="/hoje"
            className={cn("flex min-w-0 items-center", expanded ? "min-w-0 flex-1" : "justify-center")}
            aria-label="Nexa Lab — início"
          >
            <NexaBrand compact={!expanded} />
          </Link>
          <div className={cn("flex shrink-0 items-center gap-1", !expanded && "flex-col gap-1.5")}>
            <ThemeToggle compact />
            {expanded ? (
              <button
                type="button"
                onClick={() => setExpanded(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-white/70 transition hover:bg-white/10 hover:text-white"
                aria-label="Recolher menu"
                title="Recolher"
              >
                <ChevronLeft className="h-4 w-4" strokeWidth={2.2} />
              </button>
            ) : null}
          </div>

          {/* Enxuta: expandir na borda direita (lado do conteúdo), óbvio de achar */}
          {!expanded ? (
            <button
              type="button"
              onClick={() => setExpanded(true)}
              className="absolute top-1/2 -right-3 z-40 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-[#1a1a1a] text-white shadow-lg shadow-black/40 transition hover:bg-[#baff23] hover:border-[#baff23] hover:text-[#080b06]"
              aria-label="Expandir menu"
              title="Expandir menu"
            >
              <ChevronRight className="h-4 w-4" strokeWidth={2.4} />
            </button>
          ) : null}
        </div>

        <nav
          className={cn(
            "flex flex-1 flex-col gap-5 overflow-y-auto px-3 py-4",
            !expanded && "items-center",
          )}
        >
          <div className={cn("flex flex-col gap-1", !expanded && "items-center")}>
            {expanded ? (
              <p className="mb-1 px-3 text-[10px] font-bold tracking-[0.14em] text-white/35 uppercase">
                Principal
              </p>
            ) : null}
            {principalLinks.map(({ href, label, icon }) => (
              <NavItem
                key={href}
                href={href}
                label={label}
                icon={icon}
                expanded={expanded}
                active={pathname === href || pathname.startsWith(`${href}/`)}
              />
            ))}
          </div>

          <div className={cn("flex flex-col gap-1", !expanded && "items-center")}>
            {expanded ? (
              <p className="mb-1 px-3 text-[10px] font-bold tracking-[0.14em] text-white/35 uppercase">
                Gestão
              </p>
            ) : null}
            {gestaoLinks.map(({ href, label, icon, disabled }) => (
              <NavItem
                key={label}
                href={href}
                label={label}
                icon={icon}
                expanded={expanded}
                disabled={disabled}
              />
            ))}
          </div>

          <div className={cn("mt-auto flex flex-col gap-3", !expanded && "items-center")}>
            <div className="border-t border-white/10 pt-3">
              <NavItem
                href="/config"
                label="Configurações"
                icon={Settings}
                expanded={expanded}
                active={pathname.startsWith("/config")}
              />
            </div>

            {expanded ? (
              <div className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.03] px-2.5 py-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#baff23] text-[11px] font-bold text-[#0a0e06]">
                  {initials(displayName)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-semibold text-white">{displayName}</p>
                  <p className="truncate text-[11px] text-white/45">{displayRole}</p>
                </div>
                <button
                  type="button"
                  onClick={logout}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white/45 transition hover:bg-white/10 hover:text-white"
                  aria-label="Sair"
                  title="Sair"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={logout}
                className="flex h-10 w-10 items-center justify-center rounded-xl text-white/50 transition hover:bg-white/[0.06] hover:text-white"
                aria-label="Sair"
                title="Sair"
              >
                <LogOut className="h-[18px] w-[18px]" />
              </button>
            )}
          </div>
        </nav>
      </aside>

      {/* Mobile topo — menu à esquerda (intuitivo) */}
      <header className="sticky top-0 z-40 flex h-14 items-center gap-2 bg-[#090c09] px-3 text-white lg:hidden">
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg hover:bg-white/10"
          aria-label="Abrir menu"
        >
          <Menu className="h-5 w-5" />
        </button>
        <NexaBrand compact />
        <span className="min-w-0 flex-1 truncate text-sm font-medium text-white">
          {current ?? "Nexa Lab"}
        </span>
        <ThemeToggle compact />
      </header>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-black/50"
            onClick={() => setMobileOpen(false)}
            aria-hidden
          />
          <div className="absolute inset-y-0 left-0 flex w-[290px] max-w-[88vw] flex-col bg-[#090c09] text-white">
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-4">
              <div className="flex min-w-0 items-center gap-2.5">
                <NexaBrand />
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="inline-flex h-9 w-9 items-center justify-center"
                aria-label="Fechar"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <nav className="flex flex-1 flex-col gap-5 overflow-y-auto px-3 py-4">
              <div className="flex flex-col gap-1">
                <p className="mb-1 px-3 text-[10px] font-bold tracking-[0.14em] text-white/35 uppercase">
                  Principal
                </p>
                {principalLinks.map(({ href, label, icon }) => (
                  <NavItem
                    key={href}
                    href={href}
                    label={label}
                    icon={icon}
                    expanded
                    active={pathname === href || pathname.startsWith(`${href}/`)}
                    onClick={() => setMobileOpen(false)}
                  />
                ))}
              </div>
              <div className="flex flex-col gap-1">
                <p className="mb-1 px-3 text-[10px] font-bold tracking-[0.14em] text-white/35 uppercase">
                  Gestão
                </p>
                {gestaoLinks.map(({ href, label, icon, disabled }) => (
                  <NavItem
                    key={label}
                    href={href}
                    label={label}
                    icon={icon}
                    expanded
                    disabled={disabled}
                  />
                ))}
              </div>
              <div className="mt-auto flex flex-col gap-3 border-t border-white/10 pt-3">
                <NavItem
                  href="/config"
                  label="Configurações"
                  icon={Settings}
                  expanded
                  active={pathname.startsWith("/config")}
                  onClick={() => setMobileOpen(false)}
                />
                <div className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.03] px-2.5 py-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#baff23] text-[11px] font-bold text-[#0a0e06]">
                    {initials(displayName)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-semibold text-white">{displayName}</p>
                    <p className="truncate text-[11px] text-white/45">{displayRole}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileOpen(false);
                      void logout();
                    }}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white/45 transition hover:bg-white/10 hover:text-white"
                    aria-label="Sair"
                  >
                    <LogOut className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </nav>
          </div>
        </div>
      ) : null}
    </>
  );
}
