#!/usr/bin/env node

import { readFile, stat } from "node:fs/promises";
import { basename, extname } from "node:path";

const USAGE = `Uso:
  node scripts/agency-push-post.mjs \\
    --base https://SEU_PAINEL \\
    --token TOKEN \\
    --file ./video.mp4 \\
    --caption-file ./legenda.txt \\
    --format reels \\
    --at 2026-12-01T18:00:00-03:00 \\
    --idempotency aprovados/2026-12-01_video

  Mídia grande (> 4 MB; limite de corpo da Vercel): envie antes ao Vercel Blob
  e passe a URL pública HTTPS em vez de --file:
    --media-url https://xxxx.public.blob.vercel-storage.com/video.mp4

  --at exige fuso horário explícito (Z ou ±hh:mm).`;

// Vercel Functions reject request bodies above ~4.5 MB.
const VERCEL_BODY_LIMIT_BYTES = 4 * 1024 * 1024;

const ISO_WITH_OFFSET =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/i;

const MIME_BY_EXTENSION = new Map([
  [".avif", "image/avif"],
  [".gif", "image/gif"],
  [".heic", "image/heic"],
  [".heif", "image/heif"],
  [".jpeg", "image/jpeg"],
  [".jpg", "image/jpeg"],
  [".png", "image/png"],
  [".webp", "image/webp"],
  [".m4v", "video/x-m4v"],
  [".mov", "video/quicktime"],
  [".mp4", "video/mp4"],
  [".webm", "video/webm"],
]);

function parseArgs(argv) {
  const values = {};
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === "--help" || argument === "-h") return { help: true };
    if (!argument.startsWith("--")) {
      throw new Error(`Argumento inesperado: ${argument}`);
    }
    const name = argument.slice(2);
    if (
      ![
        "base",
        "token",
        "file",
        "media-url",
        "caption-file",
        "format",
        "at",
        "idempotency",
      ].includes(name)
    ) {
      throw new Error(`Opção desconhecida: --${name}`);
    }
    const value = argv[index + 1];
    if (!value || value.startsWith("--")) {
      throw new Error(`Valor ausente para --${name}`);
    }
    values[name] = value;
    index += 1;
  }

  for (const name of ["base", "token", "caption-file", "format", "at"]) {
    if (!values[name]) throw new Error(`Opção obrigatória ausente: --${name}`);
  }
  if (values.file && values["media-url"]) {
    throw new Error("Use --file ou --media-url, não ambos");
  }
  if (!values.file && !values["media-url"]) {
    throw new Error("Opção obrigatória ausente: --file ou --media-url");
  }
  if (!["feed", "reels"].includes(values.format)) {
    throw new Error("--format deve ser feed ou reels");
  }
  if (Number.isNaN(Date.parse(values.at))) {
    throw new Error("--at deve ser uma data ISO 8601 válida");
  }
  if (!ISO_WITH_OFFSET.test(values.at)) {
    throw new Error(
      "--at deve incluir o fuso horário (Z ou ±hh:mm), ex.: 2026-12-01T18:00:00-03:00",
    );
  }

  if (values["media-url"]) {
    let mediaUrl;
    try {
      mediaUrl = new URL(values["media-url"]);
    } catch {
      throw new Error("--media-url deve ser uma URL válida");
    }
    if (mediaUrl.protocol !== "https:") {
      throw new Error("--media-url deve usar https");
    }
  }

  let base;
  try {
    base = new URL(values.base);
  } catch {
    throw new Error("--base deve ser uma URL válida");
  }
  if (!["http:", "https:"].includes(base.protocol)) {
    throw new Error("--base deve usar http ou https");
  }

  return { ...values, base };
}

function mediaType(filePath) {
  const extension = extname(filePath).toLowerCase();
  const type = MIME_BY_EXTENSION.get(extension);
  if (!type) {
    throw new Error(
      `Extensão de mídia não suportada: ${extension || "(sem extensão)"}`,
    );
  }
  return type;
}

async function responseMessage(response) {
  const text = await response.text();
  if (!text) return `HTTP ${response.status}`;
  try {
    const body = JSON.parse(text);
    return typeof body.error === "string" ? body.error : text;
  } catch {
    return text;
  }
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    console.log(USAGE);
    return;
  }

  const caption = await readFile(options["caption-file"], "utf8");
  const headers = { authorization: `Bearer ${options.token}` };
  if (options.idempotency) {
    headers["idempotency-key"] = options.idempotency;
  }

  let body;
  if (options["media-url"]) {
    headers["content-type"] = "application/json";
    body = JSON.stringify({
      caption,
      format: options.format,
      scheduledAt: options.at,
      mediaUrl: options["media-url"],
    });
  } else {
    const { size } = await stat(options.file);
    if (size > VERCEL_BODY_LIMIT_BYTES && options.base.hostname !== "localhost") {
      console.error(
        `Aviso: ${options.file} tem ${(size / 1024 / 1024).toFixed(1)} MB; a Vercel rejeita corpos acima de ~4,5 MB (HTTP 413). Envie ao Vercel Blob e use --media-url.`,
      );
    }
    const media = await readFile(options.file);
    const form = new FormData();
    form.set(
      "file",
      new Blob([media], { type: mediaType(options.file) }),
      basename(options.file),
    );
    form.set("caption", caption);
    form.set("format", options.format);
    form.set("scheduledAt", options.at);
    body = form;
  }

  const endpoint = new URL("/api/agency/posts", options.base);
  const response = await fetch(endpoint, {
    method: "POST",
    headers,
    body,
  });
  if (!response.ok) {
    throw new Error(`API ${response.status}: ${await responseMessage(response)}`);
  }

  const result = await response.json();
  if (!result || typeof result.postId !== "string" || !result.postId) {
    throw new Error("Resposta da API não contém postId");
  }
  console.log(result.postId);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
