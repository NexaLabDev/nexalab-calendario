"use client";

import { useMemo, useState } from "react";
import { format } from "date-fns";
import { ExternalLink, Lightbulb, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { IdeaFormModal } from "@/components/idea-form-modal";
import { toast } from "@/components/toast";
import { Badge, Button, EmptyState, IconButton, Input, PageHeader, Segmented } from "@/components/ui";
import {
  ACCOUNTS,
  targetColor,
  targetLabel,
  type Idea,
  type IdeaTarget,
} from "@/lib/types";
import { isSafeUrl } from "@/lib/utils";
import { useMarketingStore } from "@/store/marketing-store";

function hostOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export default function IdeiasPage() {
  const ideas = useMarketingStore((s) => s.ideas);
  const removeIdea = useMarketingStore((s) => s.removeIdea);
  const restoreIdea = useMarketingStore((s) => s.restoreIdea);

  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<"all" | IdeaTarget>("all");
  const [ideaModal, setIdeaModal] = useState<{ open: boolean; editing: Idea | null }>({
    open: false,
    editing: null,
  });

  const filtered = useMemo(() => {
    const query = q.trim().toLowerCase();
    return ideas.filter((idea) => {
      const matchFilter = filter === "all" || idea.target === filter;
      const hay = `${idea.title} ${idea.note} ${idea.link} ${idea.tags.join(" ")}`.toLowerCase();
      return matchFilter && (!query || hay.includes(query));
    });
  }, [ideas, q, filter]);

  function remove(idea: Idea) {
    const removed = removeIdea(idea.id);
    if (removed) {
      toast("Ideia excluída", { label: "Desfazer", onClick: () => restoreIdea(removed) });
    }
  }

  const counts: Record<"all" | IdeaTarget, number> = {
    all: ideas.length,
    franquias: ideas.filter((i) => i.target === "franquias").length,
    mg_cnh: ideas.filter((i) => i.target === "mg_cnh").length,
    both: ideas.filter((i) => i.target === "both").length,
  };

  return (
    <div>
      <PageHeader
        title="Banco de ideias"
        subtitle="Inspirações, links e notas rápidas para virar conteúdo."
        actions={
          <Button onClick={() => setIdeaModal({ open: true, editing: null })}>
            <Plus className="h-4 w-4" />
            Nova ideia
          </Button>
        }
      />

      <div className="mb-6 flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative lg:w-[360px]">
          <Input
            icon={<Search className="h-4 w-4" />}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar por título ou link"
            aria-label="Buscar ideias"
            type="search"
          />
          {q ? (
            <IconButton
              label="Limpar busca"
              onClick={() => setQ("")}
              className="absolute right-1 top-1/2 h-8 w-8 -translate-y-1/2"
            >
              <X className="h-4 w-4" />
            </IconButton>
          ) : null}
        </div>
        <Segmented
          label="Filtrar por perfil"
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: `Todas · ${counts.all}` },
            ...ACCOUNTS.map((a) => ({
              value: a.key as IdeaTarget,
              label: `${a.name} · ${counts[a.key]}`,
              color: a.color,
            })),
            { value: "both", label: `Ambos · ${counts.both}`, color: "#111113" },
          ]}
        />
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Lightbulb className="h-5 w-5" />}
          title={ideas.length === 0 ? "Nenhuma ideia ainda" : "Nenhuma ideia encontrada"}
          description={
            ideas.length === 0
              ? "Capture um link ou uma nota rápida para não perder a inspiração."
              : "Tente outro termo de busca ou mude o filtro."
          }
          action={
            ideas.length === 0 ? (
              <Button variant="secondary" onClick={() => setIdeaModal({ open: true, editing: null })}>
                <Plus className="h-4 w-4" />
                Nova ideia
              </Button>
            ) : (
              <Button
                variant="secondary"
                onClick={() => {
                  setQ("");
                  setFilter("all");
                }}
              >
                Limpar filtros
              </Button>
            )
          }
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-line bg-panel">
          <ul className="divide-y divide-line">
            {filtered.map((idea) => {
              const safeLink = idea.link && isSafeUrl(idea.link) ? idea.link : null;
              return (
                <li
                  key={idea.id}
                  className="flex flex-col gap-3 px-4 py-4 transition-colors hover:bg-background/60 sm:flex-row sm:items-center sm:gap-4 sm:px-5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="mb-1.5 flex flex-wrap items-center gap-2">
                      <Badge color={targetColor(idea.target)}>{targetLabel(idea.target)}</Badge>
                      <span className="text-[11px] text-soft" suppressHydrationWarning>
                        {format(new Date(idea.createdAt), "dd/MM")}
                      </span>
                    </div>
                    <h3 className="truncate text-[15px] font-semibold text-foreground">{idea.title}</h3>
                    {idea.note ? (
                      <p className="mt-0.5 line-clamp-2 text-sm text-muted sm:line-clamp-1">{idea.note}</p>
                    ) : null}
                    {safeLink ? (
                      <a
                        href={safeLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-1.5 inline-flex max-w-full items-center gap-1.5 text-[13px] font-medium text-brand hover:underline"
                      >
                        <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden />
                        <span className="truncate">{hostOf(safeLink)}</span>
                        <span className="sr-only">(abre em nova aba)</span>
                      </a>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 items-center gap-1 self-end sm:self-center">
                    <IconButton
                      label={`Editar “${idea.title}”`}
                      onClick={() => setIdeaModal({ open: true, editing: idea })}
                    >
                      <Pencil className="h-4 w-4" />
                    </IconButton>
                    <IconButton
                      label={`Excluir “${idea.title}”`}
                      onClick={() => remove(idea)}
                      className="hover:bg-[#fff1f2] hover:text-[#b4111f] dark:hover:bg-[#3f1518]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </IconButton>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <IdeaFormModal
        open={ideaModal.open}
        onClose={() => setIdeaModal({ open: false, editing: null })}
        initial={ideaModal.editing}
      />
    </div>
  );
}
