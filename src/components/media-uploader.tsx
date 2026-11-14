"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Download,
  FileText,
  Film,
  ImageIcon,
  Trash2,
  Upload,
} from "lucide-react";
import type { MediaAsset, MediaKind } from "@/lib/types";
import {
  MAX_MEDIA_BYTES,
  MAX_MEDIA_FILES,
  MEDIA_ACCEPT,
  deleteMediaBlob,
  fileToKind,
  getMediaBlob,
  putMediaBlob,
} from "@/lib/media-db";
import { deleteMediaFromCloud, uploadMediaToCloud } from "@/lib/media-cloud";
import { getFirebaseAuth, isFirebaseConfigured } from "@/lib/firebase/client";
import { downloadSingleMedia } from "@/lib/download";
import { cn, uid } from "@/lib/utils";
import { Button } from "@/components/ui";
import { toast } from "@/components/toast";

type Props = {
  value: MediaAsset[];
  onChange: (next: MediaAsset[]) => void;
  /** Permite baixar arquivos individuais (ex.: post aprovado). */
  allowDownload?: boolean;
};

type Preview = { id: string; url: string; kind: MediaKind };

function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

function kindLabel(kind: MediaKind) {
  if (kind === "video") return "Vídeo";
  if (kind === "document") return "Documento";
  return "Foto";
}

export function MediaUploader({ value, onChange, allowDownload }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [previews, setPreviews] = useState<Preview[]>([]);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const cloudReady = isFirebaseConfigured();

  const previewMap = useMemo(() => new Map(previews.map((p) => [p.id, p])), [previews]);

  useEffect(() => {
    let cancelled = false;
    const urls: string[] = [];

    (async () => {
      const next: Preview[] = [];
      for (const asset of value) {
        if (asset.url && !asset.url.startsWith("blob:")) {
          next.push({ id: asset.id, url: asset.url, kind: asset.kind });
          continue;
        }
        if (asset.url?.startsWith("blob:")) {
          next.push({ id: asset.id, url: asset.url, kind: asset.kind });
          continue;
        }
        const stored = await getMediaBlob(asset.id);
        if (!stored || cancelled) continue;
        const url = URL.createObjectURL(stored.blob);
        urls.push(url);
        next.push({ id: asset.id, url, kind: asset.kind });
      }
      if (!cancelled) setPreviews(next);
    })();

    return () => {
      cancelled = true;
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [value]);

  async function ingestFiles(fileList: FileList | File[]) {
    const files = Array.from(fileList);
    if (!files.length) return;

    const room = MAX_MEDIA_FILES - value.length;
    if (room <= 0) {
      toast(`Limite de ${MAX_MEDIA_FILES} arquivos por post`);
      return;
    }

    setBusy(true);
    try {
      const added: MediaAsset[] = [];
      const canCloud = cloudReady && Boolean(getFirebaseAuth()?.currentUser);

      for (const file of files.slice(0, room)) {
        const kind = fileToKind(file.type);
        if (!kind) {
          toast(`Tipo não suportado: ${file.name}`);
          continue;
        }
        if (file.size > MAX_MEDIA_BYTES) {
          toast(`${file.name} passa de 80 MB`);
          continue;
        }

        if (canCloud) {
          try {
            const asset = await uploadMediaToCloud(file);
            added.push(asset);
            continue;
          } catch (err) {
            const msg = err instanceof Error ? err.message : "";
            if (msg.includes("Blob não configurado")) {
              toast("Blob ainda sem token — salvando local neste PC");
            } else {
              toast(`Falha na nuvem (${file.name}) — salvando local`);
            }
          }
        }

        const id = uid("media");
        await putMediaBlob({ id, blob: file, name: file.name, mime: file.type });
        added.push({
          id,
          name: file.name,
          mime: file.type,
          kind,
          size: file.size,
          createdAt: new Date().toISOString(),
        });
      }
      if (added.length) {
        onChange([...value, ...added]);
        toast(added.length === 1 ? "Arquivo anexado" : `${added.length} arquivos anexados`);
      }
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  async function removeAsset(id: string) {
    const asset = value.find((m) => m.id === id);
    await deleteMediaBlob(id);
    if (asset?.url || asset?.storagePath) {
      void deleteMediaFromCloud(asset.url || asset.storagePath);
    }
    onChange(value.filter((m) => m.id !== id));
  }

  function moveAsset(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= value.length) return;
    const next = value.slice();
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item!);
    onChange(next);
  }

  return (
    <div className="space-y-3">
      <div
        onDragEnter={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          if (e.currentTarget.contains(e.relatedTarget as Node)) return;
          setDragging(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          void ingestFiles(e.dataTransfer.files);
        }}
        className={cn(
          "rounded-2xl border border-dashed px-4 py-5 text-center transition-colors",
          dragging
            ? "border-brand bg-brand/[0.08]"
            : "border-line bg-background",
        )}
      >
        <input
          ref={inputRef}
          type="file"
          accept={MEDIA_ACCEPT}
          multiple
          className="sr-only"
          onChange={(e) => {
            if (e.target.files) void ingestFiles(e.target.files);
          }}
        />
        <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-panel text-brand ring-1 ring-line">
          <Upload className="h-4 w-4" />
        </div>
        <p className="mt-3 text-sm font-medium text-foreground">
          Arraste fotos, vídeos ou documentos
        </p>
        <p className="mt-1 text-xs text-muted">
          Até {MAX_MEDIA_FILES} arquivos · máx. 80 MB · nuvem (Vercel Blob) ou local
        </p>
        <Button
          variant="secondary"
          size="sm"
          className="mt-3"
          disabled={busy || value.length >= MAX_MEDIA_FILES}
          onClick={() => inputRef.current?.click()}
        >
          {busy ? "Enviando…" : "Escolher arquivos"}
        </Button>
      </div>

      {value.length > 0 ? (
        <div className="space-y-2">
          {value.length > 1 ? (
            <p className="text-xs text-muted">
              Ordem do carrossel: <strong className="text-foreground">1 = primeiro</strong>,
              último = última foto. Use as setas para reordenar.
            </p>
          ) : null}
          <ul className="grid gap-2 sm:grid-cols-2">
            {value.map((asset, index) => {
              const preview = previewMap.get(asset.id);
              return (
                <li
                  key={asset.id}
                  className="flex items-center gap-3 rounded-xl border border-line bg-panel p-2"
                >
                  <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-background">
                    <span className="absolute left-1 top-1 z-10 flex h-5 min-w-5 items-center justify-center rounded-md bg-foreground/90 px-1 text-[10px] font-bold text-background">
                      {index + 1}
                    </span>
                    {preview?.kind === "image" ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={preview.url} alt="" className="h-full w-full object-cover" />
                    ) : preview?.kind === "video" ? (
                      <video src={preview.url} className="h-full w-full object-cover" muted />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-soft">
                        {asset.kind === "video" ? (
                          <Film className="h-5 w-5" />
                        ) : asset.kind === "document" ? (
                          <FileText className="h-5 w-5" />
                        ) : (
                          <ImageIcon className="h-5 w-5" />
                        )}
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-foreground">{asset.name}</p>
                    <p className="text-xs text-muted">
                      {kindLabel(asset.kind)} · {formatBytes(asset.size)}
                      {asset.url?.includes("blob.vercel-storage.com") ? " · nuvem" : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-0.5">
                    {value.length > 1 ? (
                      <>
                        <button
                          type="button"
                          className="rounded-lg p-1.5 text-soft hover:bg-background hover:text-foreground disabled:opacity-30"
                          title="Subir (antes no carrossel)"
                          disabled={index === 0}
                          onClick={() => moveAsset(index, -1)}
                        >
                          <ChevronUp className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          className="rounded-lg p-1.5 text-soft hover:bg-background hover:text-foreground disabled:opacity-30"
                          title="Descer (depois no carrossel)"
                          disabled={index === value.length - 1}
                          onClick={() => moveAsset(index, 1)}
                        >
                          <ChevronDown className="h-4 w-4" />
                        </button>
                      </>
                    ) : null}
                    {allowDownload ? (
                      <button
                        type="button"
                        className="rounded-lg p-1.5 text-soft hover:bg-background hover:text-foreground"
                        title="Baixar"
                        onClick={() =>
                          downloadSingleMedia(asset, asset.name).catch(() =>
                            toast("Não foi possível baixar"),
                          )
                        }
                      >
                        <Download className="h-4 w-4" />
                      </button>
                    ) : null}
                    <button
                      type="button"
                      className="rounded-lg p-1.5 text-soft hover:bg-background hover:text-[#b4111f]"
                      title="Remover"
                      onClick={() => void removeAsset(asset.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
