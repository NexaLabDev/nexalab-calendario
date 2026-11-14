"use client";

import { useId, useState } from "react";
import { Download, Sparkles, Trash2 } from "lucide-react";
import type { MediaAsset, Post, PostFormat, PostStatus } from "@/lib/types";
import {
  CAPTION_LIMIT,
  FORMAT_LABEL,
  STATUS_COLOR,
  STATUS_LABEL,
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

type PostFormValues = {
  title: string;
  caption: string;
  format: PostFormat;
  status: PostStatus;
  scheduledAt: string;
  scheduledAtInput: string;
  media: MediaAsset[];
  assigneeId: string | undefined;
};

/** Fields that differ from the post as it was when the form was opened. */
function buildPostPatch(
  initial: Partial<Post> | null | undefined,
  values: PostFormValues,
): Partial<Post> {
  const patch: Partial<Post> = {};
  if (values.title !== (initial?.title ?? "")) patch.title = values.title;
  if (values.caption !== (initial?.caption ?? "")) patch.caption = values.caption;
  if (values.format !== (initial?.format ?? "feed")) patch.format = values.format;
  if (values.status !== (initial?.status ?? "scheduled")) patch.status = values.status;
  // Compare at the input's (minute) precision so untouched dates keep their exact value.
  const initialInput = initial?.scheduledAt
    ? toLocalInputValue(initial.scheduledAt)
    : "";
  if (values.scheduledAtInput !== initialInput) {
    patch.scheduledAt = values.scheduledAt;
  }
  if (JSON.stringify(values.media) !== JSON.stringify(initial?.media ?? [])) {
    patch.media = values.media;
  }
  if (values.assigneeId !== (initial?.assigneeId || undefined)) {
    patch.assigneeId = values.assigneeId;
  }
  return patch;
}

/** Only the cron may set publishing/published; people can schedule or flag an error. */
function manualStatuses(current: PostStatus): PostStatus[] {
  if (current === "published") return ["published"];
  if (current === "publishing") return ["publishing", "scheduled", "error"];
  return ["scheduled", "error"];
}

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
  const [title, setTitle] = useState(initial?.title || "");
  const [caption, setCaption] = useState(initial?.caption || "");
  const [format, setFormat] = useState<PostFormat>(initial?.format || "feed");
  const [status, setStatus] = useState<PostStatus>(initial?.status || "scheduled");
  const [scheduledAt, setScheduledAt] = useState(
    toLocalInputValue(initial?.scheduledAt || nextFullHourISO()),
  );
  const [media, setMedia] = useState<MediaAsset[]>(initial?.media || []);
  const [assigneeId, setAssigneeId] = useState(initial?.assigneeId || "");
  const [submitted, setSubmitted] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const titleError = submitted && !title.trim() ? "Dê um título ao post." : null;
  const dateError = submitted && !scheduledAt ? "Escolha data e hora." : null;
  const captionTooLong = caption.length > CAPTION_LIMIT;
  const canDownload = status === "published" && media.length > 0;
  const activeEmployees = employees.filter((e) => e.active);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSubmitted(true);
    if (!title.trim() || !scheduledAt || captionTooLong) return;
    await ensureNotificationPermission();
    const cleanedTitle = polishTitle(title);
    setTitle(cleanedTitle);
    const iso = new Date(scheduledAt).toISOString();
    if (editId) {
      // Only send what the user changed: the post may have been updated on the
      // server (e.g. published by the cron) since this form was opened.
      const patch = buildPostPatch(initial, {
        title: cleanedTitle,
        caption,
        format,
        status,
        scheduledAt: iso,
        scheduledAtInput: scheduledAt,
        media,
        assigneeId: assigneeId || undefined,
      });
      if (Object.keys(patch).length > 0) {
        updatePost(editId, { ...patch, polishTitleOnSave: false });
      }
      toast("Post atualizado");
    } else {
      addPost({
        account: "nexalab",
        title: cleanedTitle,
        caption,
        format,
        status,
        scheduledAt: iso,
        media,
        assigneeId: assigneeId || undefined,
        polishTitleOnSave: false,
        ideaId: initial?.ideaId,
      });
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
        account: "nexalab",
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
      description="Programe o conteúdo da Nexa Lab — com foto/vídeo"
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
            allowDownload={status === "published"}
          />
          {status !== "published" ? (
            <p className="text-xs text-muted">
              O download do pacote libera quando o status for <strong>Publicado</strong>.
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
            onChange={setStatus}
            options={manualStatuses(initial?.status || "scheduled").map((k) => ({
              value: k,
              label: STATUS_LABEL[k],
              color: STATUS_COLOR[k],
            }))}
          />
        </div>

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
