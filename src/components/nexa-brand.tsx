import Image from "next/image";
import { cn } from "@/lib/utils";

/** Marca Nexa Lab feita a partir do símbolo fornecido pela equipe. */
export function NexaBrand({
  compact = false,
  className,
}: {
  compact?: boolean;
  className?: string;
}) {
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-2.5", className)}>
      <Image
        src="/nexa-logo-icon.png"
        alt=""
        aria-hidden="true"
        width={80}
        height={80}
        priority
        className="h-10 w-10 shrink-0 object-contain"
      />
      {!compact ? (
        <span className="min-w-0 flex flex-col justify-center">
          <strong className="truncate text-[17px] font-bold leading-tight tracking-[-0.045em] text-white">
            Nexa <span className="text-[#baff23]">Lab</span>
          </strong>
          <span className="truncate text-[10px] font-medium text-white/45">
            Marketing Interno
          </span>
        </span>
      ) : null}
    </span>
  );
}
