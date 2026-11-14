"use client";

import { useState } from "react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Check, Download, ImageIcon, Pencil } from "lucide-react";
import { Badge, IconButton, StatusPill } from "@/components/ui";
import { toast } from "@/components/toast";
import { downloadPostPackage } from "@/lib/download";
import { FORMAT_LABEL, getAccount, type Post } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useMarketingStore } from "@/store/marketing-store";

export function isPostDone(post: Post) {
  return post.checklistDone || post.status === "published";
}

export function canDownloadPost(post: Post) {
  return (
    (post.status === "approved" || post.status === "published") &&
    (post.media?.length || 0) > 0
  );
}

/** Linha de post com marcação de checklist (usada em Hoje). */
export function PostRow({
  post,
  onToggle,
  onEdit,
  showDate = false,
}: {
  post: Post;
  onToggle?: () => void;
  onEdit: () => void;
  showDate?: boolean;
}) {
  const employees = useMarketingStore((s) => s.employees);
  const account = getAccount(post.account);
  const done = isPostDone(post);
  const date = new Date(post.scheduledAt);
  const mediaCount = post.media?.length || 0;
  const assignee = employees.find((e) => e.id === post.assigneeId);
  const [downloading, setDownloading] = useState(false);

  async function handleDownload() {
    setDownloading(true);
    try {
      await downloadPostPackage(post);
      toast("Pacote baixado");
    } catch {
      toast("Falha no download");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div
      className={cn(
        "group flex items-center gap-3 rounded-2xl border border-line bg-panel p-3 pr-2 transition-colors sm:gap-4 sm:p-4 sm:pr-3",
        done && "bg-[#fbfbfa]",
      )}
    >
      {onToggle ? (
        <button
          type="button"
          role="checkbox"
          aria-checked={done}
          onClick={onToggle}
          disabled={post.status === "published"}
          aria-label={done ? `Desmarcar “${post.title}”` : `Marcar “${post.title}” como feito`}
          title={post.status === "published" ? "Já publicado" : undefined}
          className={cn(
            "flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 transition-colors",
            done
              ? "border-brand bg-brand text-white"
              : "border-[#d0cfd4] text-transparent hover:border-brand hover:text-brand/40",
          )}
        >
          <Check className="h-4 w-4" strokeWidth={3} />
        </button>
      ) : null}

      <div className="w-12 shrink-0 text-center">
        <p className={cn("text-[15px] font-semibold tabular-nums text-foreground", done && "text-soft")}>
          {format(date, "HH:mm")}
        </p>
        {showDate ? (
          <p className="text-[11px] capitalize text-soft">{format(date, "EEE d", { locale: ptBR })}</p>
        ) : null}
      </div>

      <span className="h-10 w-[3px] shrink-0 rounded-full" style={{ backgroundColor: account.color }} aria-hidden />

      <button type="button" onClick={onEdit} className="min-w-0 flex-1 text-left">
        <p
          className={cn(
            "line-clamp-2 text-[15px] font-semibold leading-snug text-foreground sm:line-clamp-1",
            done && "text-soft line-through decoration-[#c4c4cc]",
          )}
        >
          {post.title}
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
          <Badge color={account.color}>{account.name}</Badge>
          <span className="text-xs text-muted">{FORMAT_LABEL[post.format]}</span>
          <StatusPill status={post.status} />
          {mediaCount > 0 ? (
            <span className="inline-flex items-center gap-1 text-xs text-muted">
              <ImageIcon className="h-3.5 w-3.5" />
              {mediaCount}
            </span>
          ) : null}
          {assignee ? <Badge color={assignee.color}>{assignee.name}</Badge> : null}
        </div>
        {post.status === "rejected" && post.rejectionReason ? (
          <p className="mt-1.5 line-clamp-2 text-sm text-[#b4111f]">
            Reprovado: {post.rejectionReason}
          </p>
        ) : post.caption ? (
          <p className="mt-1.5 hidden truncate text-sm text-muted sm:block">{post.caption}</p>
        ) : null}
      </button>

      {canDownloadPost(post) ? (
        <button
          type="button"
          onClick={() => void handleDownload()}
          disabled={downloading}
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-brand px-3 text-xs font-bold text-white shadow-[0_8px_20px_rgba(225,29,46,0.35)] hover:bg-brand-hover disabled:opacity-60"
          aria-label={downloading ? "Preparando download" : `Baixar pacote de “${post.title}”`}
          title="Baixar arquivos"
        >
          <Download className="h-4 w-4" />
          <span className="hidden sm:inline">{downloading ? "…" : "Baixar"}</span>
        </button>
      ) : null}

      <IconButton label={`Editar “${post.title}”`} onClick={onEdit} className="shrink-0">
        <Pencil className="h-4 w-4" />
      </IconButton>
    </div>
  );
}
