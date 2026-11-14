"use client";

import { Moon, Sun } from "lucide-react";
import { cn } from "@/lib/utils";
import { useTheme } from "@/components/theme-provider";

export function ThemeToggle({
  className,
  compact,
}: {
  className?: string;
  compact?: boolean;
}) {
  const { theme, ready, toggleTheme } = useTheme();
  const isDark = theme === "dark";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={
        !ready ? "Alternar tema" : isDark ? "Ativar tema claro" : "Ativar tema escuro"
      }
      title={!ready ? "Tema" : isDark ? "Tema claro" : "Tema escuro"}
      className={cn(
        "inline-flex items-center justify-center transition",
        compact
          ? "h-8 w-8 rounded-lg border border-white/10 bg-white/[0.04] text-white/75 hover:bg-white/10 hover:text-white"
          : "h-9 w-9 rounded-full border border-line bg-panel text-foreground hover:bg-background",
        className,
      )}
    >
      {/* Ícone estável até hidratar — evita mismatch SSR/client */}
      <span className="relative h-4 w-4" suppressHydrationWarning>
        {ready && isDark ? (
          <Sun className="h-4 w-4" strokeWidth={2} />
        ) : (
          <Moon className="h-4 w-4" strokeWidth={2} />
        )}
      </span>
    </button>
  );
}
