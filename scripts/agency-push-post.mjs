#!/usr/bin/env node

import { readFile } from "node:fs/promises";
import { basename, extname } from "node:path";

const USAGE = `Uso:
  node scripts/agency-push-post.mjs \\
    --base https://SEU_PAINEL \\
    --token TOKEN \\
    --file ./video.mp4 \\
    --caption-file ./legenda.txt \\
    --format reels \\
    --at 2026-12-01T18:00:00-03:00 \\
    --idempotency aprovados/2026-12-01_video`;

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
    if (!["base", "token", "file", "caption-file", "format", "at", "idempotency"].includes(name)) {
      throw new Error(`Opção desconhecida: --${name}`);
    }
    const value = argv[index + 1];
    if (!value || value.startsWith("--")) {
      throw new Error(`Valor ausente para --${name}`);
    }
    values[name] = value;
    index += 1;
  }

  for (const name of ["base", "token", "file", "caption-file", "format", "at"]) {
    if (!values[name]) throw new Error(`Opção obrigatória ausente: --${name}`);
  }
  if (!["feed", "reels"].includes(values.format)) {
    throw new Error("--format deve ser feed ou reels");
  }
  if (Number.isNaN(Date.parse(values.at))) {
    throw new Error("--at deve ser uma data ISO 8601 válida");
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

  const [media, caption] = await Promise.all([
    readFile(options.file),
    readFile(options["caption-file"], "utf8"),
  ]);
  const form = new FormData();
  form.set(
    "file",
    new Blob([media], { type: mediaType(options.file) }),
    basename(options.file),
  );
  form.set("caption", caption);
  form.set("format", options.format);
  form.set("scheduledAt", options.at);

  const headers = { authorization: `Bearer ${options.token}` };
  if (options.idempotency) {
    headers["idempotency-key"] = options.idempotency;
  }

  const endpoint = new URL("/api/agency/posts", options.base);
  const response = await fetch(endpoint, {
    method: "POST",
    headers,
    body: form,
  });
  if (!response.ok) {
    throw new Error(`API ${response.status}: ${await responseMessage(response)}`);
  }

  const body = await response.json();
  if (!body || typeof body.postId !== "string" || !body.postId) {
    throw new Error("Resposta da API não contém postId");
  }
  console.log(body.postId);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
