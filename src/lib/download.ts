import JSZip from "jszip";
import type { MediaAsset, Post } from "@/lib/types";
import { ACCOUNTS, FORMAT_LABEL, STATUS_LABEL } from "@/lib/types";
import { getMediaBlob } from "@/lib/media-db";

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function safeName(name: string) {
  return name.replace(/[\\/:*?"<>|]+/g, "_").trim() || "arquivo";
}

async function resolveMediaBlob(asset: MediaAsset | string): Promise<{ blob: Blob; name: string } | null> {
  if (typeof asset === "string") {
    const stored = await getMediaBlob(asset);
    return stored ? { blob: stored.blob, name: stored.name } : null;
  }
  if (asset.url) {
    const res = await fetch(asset.url);
    if (!res.ok) return null;
    return { blob: await res.blob(), name: asset.name };
  }
  const stored = await getMediaBlob(asset.id);
  return stored ? { blob: stored.blob, name: stored.name } : null;
}

export async function downloadSingleMedia(
  mediaIdOrAsset: string | MediaAsset,
  filename: string,
) {
  const resolved = await resolveMediaBlob(mediaIdOrAsset);
  if (!resolved) throw new Error("Arquivo não encontrado");
  triggerDownload(resolved.blob, filename || resolved.name);
}

/** Pacote ZIP: mídias + legenda.txt + info.txt (pronto para publicar). */
export async function downloadPostPackage(post: Post) {
  const zip = new JSZip();
  const account = ACCOUNTS.find((a) => a.key === post.account);
  const folder = safeName(`${post.title || "post"}_${post.id.slice(-6)}`);
  const root = zip.folder(folder)!;

  root.file(
    "legenda.txt",
    post.caption?.trim() ? post.caption.trim() : "(sem legenda)",
  );

  root.file(
    "info.txt",
    [
      `Título: ${post.title}`,
      `Perfil: ${account?.name ?? post.account} (${account?.handle ?? ""})`,
      `Formato: ${FORMAT_LABEL[post.format]}`,
      `Status: ${STATUS_LABEL[post.status]}`,
      `Agendado: ${new Date(post.scheduledAt).toLocaleString("pt-BR")}`,
      `Aprovado em: ${post.approvedAt ? new Date(post.approvedAt).toLocaleString("pt-BR") : "—"}`,
      `Arquivos: ${post.media?.length ?? 0}`,
    ].join("\n"),
  );

  const media = post.media ?? [];
  for (let i = 0; i < media.length; i++) {
    const m = media[i];
    const resolved = await resolveMediaBlob(m);
    if (!resolved) continue;
    const ext = m.name.includes(".") ? "" : guessExt(m.mime);
    const name = `${String(i + 1).padStart(2, "0")}_${safeName(m.name)}${ext}`;
    root.file(name, resolved.blob);
  }

  const blob = await zip.generateAsync({ type: "blob" });
  triggerDownload(blob, `${folder}.zip`);
}

function guessExt(mime: string) {
  if (mime === "image/png") return ".png";
  if (mime === "image/jpeg") return ".jpg";
  if (mime === "image/webp") return ".webp";
  if (mime === "image/gif") return ".gif";
  if (mime === "video/mp4") return ".mp4";
  if (mime === "video/webm") return ".webm";
  if (mime === "video/quicktime") return ".mov";
  if (mime === "application/pdf") return ".pdf";
  if (mime === "text/plain") return ".txt";
  return "";
}
