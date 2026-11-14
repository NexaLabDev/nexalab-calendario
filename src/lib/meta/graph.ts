/**
 * Server-only Instagram Content Publishing client (Meta Graph API).
 * The access token is sent in the POST body or an Authorization header,
 * never in a URL, so it cannot leak into logs or error messages.
 */

const DEFAULT_VERSION = "v23.0";
const MAX_MESSAGE = 200;

function graphBase() {
  // Instagram Login tokens use graph.instagram.com (not graph.facebook.com).
  return `https://graph.instagram.com/${
    process.env.META_GRAPH_API_VERSION || DEFAULT_VERSION
  }`;
}

function redact(message: string, token: string) {
  const clean = token ? message.split(token).join("[token]") : message;
  return clean.replace(/\s+/g, " ").trim().slice(0, MAX_MESSAGE);
}

async function parseGraphResponse(
  res: Response,
  token: string,
): Promise<Record<string, unknown>> {
  let data: Record<string, unknown> = {};
  try {
    data = (await res.json()) as Record<string, unknown>;
  } catch {
    // non-JSON body; handled below via status
  }
  const error = data.error as { message?: unknown } | undefined;
  if (!res.ok || error) {
    const detail =
      typeof error?.message === "string" ? error.message : `HTTP ${res.status}`;
    throw new Error(`Meta Graph: ${redact(detail, token)}`);
  }
  return data;
}

async function graphPost(
  path: string,
  token: string,
  params: Record<string, string>,
): Promise<string> {
  const body = new URLSearchParams({ ...params, access_token: token });
  const res = await fetch(`${graphBase()}/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });
  const data = await parseGraphResponse(res, token);
  if (typeof data.id !== "string" || !data.id) {
    throw new Error("Meta Graph: resposta sem id");
  }
  return data.id;
}

export async function createImageContainer(
  igUserId: string,
  token: string,
  imageUrl: string,
  caption: string,
): Promise<string> {
  return graphPost(`${encodeURIComponent(igUserId)}/media`, token, {
    image_url: imageUrl,
    caption,
  });
}

export async function createReelsContainer(
  igUserId: string,
  token: string,
  videoUrl: string,
  caption: string,
): Promise<string> {
  return graphPost(`${encodeURIComponent(igUserId)}/media`, token, {
    media_type: "REELS",
    video_url: videoUrl,
    caption,
  });
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function waitUntilContainerFinished(
  creationId: string,
  token: string,
  opts: { timeoutMs?: number; intervalMs?: number } = {},
): Promise<void> {
  const timeoutMs = opts.timeoutMs ?? 120_000;
  const intervalMs = opts.intervalMs ?? 3_000;
  const deadline = Date.now() + timeoutMs;

  for (;;) {
    const res = await fetch(
      `${graphBase()}/${encodeURIComponent(creationId)}?fields=status_code`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    const data = await parseGraphResponse(res, token);
    const status = data.status_code;
    if (status === "FINISHED") return;
    if (status === "ERROR" || status === "EXPIRED") {
      throw new Error(`Meta Graph: processamento do vídeo falhou (${status})`);
    }
    if (Date.now() + intervalMs > deadline) {
      throw new Error("Meta Graph: tempo esgotado processando o vídeo");
    }
    await sleep(intervalMs);
  }
}

export async function publishContainer(
  igUserId: string,
  token: string,
  creationId: string,
): Promise<string> {
  return graphPost(`${encodeURIComponent(igUserId)}/media_publish`, token, {
    creation_id: creationId,
  });
}
