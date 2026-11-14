/**
 * Meta Instagram Login (Business) OAuth helpers. Server-only: reads META_APP_SECRET.
 * Never import this from client components.
 *
 * Uses Instagram API with Instagram Login scopes + graph.instagram.com —
 * not Facebook Login Page scopes (invalid on Instagram-only apps).
 */

export const META_SCOPES = [
  "instagram_business_basic",
  "instagram_business_content_publish",
] as const;

function requireEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} não configurado`);
  return value;
}

export function metaGraphVersion(): string {
  return process.env.META_GRAPH_API_VERSION?.trim() || "v23.0";
}

export function instagramGraphBase(): string {
  return `https://graph.instagram.com/${metaGraphVersion()}`;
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

async function jsonFromResponse<T>(
  response: Response,
  what: string,
  redactUrl: string,
): Promise<T> {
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
    throw new Error(`Meta Graph (${what}): ${redact(message, redactUrl)}`);
  }
  return body as T;
}

export function buildMetaOAuthUrl(state: string): string {
  const url = new URL("https://www.instagram.com/oauth/authorize");
  url.searchParams.set("client_id", requireEnv("META_APP_ID"));
  url.searchParams.set("redirect_uri", requireEnv("META_REDIRECT_URI"));
  url.searchParams.set("state", state);
  url.searchParams.set("scope", META_SCOPES.join(","));
  url.searchParams.set("response_type", "code");
  return url.toString();
}

type TokenResponse = {
  access_token?: string;
  expires_in?: number;
  user_id?: number | string;
  permissions?: string[];
};

export async function exchangeCodeForLongLivedToken(
  code: string,
): Promise<{ accessToken: string; expiresIn?: number; userId?: string }> {
  const redirectUri = requireEnv("META_REDIRECT_URI");
  const body = new URLSearchParams({
    client_id: requireEnv("META_APP_ID"),
    client_secret: requireEnv("META_APP_SECRET"),
    grant_type: "authorization_code",
    redirect_uri: redirectUri,
    code,
  });
  const shortUrl = "https://api.instagram.com/oauth/access_token";
  let shortRes: Response;
  try {
    shortRes = await fetch(shortUrl, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
      cache: "no-store",
    });
  } catch {
    throw new Error("Meta Graph (troca de código): falha de rede");
  }
  const short = await jsonFromResponse<TokenResponse>(
    shortRes,
    "troca de código",
    `${shortUrl}?code=${code}&client_secret=${requireEnv("META_APP_SECRET")}`,
  );
  if (!short.access_token) {
    throw new Error("Meta Graph (troca de código): resposta sem access_token");
  }

  const longUrl = new URL("https://graph.instagram.com/access_token");
  longUrl.searchParams.set("grant_type", "ig_exchange_token");
  longUrl.searchParams.set("client_secret", requireEnv("META_APP_SECRET"));
  longUrl.searchParams.set("access_token", short.access_token);

  let longRes: Response;
  try {
    longRes = await fetch(longUrl.toString(), { cache: "no-store" });
  } catch {
    throw new Error("Meta Graph (token de longa duração): falha de rede");
  }
  const long = await jsonFromResponse<TokenResponse>(
    longRes,
    "token de longa duração",
    longUrl.toString(),
  );
  if (!long.access_token) {
    throw new Error(
      "Meta Graph (token de longa duração): resposta sem access_token",
    );
  }

  const userId =
    short.user_id != null
      ? String(short.user_id)
      : long.user_id != null
        ? String(long.user_id)
        : undefined;

  return {
    accessToken: long.access_token,
    ...(typeof long.expires_in === "number"
      ? { expiresIn: long.expires_in }
      : {}),
    ...(userId ? { userId } : {}),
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

export async function resolveInstagramAccount(
  accessToken: string,
  hintUserId?: string,
): Promise<{
  igUserId: string;
  username?: string;
  pageId?: string;
}> {
  const url = new URL(`${instagramGraphBase()}/me`);
  url.searchParams.set("fields", "user_id,username");
  url.searchParams.set("access_token", accessToken);

  let res: Response;
  try {
    res = await fetch(url.toString(), { cache: "no-store" });
  } catch {
    throw new Error("Meta Graph (perfil do Instagram): falha de rede");
  }
  const profile = await jsonFromResponse<{
    user_id?: string | number;
    id?: string | number;
    username?: string;
  }>(res, "perfil do Instagram", url.toString());

  const igUserId = String(
    profile.user_id ?? profile.id ?? hintUserId ?? "",
  ).trim();
  if (!igUserId) {
    throw new Error(
      "Meta Graph (perfil do Instagram): resposta sem user_id",
    );
  }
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
