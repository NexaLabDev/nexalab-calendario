/**
 * Meta (Facebook Login) OAuth helpers. Server-only: reads META_APP_SECRET.
 * Never import this from client components.
 */

export const META_SCOPES = [
  "instagram_basic",
  "instagram_content_publish",
  "pages_show_list",
  "pages_read_engagement",
] as const;

function requireEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} não configurado`);
  return value;
}

export function metaGraphVersion(): string {
  return process.env.META_GRAPH_API_VERSION?.trim() || "v23.0";
}

function graphUrl(path: string, params: Record<string, string>): string {
  const url = new URL(
    `https://graph.facebook.com/${metaGraphVersion()}/${path}`,
  );
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  return url.toString();
}

export function buildMetaOAuthUrl(state: string): string {
  const url = new URL(
    `https://www.facebook.com/${metaGraphVersion()}/dialog/oauth`,
  );
  url.searchParams.set("client_id", requireEnv("META_APP_ID"));
  url.searchParams.set("redirect_uri", requireEnv("META_REDIRECT_URI"));
  url.searchParams.set("state", state);
  url.searchParams.set("scope", META_SCOPES.join(","));
  url.searchParams.set("response_type", "code");
  return url.toString();
}

type GraphError = { error?: { message?: string; code?: number } };

async function graphJson<T>(url: string, what: string): Promise<T> {
  const response = await fetch(url, { cache: "no-store" });
  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    /* non-JSON body */
  }
  if (!response.ok) {
    const message =
      (body as GraphError | null)?.error?.message ??
      `HTTP ${response.status}`;
    // The URL (which carries secrets) is intentionally never included.
    throw new Error(`Meta Graph (${what}): ${message}`);
  }
  return body as T;
}

type TokenResponse = { access_token?: string; expires_in?: number };

export async function exchangeCodeForLongLivedToken(
  code: string,
): Promise<{ accessToken: string; expiresIn?: number }> {
  const short = await graphJson<TokenResponse>(
    graphUrl("oauth/access_token", {
      client_id: requireEnv("META_APP_ID"),
      client_secret: requireEnv("META_APP_SECRET"),
      redirect_uri: requireEnv("META_REDIRECT_URI"),
      code,
    }),
    "troca de código",
  );
  if (!short.access_token) {
    throw new Error("Meta Graph (troca de código): resposta sem access_token");
  }

  const long = await graphJson<TokenResponse>(
    graphUrl("oauth/access_token", {
      grant_type: "fb_exchange_token",
      client_id: requireEnv("META_APP_ID"),
      client_secret: requireEnv("META_APP_SECRET"),
      fb_exchange_token: short.access_token,
    }),
    "token de longa duração",
  );
  if (!long.access_token) {
    throw new Error(
      "Meta Graph (token de longa duração): resposta sem access_token",
    );
  }
  return {
    accessToken: long.access_token,
    ...(typeof long.expires_in === "number"
      ? { expiresIn: long.expires_in }
      : {}),
  };
}

export async function resolveInstagramAccount(
  accessToken: string,
): Promise<{ pageId: string; igUserId: string }> {
  const accounts = await graphJson<{
    data?: { id: string; instagram_business_account?: { id: string } }[];
  }>(
    graphUrl("me/accounts", {
      fields: "id,instagram_business_account",
      access_token: accessToken,
    }),
    "páginas",
  );
  const page = accounts.data?.find((item) => item.instagram_business_account?.id);
  if (!page) {
    throw new Error(
      "Nenhuma Página do Facebook com conta Instagram Business vinculada foi encontrada",
    );
  }
  return { pageId: page.id, igUserId: page.instagram_business_account!.id };
}
