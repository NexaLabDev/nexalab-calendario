"use client";

import { useMemo, useState } from "react";
import { format } from "date-fns";
import { CalendarPlus, Film, ImageIcon, Plus, Trash2 } from "lucide-react";
import { MediaUploader } from "@/components/media-uploader";
import { PostFormModal } from "@/components/post-form-modal";
import { toast } from "@/components/toast";
import {
  Badge,
  Button,
  EmptyState,
  Field,
  Input,
  Modal,
  PageHeader,
  Segmented,
  Textarea,
} from "@/components/ui";
import {
  ACCOUNTS,
  DIVERSE_KIND_LABEL,
  getAccount,
  type AccountKey,
  type DiverseIdea,
  type DiverseKind,
  type MediaAsset,
} from "@/lib/types";
import { atTenISO } from "@/lib/utils";
import { useMarketingStore } from "@/store/marketing-store";

function tomorrowAtTen() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return atTenISO(d);
}

export default function IdeiasDiversasPage() {
  const items = useMarketingStore((s) => s.diverseIdeas);
  const addDiverseIdea = useMarketingStore((s) => s.addDiverseIdea);
  const removeDiverseIdea = useMarketingStore((s) => s.removeDiverseIdea);

  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<DiverseKind>("post");
  const [note, setNote] = useState("");
  const [tags, setTags] = useState("");
  const [media, setMedia] = useState<MediaAsset[]>([]);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<"all" | DiverseKind>("all");
  const [scheduling, setScheduling] = useState<{
    item: DiverseIdea;
    account: AccountKey;
  } | null>(null);

  const filtered = useMemo(() => {
    const query = q.trim().toLowerCase();
    return items.filter((i) => {
      const kindOk = filter === "all" || i.kind === filter;
      const hay = `${i.title} ${i.note} ${i.tags.join(" ")}`.toLowerCase();
      return kindOk && (!query || hay.includes(query));
    });
  }, [items, q, filter]);

  function resetForm() {
    setTitle("");
    setKind("post");
    setNote("");
    setTags("");
    setMedia([]);
  }

  function save() {
    if (!title.trim()) {
      toast("Dê um título ao post/vídeo");
      return;
    }
    addDiverseIdea({
      title,
      kind,
      note,
      tags: tags.split(",").map((t) => t.trim()).filter(Boolean),
      media,
    });
    toast(kind === "video" ? "Vídeo diverso salvo" : "Post diverso salvo");
    setOpen(false);
    resetForm();
  }

  return (
    <div>
      <PageHeader
        title="Posts & vídeos diversos"
        subtitle="Banco de conteúdos soltos — foto e vídeo, sem prévia na lista."
        actions={
          <Button onClick={() => setOpen(true)}>
            <Plus className="h-4 w-4" />
            Novo conteúdo
          </Button>
        }
      />

      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center">
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Buscar título, nota, tag..."
          className="sm:max-w-md"
        />
        <Segmented
          label="Tipo"
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: "Todos" },
            { value: "post", label: "Posts" },
            { value: "video", label: "Vídeos" },
          ]}
        />
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Film className="h-5 w-5" />}
          title="Nada no banco diverso ainda"
          description="Suba um post ou vídeo solto para guardar referência da equipe."
          action={
            <Button variant="secondary" onClick={() => setOpen(true)}>
              <Plus className="h-4 w-4" />
              Adicionar
            </Button>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-line bg-panel">
          <ul className="divide-y divide-line">
            {filtered.map((item) => (
              <DiverseRow
                key={item.id}
                item={item}
                onSchedule={(account) => setScheduling({ item, account })}
                onRemove={() => {
                  removeDiverseIdea(item.id);
                  toast("Removido");
                }}
              />
            ))}
          </ul>
        </div>
      )}

      <PostFormModal
        open={Boolean(scheduling)}
        onClose={() => setScheduling(null)}
        initial={
          scheduling
            ? {
                title: scheduling.item.title,
                caption: scheduling.item.note,
                account: scheduling.account,
                status: "draft",
                format: scheduling.item.kind === "video" ? "reels" : "feed",
                scheduledAt: tomorrowAtTen(),
                media: scheduling.item.media || [],
              }
            : null
        }
      />

      <Modal
        open={open}
        onClose={() => {
          setOpen(false);
          resetForm();
        }}
        title="Novo post ou vídeo diverso"
        description="Anexe a mídia e descreva em poucas linhas"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => {
                setOpen(false);
                resetForm();
              }}
            >
              Cancelar
            </Button>
            <Button onClick={save}>Salvar</Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <p className="text-[13px] font-medium text-foreground">Tipo</p>
            <Segmented
              label="Tipo"
              value={kind}
              onChange={setKind}
              options={[
                { value: "post", label: "Post" },
                { value: "video", label: "Vídeo" },
              ]}
            />
          </div>
          <Field label="Título">
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex.: Take do escritório" />
          </Field>
          <Field label="Nota / brief">
            <Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
          <Field label="Tags (vírgula)">
            <Input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="reels, bastidores" />
          </Field>
          <div className="space-y-1.5">
            <p className="text-[13px] font-medium text-foreground">Arquivo (foto ou vídeo)</p>
            <MediaUploader value={media} onChange={setMedia} allowDownload />
          </div>
        </div>
      </Modal>
    </div>
  );
}

function DiverseRow({
  item,
  onSchedule,
  onRemove,
}: {
  item: DiverseIdea;
  onSchedule: (account: AccountKey) => void;
  onRemove: () => void;
}) {
  const KindIcon = item.kind === "video" ? Film : ImageIcon;
  const fileCount = item.media?.length ?? 0;

  return (
    <li className="flex flex-col gap-3 px-4 py-4 transition-colors hover:bg-background/60 sm:flex-row sm:items-center sm:gap-4 sm:px-5">
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <span
          className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
          style={{
            backgroundColor: item.kind === "video" ? "#7C3AED22" : "#0F766E22",
            color: item.kind === "video" ? "#A78BFA" : "#2DD4BF",
          }}
        >
          <KindIcon className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="mb-1 flex flex-wrap items-center gap-2">
            <Badge color={item.kind === "video" ? "#7C3AED" : "#0F766E"}>
              {DIVERSE_KIND_LABEL[item.kind]}
            </Badge>
            <span className="text-[11px] text-soft" suppressHydrationWarning>
              {format(new Date(item.createdAt), "dd/MM")}
            </span>
            {fileCount > 0 ? (
              <span className="text-[11px] text-soft">{fileCount} arquivo(s)</span>
            ) : null}
          </div>
          <h3 className="truncate text-[15px] font-semibold text-foreground">{item.title}</h3>
          {item.note ? (
            <p className="mt-0.5 line-clamp-2 text-sm text-muted sm:line-clamp-1">{item.note}</p>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
        {ACCOUNTS.map((account) => (
          <Button
            key={account.key}
            variant="secondary"
            size="sm"
            onClick={() => onSchedule(account.key)}
          >
            <CalendarPlus
              className="h-3.5 w-3.5"
              style={{ color: getAccount(account.key).color }}
            />
            {account.name}
          </Button>
        ))}
        <button
          type="button"
          onClick={onRemove}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted transition hover:bg-[#fff1f2] hover:text-[#b4111f] dark:hover:bg-[#3f1518]"
          aria-label="Excluir"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
    </li>
  );
}
