"use client";

import { cn } from "@/lib/utils";

type Props = {
  name: string;
  color?: string;
  photoUrl?: string | null;
  size?: "sm" | "md" | "lg";
  className?: string;
  rounded?: "full" | "xl";
};

const SIZE = {
  sm: "h-7 w-7 text-[10px]",
  md: "h-9 w-9 text-xs",
  lg: "h-10 w-10 text-sm",
} as const;

export function EmployeeAvatar({
  name,
  color = "#9A9AA3",
  photoUrl,
  size = "md",
  className,
  rounded = "xl",
}: Props) {
  const initial = (name || "?").trim().slice(0, 1).toUpperCase() || "?";
  const radius = rounded === "full" ? "rounded-full" : "rounded-xl";

  if (photoUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={photoUrl}
        alt={name}
        className={cn(
          "shrink-0 object-cover",
          SIZE[size],
          radius,
          className,
        )}
      />
    );
  }

  return (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center font-semibold text-white",
        SIZE[size],
        radius,
        className,
      )}
      style={{ backgroundColor: color }}
      aria-hidden
    >
      {initial}
    </span>
  );
}
