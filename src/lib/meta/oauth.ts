/**
 * Meta Instagram OAuth helpers. Server-only: reads META_APP_SECRET.
 * Never import this from client components.
 *
 * New Meta apps only support Instagram API with Unified Login (Facebook Login
 * for Business + config_id). Instagram Login (instagram.com/oauth) returns
 * "Invalid platform app" for those apps.
 */

export const META_SCOPES = [
  "instagram_basic",
  "instagram_content_publish",
] as const;

function requireEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} não configurado`);
  return value;
}

export function metaGraphVersion(): string {
  return process.env.META_GRAPH_API_VERSION?.trim() || "v23.0";
}

/** Unified Login / Facebook Graph host (required for new Meta apps). */
export function facebookGraphBase(): string {
  return `https://graph.facebook.com/${metaGraphVersion()}`;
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
  try {
    const params = new URL(url).searchParams;
    for (const name of SECRET_PARAMS) {
      const value = params.get(name);
      if (value) result = result.split(value).join("[redacted]");
    }
  } catch {
    /* ignore invalid URL */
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
    throw new Error(`Meta Graph (${what}): falha de rede`);
  }
  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    /* non-JSON */
  }
  if (!response.ok) {
    const message =
      (body as GraphError | null)?.error?.message ??
      `HTTP ${response.status}`;
    throw new Error(`Meta Graph (${what}): ${redact(message, url)}`);
  }
  return body as T;
}

/**
 * Facebook Login for Business dialog using the Unified Login configuration.
 * `config_id` replaces `scope` — new apps reject explicit scope lists.
 */
export function buildMetaOAuthUrl(state: string): string {
  const url = new URL(
    `https://www.facebook.com/${metaGraphVersion()}/dialog/oauth`,
  );
  url.searchParams.set("client_id", requireEnv("META_APP_ID"));
  url.searchParams.set("redirect_uri", requireEnv("META_REDIRECT_URI"));
  url.searchParams.set("state", state);
  url.searchParams.set("config_id", requireEnv("META_CONFIG_ID"));
  url.searchParams.set("response_type", "code");
  // Required for System User Access Token (SUAT) configurations.
  url.searchParams.set("override_default_response_type", "true");
  return url.toString();
}

type TokenResponse = {
  access_token?: string;
  expires_in?: number;
  token_type?: string;
};

export async function exchangeCodeForLongLivedToken(
  code: string,
): Promise<{ accessToken: string; expiresIn?: number; userId?: string }> {
  const shortUrl = new URL(`${facebookGraphBase()}/oauth/access_token`);
  shortUrl.searchParams.set("client_id", requireEnv("META_APP_ID"));
  shortUrl.searchParams.set("client_secret", requireEnv("META_APP_SECRET"));
  shortUrl.searchParams.set("redirect_uri", requireEnv("META_REDIRECT_URI"));
  shortUrl.searchParams.set("code", code);

  const short = await graphJson<TokenResponse>(
    shortUrl.toString(),
    "troca de código",
  );
  if (!short.access_token) {
    throw new Error("Meta Graph (troca de código): resposta sem access_token");
  }

  // SUAT configs often issue non-expiring tokens (no expires_in / expires_at 0).
  // When Meta returns a short-lived user token, upgrade it.
  if (typeof short.expires_in === "number" && short.expires_in > 0) {
    const longUrl = new URL(`${facebookGraphBase()}/oauth/access_token`);
    longUrl.searchParams.set("grant_type", "fb_exchange_token");
    longUrl.searchParams.set("client_id", requireEnv("META_APP_ID"));
    longUrl.searchParams.set("client_secret", requireEnv("META_APP_SECRET"));
    longUrl.searchParams.set("fb_exchange_token", short.access_token);

    const long = await graphJson<TokenResponse>(
      longUrl.toString(),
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

  return { accessToken: short.access_token };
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

type AssignedIg = { id?: string; username?: string };

/**
 * Unified Login tokens are system-user tokens: discover Instagram accounts via
 * /me/assigned_instagram_accounts (not /me or /me/accounts).
 */
export async function resolveInstagramAccount(
  accessToken: string,
  _hintUserId?: string,
): Promise<{
  igUserId: string;
  username?: string;
  pageId?: string;
}> {
  const url = new URL(`${facebookGraphBase()}/me/assigned_instagram_accounts`);
  url.searchParams.set("fields", "id,username");
  url.searchParams.set("access_token", accessToken);

  const body = await graphJson<{ data?: AssignedIg[] }>(
    url.toString(),
    "contas Instagram atribuídas",
  );
  const accounts = Array.isArray(body.data) ? body.data : [];

  const candidates: { igUserId: string; username?: string }[] = [];
  for (const account of accounts) {
    const igUserId = String(account.id ?? "").trim();
    if (!igUserId) continue;
    candidates.push({
      igUserId,
      ...(account.username
        ? { username: normalizeUsername(account.username) }
        : {}),
    });
  }

  // Same-portfolio setups often return an empty list even though the token
  // can publish. Fall back to a pinned Instagram user id when configured.
  const pinnedId = process.env.META_IG_USER_ID?.trim();
  if (candidates.length === 0 && pinnedId) {
    const profileUrl = new URL(
      `${facebookGraphBase()}/${encodeURIComponent(pinnedId)}`,
    );
    profileUrl.searchParams.set("fields", "id,username");
    profileUrl.searchParams.set("access_token", accessToken);
    const profile = await graphJson<{ id?: string; username?: string }>(
      profileUrl.toString(),
      "perfil do Instagram",
    );
    const igUserId = String(profile.id ?? pinnedId).trim();
    const username = profile.username
      ? normalizeUsername(profile.username)
      : undefined;
    if (!isAllowedInstagramAccount({ igUserId, username })) {
      throw new MetaWrongAccountError();
    }
    return {
      igUserId,
      ...(username ? { username } : {}),
    };
  }

  if (candidates.length === 0) {
    throw new Error(
      "Nenhuma conta Instagram atribuída ao portfólio. Confirme o ativo no login unificado ou defina META_IG_USER_ID.",
    );
  }

  for (const account of candidates) {
    if (isAllowedInstagramAccount(account)) {
      return {
        igUserId: account.igUserId,
        ...(account.username ? { username: account.username } : {}),
      };
    }
  }
  throw new MetaWrongAccountError();
}
