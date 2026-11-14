"use client";

import { useId, useState } from "react";
import type { Idea, IdeaTarget } from "@/lib/types";
import { ACCOUNTS } from "@/lib/types";
import { Button, Field, Input, Modal, Segmented, Textarea } from "@/components/ui";
import { toast } from "@/components/toast";
import { isSafeUrl, uniqueTags } from "@/lib/utils";
import { useMarketingStore } from "@/store/marketing-store";

type Props = {
  open: boolean;
  onClose: () => void;
  initial?: Idea | null;
};

/** O formulário só existe enquanto o modal está aberto (sempre começa limpo). */
export function IdeaFormModal(props: Props) {
  if (!props.open) return null;
  return <IdeaFormDialog key={props.initial?.id ?? "new"} {...props} />;
}

function IdeaFormDialog({ onClose, initial }: Props) {
  const addIdea = useMarketingStore((s) => s.addIdea);
  const updateIdea = useMarketingStore((s) => s.updateIdea);

  const formId = useId();
  const [title, setTitle] = useState(initial?.title || "");
  const [link, setLink] = useState(initial?.link || "");
  const [note, setNote] = useState(initial?.note || "");
  const [tags, setTags] = useState(initial?.tags?.join(", ") || "");
  const [target, setTarget] = useState<IdeaTarget>(initial?.target || "franquias");
  const [submitted, setSubmitted] = useState(false);

  const titleError = submitted && !title.trim() ? "Dê um título à ideia." : null;
  const linkError =
    submitted && link.trim() && !isSafeUrl(link.trim())
      ? "Use um link completo, começando com https://"
      : null;
  const previewTags = uniqueTags(tags);

  function save(e: React.FormEvent) {
    e.preventDefault();
    setSubmitted(true);
    if (!title.trim()) return;
    if (link.trim() && !isSafeUrl(link.trim())) return;
    const payload = { title, link: link.trim(), note, tags: previewTags, target };
    if (initial) {
      updateIdea(initial.id, payload);
      toast("Ideia atualizada");
    } else {
      addIdea(payload);
      toast("Ideia salva no banco");
    }
    onClose();
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={initial ? "Editar ideia" : "Nova ideia"}
      description="Capture rápido: depois ela vira post no calendário."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form={formId}>
            {initial ? "Salvar alterações" : "Salvar ideia"}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={save} className="space-y-5" noValidate>
        <Field label="Título" htmlFor={`${formId}-title`} error={titleError}>
          <Input
            id={`${formId}-title`}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ex.: Bastidores do atendimento"
            aria-invalid={Boolean(titleError)}
            autoComplete="off"
          />
        </Field>

        <Field label="Link de referência" htmlFor={`${formId}-link`} hint="opcional" error={linkError}>
          <Input
            id={`${formId}-link`}
            type="url"
            inputMode="url"
            value={link}
            onChange={(e) => setLink(e.target.value)}
            placeholder="https://..."
            aria-invalid={Boolean(linkError)}
          />
        </Field>

        <Field label="Nota" htmlFor={`${formId}-note`} hint="opcional">
          <Textarea
            id={`${formId}-note`}
            rows={3}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </Field>

        <Field label="Tags" htmlFor={`${formId}-tags`} hint="separe por vírgula">
          <Input
            id={`${formId}-tags`}
            value={tags}
            onChange={(e) => setTags(e.target.value)}
            placeholder="reels, depoimento, app"
            autoComplete="off"
          />
          {previewTags.length > 0 ? (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {previewTags.map((t) => (
                <span
                  key={t.toLowerCase()}
                  className="rounded-full bg-[#f1f0ee] px-2 py-0.5 text-[11px] text-muted"
                >
                  #{t}
                </span>
              ))}
            </div>
          ) : null}
        </Field>

        <div className="space-y-1.5">
          <p className="text-[13px] font-medium text-foreground">Perfil</p>
          <Segmented
            label="Perfil"
            value={target}
            onChange={setTarget}
            options={[
              ...ACCOUNTS.map((a) => ({ value: a.key as IdeaTarget, label: a.name, color: a.color })),
              { value: "both" as IdeaTarget, label: "Ambos", color: "#111113" },
            ]}
          />
        </div>
      </form>
    </Modal>
  );
}
