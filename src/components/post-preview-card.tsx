"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  CalendarDays,
  Check,
  CheckCircle2,
  Clapperboard,
  Copy,
  Download,
  MessageSquareText,
  Paperclip,
  Pencil,
  Tag,
  X,
  XCircle,
} from "lucide-react";
import { EmployeeAvatar } from "@/components/employee-avatar";
import { toast } from "@/components/toast";
import { canDownloadPost } from "@/components/post-row";
import { downloadPostPackage } from "@/lib/download";
import {
  FORMAT_LABEL,
  STATUS_COLOR,
  STATUS_LABEL,
  getAccount,
  type Post,
  type PostStatus,
} from "@/lib/types";
import { cn } from "@/lib/utils";
import { useMarketingStore } from "@/store/marketing-store";

type Props = {
  post: Post | null;
  onClose: () => void;
  onEdit: (post: Post) => void;
};

function statusChip(status: PostStatus) {
  if (status === "approved" || status === "published") {
    return {
      className: "bg-[#e8f8ee] text-[#15803d]",
      Icon: CheckCircle2,
    };
  }
  if (status === "rejected") {
    return {
      className: "bg-[#fff1f2] text-[#b4111f]",
      Icon: XCircle,
    };
  }
  return {
    className: "bg-background text-muted",
    Icon: null as typeof CheckCircle2 | null,
  };
}

export function PostPreviewCard({ post, onClose, onEdit }: Props) {
  const employees = useMarketingStore((s) => s.employees);
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [captionOpen, setCaptionOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    setCaptionOpen(false);
    setCopied(false);
  }, [post?.id]);

  useEffect(() => {
    if (!post) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [post, onClose]);

  if (!mounted || !post) return null;

  const account = getAccount(post.account);
  const assignee = employees.find((e) => e.id === post.assigneeId);
  const mediaCount = post.media?.length || 0;
  const caption = post.caption?.trim() || "";
  const longCaption = caption.length > 120;
  const canDownload = mediaCount > 0;
  const chip = statusChip(post.status);
  const ChipIcon = chip.Icon;
  const footerOk = post.status === "approved" || post.status === "published";

  async function copyCaption() {
    if (!caption) {
      toast("Este post não tem legenda");
      return;
    }
    try {
      await navigator.clipboard.writeText(caption);
      setCopied(true);
      toast("Legenda copiada");
      setTimeout(() => setCopied(false), 1600);
    } catch {
      toast("Não foi possível copiar");
    }
  }

  async function downloadAll() {
    setDownloading(true);
    try {
      await downloadPostPackage(post!);
      toast("Pacote baixado");
    } catch {
      toast("Falha no download");
    } finally {
      setDownloading(false);
    }
  }

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center p-3 sm:items-center sm:p-6">
      <button
        type="button"
        className="absolute inset-0 bg-black/40"
        aria-label="Fechar"
        onClick={onClose}
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Resumo: ${post.title}`}
        className="relative z-10 w-full max-w-[560px] overflow-hidden rounded-[22px] bg-panel shadow-[0_24px_64px_rgba(17,17,19,0.22)]"
      >
        <div className="h-[3px] w-full bg-brand" aria-hidden />

        <div className="px-6 pb-5 pt-5">
          {/* Cabeçalho */}
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="h-4 w-[3px] rounded-full bg-brand" aria-hidden />
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
                  Resumo do post
                </p>
              </div>
              <h2 className="mt-2 text-[28px] font-bold leading-tight tracking-[-0.02em] text-foreground">
                {post.title}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-background text-muted hover:bg-line hover:text-foreground"
              aria-label="Fechar"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Chips + data */}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-semibold text-white"
              style={{ backgroundColor: account.color }}
            >
              <Tag className="h-3 w-3" />
              {account.name}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-background px-2.5 py-1 text-[12px] font-semibold text-foreground">
              <Clapperboard className="h-3 w-3" />
              {FORMAT_LABEL[post.format]}
            </span>
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-semibold",
                chip.className,
              )}
            >
              {ChipIcon ? <ChipIcon className="h-3.5 w-3.5" /> : (
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: STATUS_COLOR[post.status] }}
                />
              )}
              {STATUS_LABEL[post.status]}
            </span>
            <span className="hidden h-4 w-px bg-[#e4e4e7] sm:block" aria-hidden />
            <span className="inline-flex items-center gap-1.5 text-[12px] text-muted">
              <CalendarDays className="h-3.5 w-3.5" />
              {format(new Date(post.scheduledAt), "EEEE, d MMM · HH:mm", {
                locale: ptBR,
              })}
            </span>
          </div>

          {assignee ? (
            <div className="mt-4 flex items-center gap-2.5 text-[14px] text-muted">
              <EmployeeAvatar
                name={assignee.name}
                color={assignee.color}
                photoUrl={assignee.photoUrl}
                size="md"
                rounded="full"
                className="!h-8 !w-8"
              />
              <span>
                Responsável:{" "}
                <strong className="font-semibold text-foreground">{assignee.name}</strong>
              </span>
            </div>
          ) : null}

          {post.status === "rejected" && post.rejectionReason ? (
            <div className="mt-4 rounded-2xl border border-[#fecdd3] bg-[#fff1f2] px-4 py-3 text-sm text-[#b4111f]">
              <strong>Reprovado:</strong>{" "}
              <span className="line-clamp-2">{post.rejectionReason}</span>
            </div>
          ) : null}

          {/* Legenda */}
          <div className="mt-4 rounded-2xl bg-background px-4 py-3.5">
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
                <MessageSquareText className="h-3.5 w-3.5" />
                Legenda
              </p>
              <button
                type="button"
                onClick={() => void copyCaption()}
                disabled={!caption}
                className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-panel px-2.5 py-1.5 text-[12px] font-semibold text-foreground hover:bg-background disabled:opacity-40"
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-[#16A34A]" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copied ? "Copiada" : "Copiar legenda"}
              </button>
            </div>

            {caption ? (
              <>
                <p
                  className={cn(
                    "whitespace-pre-wrap text-[14px] leading-relaxed text-[#18181b]",
                    !captionOpen && "line-clamp-3",
                  )}
                >
                  {caption}
                </p>
                {longCaption ? (
                  <button
                    type="button"
                    onClick={() => setCaptionOpen((v) => !v)}
                    className="mt-1.5 text-[12px] font-semibold text-brand hover:underline"
                  >
                    {captionOpen ? "Ver menos" : "Ver mais…"}
                  </button>
                ) : null}
              </>
            ) : (
              <p className="text-[14px] text-[#a1a1aa]">Sem legenda neste post.</p>
            )}
          </div>

          {/* Arquivos — só resumo, sem lista/miniatura */}
          <div className="mt-3 flex items-center gap-2 rounded-2xl border border-line px-4 py-3 text-[13px] text-muted">
            <Paperclip className="h-4 w-4 shrink-0 text-[#a1a1aa]" />
            {mediaCount > 0 ? (
              <p>
                <strong className="font-semibold text-foreground">
                  {mediaCount} arquivo{mediaCount > 1 ? "s" : ""} anexado
                  {mediaCount > 1 ? "s" : ""}
                </strong>
                <span className="text-[#a1a1aa]">
                  {" "}
                  · use o botão vermelho para baixar tudo
                </span>
              </p>
            ) : (
              <p>Nenhum arquivo anexado</p>
            )}
          </div>

          {/* Ações */}
          <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              disabled={!canDownload || downloading}
              onClick={() => void downloadAll()}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-brand px-4 text-[15px] font-bold text-white shadow-[0_10px_28px_rgba(225,29,46,0.35)] transition hover:bg-[#c81626] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Download className="h-5 w-5" />
              {downloading ? "Preparando…" : "Baixar arquivos"}
            </button>
            <button
              type="button"
              onClick={() => onEdit(post)}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-2xl border border-line bg-panel px-4 text-[15px] font-semibold text-foreground transition hover:bg-background"
            >
              <Pencil className="h-4 w-4" />
              Editar post
            </button>
          </div>

          {/* Rodapé de status */}
          <div
            className={cn(
              "mt-4 flex items-center justify-center gap-2 rounded-2xl px-3 py-2.5 text-[12px]",
              footerOk
                ? "bg-[#e8f8ee] text-[#166534]"
                : post.status === "rejected"
                  ? "bg-[#fff1f2] text-[#b4111f]"
                  : "bg-background text-muted",
            )}
          >
            {footerOk ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : post.status === "rejected" ? (
              <XCircle className="h-4 w-4 shrink-0" />
            ) : (
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: STATUS_COLOR[post.status] }}
              />
            )}
            <span>
              <strong className="font-semibold">Status: {STATUS_LABEL[post.status]}</strong>
              <span className="opacity-80">
                {" "}
                · clique em editar para o formulário completo
              </span>
            </span>
          </div>

          {!canDownloadPost(post) && mediaCount > 0 ? (
            <p className="mt-2 text-center text-[11px] text-[#a1a1aa]">
              Com status <strong>Aprovado</strong> o pacote fica oficialmente pronto.
            </p>
          ) : null}
        </div>
      </div>
    </div>,
    document.body,
  );
}
