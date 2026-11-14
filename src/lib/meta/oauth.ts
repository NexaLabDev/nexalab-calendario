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

const SECRET_PARAMS = [
  "client_secret",
  "access_token",
  "fb_exchange_token",
  "code",
] as const;

/** Removes every secret carried by the request URL from a message. */
function redact(message: string, url: string): string {
  let result = message;
  const params = new URL(url).searchParams;
  for (const name of SECRET_PARAMS) {
    const value = params.get(name);
    if (value) result = result.split(value).join("[redacted]");
  }
  const appSecret = process.env.META_APP_SECRET?.trim();
  if (appSecret) result = result.split(appSecret).join("[redacted]");
  return result;
}

async function graphJson<T>(url: string, what: string): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, { cache: "no-store" });
  } catch {
    // Network errors may embed the request URL (which carries secrets).
    throw new Error(`Meta Graph (${what}): falha de rede`);
  }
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
    // The URL (which carries secrets) is never included; echoed secrets are redacted.
    throw new Error(`Meta Graph (${what}): ${redact(message, url)}`);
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

export const EXPECTED_IG_USERNAME = "nexalab.co";

/** Thrown when the authorized Instagram is not the nexalab.co account. */
export class MetaWrongAccountError extends Error {
  constructor() {
    super("A conta Instagram conectada não é a conta nexalab.co");
    this.name = "MetaWrongAccountError";
  }
}

function normalizeUsername(value: string | undefined): string {
  return (value ?? "").trim().replace(/^@/, "").toLowerCase();
}

/**
 * Account policy: when META_IG_USER_ID is set, the id must match it exactly;
 * otherwise the username must be `nexalab.co` (case-insensitive, optional @).
 */
export function isAllowedInstagramAccount(account: {
  igUserId: string;
  username?: string;
}): boolean {
  const pinnedId = process.env.META_IG_USER_ID?.trim();
  if (pinnedId) return account.igUserId === pinnedId;
  return normalizeUsername(account.username) === EXPECTED_IG_USERNAME;
}

type PageWithInstagram = {
  id: string;
  instagram_business_account?: { id: string; username?: string };
};

export async function resolveInstagramAccount(accessToken: string): Promise<{
  pageId: string;
  igUserId: string;
  username?: string;
}> {
  const accounts = await graphJson<{ data?: PageWithInstagram[] }>(
    graphUrl("me/accounts", {
      fields: "id,instagram_business_account{id,username}",
      access_token: accessToken,
    }),
    "páginas",
  );
  const candidates = (accounts.data ?? []).filter(
    (item) => item.instagram_business_account?.id,
  );
  if (candidates.length === 0) {
    throw new Error(
      "Nenhuma Página do Facebook com conta Instagram Business vinculada foi encontrada",
    );
  }

  for (const page of candidates) {
    const igUserId = page.instagram_business_account!.id;
    let username = page.instagram_business_account!.username;
    if (!username && !process.env.META_IG_USER_ID?.trim()) {
      const profile = await graphJson<{ username?: string }>(
        graphUrl(igUserId, { fields: "username", access_token: accessToken }),
        "perfil do Instagram",
      );
      username = profile.username;
    }
    if (isAllowedInstagramAccount({ igUserId, username })) {
      return {
        pageId: page.id,
        igUserId,
        ...(username ? { username: normalizeUsername(username) } : {}),
      };
    }
  }
  throw new MetaWrongAccountError();
}
