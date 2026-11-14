"use client";

import { useId, useState } from "react";
import { Download, Sparkles, Trash2 } from "lucide-react";
import type { AccountKey, MediaAsset, Post, PostFormat, PostStatus } from "@/lib/types";
import {
  ACCOUNTS,
  CAPTION_LIMIT,
  FORMAT_LABEL,
  STATUS_COLOR,
  STATUS_LABEL,
  STATUS_ORDER,
} from "@/lib/types";
import { MediaUploader } from "@/components/media-uploader";
import { Button, Field, Input, Modal, Segmented, Select, Textarea } from "@/components/ui";
import { toast } from "@/components/toast";
import { downloadPostPackage } from "@/lib/download";
import { ensureNotificationPermission } from "@/lib/notifications";
import { polishTitle } from "@/lib/title-polish";
import { cn, nextFullHourISO, toLocalInputValue } from "@/lib/utils";
import { useMarketingStore } from "@/store/marketing-store";

type Props = {
  open: boolean;
  onClose: () => void;
  initial?: Partial<Post> | null;
  editId?: string | null;
};

/**
 * O formulário só existe enquanto o modal está aberto. Assim ele sempre começa
 * com os dados certos, sem precisar "resetar" campos a cada abertura.
 */
export function PostFormModal(props: Props) {
  if (!props.open) return null;
  return <PostFormDialog key={props.editId ?? "new"} {...props} />;
}

function PostFormDialog({ onClose, initial, editId }: Props) {
  const addPost = useMarketingStore((s) => s.addPost);
  const updatePost = useMarketingStore((s) => s.updatePost);
  const removePost = useMarketingStore((s) => s.removePost);
  const restorePost = useMarketingStore((s) => s.restorePost);
  const employees = useMarketingStore((s) => s.employees);

  const formId = useId();
  const [account, setAccount] = useState<AccountKey>(initial?.account || "franquias");
  const [title, setTitle] = useState(initial?.title || "");
  const [caption, setCaption] = useState(initial?.caption || "");
  const [format, setFormat] = useState<PostFormat>(initial?.format || "feed");
  const [status, setStatus] = useState<PostStatus>(initial?.status || "draft");
  const [scheduledAt, setScheduledAt] = useState(
    toLocalInputValue(initial?.scheduledAt || nextFullHourISO()),
  );
  const [media, setMedia] = useState<MediaAsset[]>(initial?.media || []);
  const [assigneeId, setAssigneeId] = useState(initial?.assigneeId || "");
  const [rejectionReason, setRejectionReason] = useState(
    initial?.rejectionReason || "",
  );
  const [submitted, setSubmitted] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const titleError = submitted && !title.trim() ? "Dê um título ao post." : null;
  const dateError = submitted && !scheduledAt ? "Escolha data e hora." : null;
  const rejectError =
    submitted && status === "rejected" && !rejectionReason.trim()
      ? "Informe o motivo da reprovação."
      : null;
  const captionTooLong = caption.length > CAPTION_LIMIT;
  const canDownload =
    (status === "approved" || status === "published") && media.length > 0;
  const activeEmployees = employees.filter((e) => e.active);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSubmitted(true);
    if (!title.trim() || !scheduledAt || captionTooLong) return;
    if (status === "rejected" && !rejectionReason.trim()) return;
    await ensureNotificationPermission();
    const cleanedTitle = polishTitle(title);
    setTitle(cleanedTitle);
    const iso = new Date(scheduledAt).toISOString();
    const data = {
      account,
      title: cleanedTitle,
      caption,
      format,
      status,
      scheduledAt: iso,
      media,
      assigneeId: assigneeId || undefined,
      rejectionReason: status === "rejected" ? rejectionReason.trim() : "",
      polishTitleOnSave: false as const,
    };
    if (editId) {
      updatePost(editId, data);
      toast(
        status === "approved" && initial?.status !== "approved"
          ? "Post aprovado — notificação enviada"
          : status === "rejected"
            ? "Post reprovado"
            : "Post atualizado",
      );
    } else {
      addPost({ ...data, ideaId: initial?.ideaId });
      toast(initial?.ideaId ? "Ideia agendada no calendário" : "Post criado");
    }
    onClose();
  }

  function remove() {
    if (!editId) return;
    const removed = removePost(editId);
    onClose();
    if (removed) {
      toast("Post excluído", { label: "Desfazer", onClick: () => restorePost(removed) });
    }
  }

  async function downloadPackage() {
    if (!editId) {
      toast("Salve o post antes de baixar");
      return;
    }
    setDownloading(true);
    try {
      const post: Post = {
        id: editId,
        account,
        title: title.trim() || "post",
        caption,
        format,
        status,
        scheduledAt: new Date(scheduledAt).toISOString(),
        checklistDone: initial?.checklistDone || false,
        createdAt: initial?.createdAt || new Date().toISOString(),
        createdBy: initial?.createdBy || "anon",
        media,
        approvedAt: initial?.approvedAt,
        ideaId: initial?.ideaId,
      };
      await downloadPostPackage(post);
      toast("Pacote baixado");
    } catch {
      toast("Falha ao montar o download");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={editId ? "Editar post" : "Novo post"}
      description="Programe para Franquias ou App MG CNH — com foto/vídeo"
      footer={
        <>
          {editId ? (
            <Button variant="danger" onClick={remove} className="mr-auto">
              <Trash2 className="h-4 w-4" />
              Excluir
            </Button>
          ) : null}
          {canDownload ? (
            <Button
              disabled={downloading}
              onClick={() => void downloadPackage()}
              className="bg-brand text-white shadow-[0_10px_28px_rgba(225,29,46,0.35)] hover:bg-brand-hover"
            >
              <Download className="h-4 w-4" />
              {downloading ? "Preparando…" : "Baixar arquivos"}
            </Button>
          ) : null}
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form={formId}>
            {editId ? "Salvar alterações" : "Criar post"}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={save} className="space-y-5" noValidate>
        <fieldset>
          <legend className="mb-1.5 text-[13px] font-medium text-foreground">Perfil</legend>
          <div className="grid grid-cols-2 gap-2">
            {ACCOUNTS.map((a) => {
              const active = account === a.key;
              return (
                <label
                  key={a.key}
                  className={cn(
                    "flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand",
                    active ? "border-transparent" : "border-line hover:bg-[#fafafa]",
                  )}
                  style={
                    active
                      ? { boxShadow: `0 0 0 2px ${a.color}`, backgroundColor: `${a.color}0a` }
                      : undefined
                  }
                >
                  <input
                    type="radio"
                    name="account"
                    value={a.key}
                    checked={active}
                    onChange={() => setAccount(a.key)}
                    className="sr-only"
                  />
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: a.color }}
                    aria-hidden
                  />
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-foreground">{a.name}</span>
                    <span className="block truncate text-xs text-soft">{a.handle}</span>
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <Field
          label="Título"
          htmlFor={`${formId}-title`}
          error={titleError}
          hint="Escreva solto — ao salvar o título é arrumado (a legenda não)"
        >
          <div className="flex gap-2">
            <Input
              id={`${formId}-title`}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onBlur={() => {
                if (title.trim()) setTitle(polishTitle(title));
              }}
              placeholder="ex: teaser da nova unidade em bh"
              aria-invalid={Boolean(titleError)}
              autoComplete="off"
              className="flex-1"
            />
            <Button
              type="button"
              variant="secondary"
              title="Arrumar título"
              onClick={() => setTitle(polishTitle(title))}
            >
              <Sparkles className="h-4 w-4" />
            </Button>
          </div>
        </Field>

        <Field
          label="Legenda / nota"
          htmlFor={`${formId}-caption`}
          hint={
            <span className={cn(captionTooLong && "font-semibold text-[#b4111f]")}>
              {caption.length}/{CAPTION_LIMIT} · sem auto-ajuste
            </span>
          }
          error={captionTooLong ? "A legenda passou do limite do Instagram." : null}
        >
          <Textarea
            id={`${formId}-caption`}
            rows={4}
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            aria-invalid={captionTooLong}
          />
        </Field>

        <Field label="Responsável">
          <Select value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)}>
            <option value="">Sem atribuição</option>
            {activeEmployees.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
                {e.role === "admin" ? " (admin)" : ""}
              </option>
            ))}
          </Select>
        </Field>

        <div className="space-y-1.5">
          <p className="text-[13px] font-medium text-foreground">Mídia (foto / vídeo)</p>
          <MediaUploader
            value={media}
            onChange={setMedia}
            allowDownload={status === "approved" || status === "published"}
          />
          {status !== "approved" && status !== "published" ? (
            <p className="text-xs text-muted">
              O download do pacote libera quando o status for <strong>Aprovado</strong>.
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <p className="text-[13px] font-medium text-foreground">Formato</p>
          <Segmented
            label="Formato"
            value={format}
            onChange={setFormat}
            options={(Object.keys(FORMAT_LABEL) as PostFormat[]).map((k) => ({
              value: k,
              label: FORMAT_LABEL[k],
            }))}
          />
        </div>

        <div className="space-y-1.5">
          <p className="text-[13px] font-medium text-foreground">Status</p>
          <Segmented
            label="Status"
            value={status}
            onChange={(next) => {
              setStatus(next);
              if (next !== "rejected") setRejectionReason("");
            }}
            options={STATUS_ORDER.map((k) => ({
              value: k,
              label: STATUS_LABEL[k],
              color: STATUS_COLOR[k],
            }))}
          />
        </div>

        {status === "rejected" ? (
          <Field
            label="Por que foi reprovado?"
            htmlFor={`${formId}-reject`}
            error={rejectError}
          >
            <Textarea
              id={`${formId}-reject`}
              rows={3}
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              placeholder="Ex.: legenda fora do tom / arte precisa de logo maior"
              aria-invalid={Boolean(rejectError)}
              className="border-[#f3c4c8] focus:border-[#b4111f]/50 focus:ring-[#b4111f]/10"
            />
          </Field>
        ) : null}

        <Field label="Data e hora" htmlFor={`${formId}-date`} error={dateError}>
          <Input
            id={`${formId}-date`}
            type="datetime-local"
            value={scheduledAt}
            onChange={(e) => setScheduledAt(e.target.value)}
            aria-invalid={Boolean(dateError)}
          />
        </Field>
      </form>
    </Modal>
  );
}
