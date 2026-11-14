import { NextResponse } from "next/server";

type UnfurlResult = {
  url: string;
  title: string;
  description: string;
  image: string;
  siteName: string;
};

function absUrl(base: string, maybe: string | undefined) {
  if (!maybe) return "";
  try {
    return new URL(maybe, base).toString();
  } catch {
    return "";
  }
}

function meta(html: string, key: string) {
  const patterns = [
    new RegExp(
      `<meta[^>]+(?:property|name)=["']${key}["'][^>]+content=["']([^"']+)["']`,
      "i",
    ),
    new RegExp(
      `<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${key}["']`,
      "i",
    ),
  ];
  for (const re of patterns) {
    const m = html.match(re);
    if (m?.[1]) return decodeHtml(m[1].trim());
  }
  return "";
}

function decodeHtml(s: string) {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'");
}

function pageTitle(html: string) {
  const m = html.match(/<title[^>]*>([^<]*)<\/title>/i);
  return m?.[1] ? decodeHtml(m[1].trim()) : "";
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const raw = searchParams.get("url")?.trim() || "";

  let parsed: URL;
  try {
    parsed = new URL(raw);
    if (!["http:", "https:"].includes(parsed.protocol)) {
      return NextResponse.json({ error: "URL inválida" }, { status: 400 });
    }
  } catch {
    return NextResponse.json({ error: "URL inválida" }, { status: 400 });
  }

  try {
    const res = await fetch(parsed.toString(), {
      redirect: "follow",
      headers: {
        "User-Agent":
          "Mozilla/5.0 (compatible; MGMultasMarketingBot/1.0; +https://mgmultas.com.br)",
        Accept: "text/html,application/xhtml+xml",
      },
      signal: AbortSignal.timeout(10000),
    });

    if (!res.ok) {
      return NextResponse.json(
        { error: `Não foi possível abrir o link (${res.status})` },
        { status: 502 },
      );
    }

    const ctype = res.headers.get("content-type") || "";
    if (!ctype.includes("text/html") && !ctype.includes("application/xhtml")) {
      const result: UnfurlResult = {
        url: parsed.toString(),
        title: parsed.hostname,
        description: "",
        image: "",
        siteName: parsed.hostname.replace(/^www\./, ""),
      };
      return NextResponse.json(result);
    }

    const html = (await res.text()).slice(0, 350_000);
    const title =
      meta(html, "og:title") ||
      meta(html, "twitter:title") ||
      pageTitle(html) ||
      parsed.hostname;
    const description =
      meta(html, "og:description") ||
      meta(html, "twitter:description") ||
      meta(html, "description");
    const image = absUrl(
      parsed.toString(),
      meta(html, "og:image") || meta(html, "twitter:image"),
    );
    const siteName =
      meta(html, "og:site_name") || parsed.hostname.replace(/^www\./, "");

    const result: UnfurlResult = {
      url: parsed.toString(),
      title: title.slice(0, 200),
      description: description.slice(0, 500),
      image,
      siteName: siteName.slice(0, 80),
    };
    return NextResponse.json(result);
  } catch {
    return NextResponse.json(
      { error: "Falha ao buscar dados do link" },
      { status: 502 },
    );
  }
}
