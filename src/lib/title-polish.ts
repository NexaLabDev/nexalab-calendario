/**
 * Arruma título escrito “na correria” (PT-BR).
 * Não altera a legenda — só o título do post.
 */

const SMALL = new Set([
  "a",
  "as",
  "o",
  "os",
  "e",
  "é",
  "ou",
  "de",
  "da",
  "do",
  "das",
  "dos",
  "em",
  "no",
  "na",
  "nos",
  "nas",
  "por",
  "para",
  "com",
  "sem",
  "um",
  "uma",
  "uns",
  "umas",
  "ao",
  "à",
  "às",
  "aos",
]);

function capitalizeWord(word: string) {
  if (!word) return word;
  // Mantém siglas tipo CNH, MG, ROI
  if (/^[A-Z0-9]{2,}$/.test(word)) return word;
  if (/^[A-Z]{2,}[a-z]+/.test(word)) return word;
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
}

/** Limpa espaços, pontuação repetida e aplica capitalização editorial. */
export function polishTitle(raw: string) {
  let t = raw.normalize("NFC").trim();
  if (!t) return "";

  t = t
    .replace(/\s+/g, " ")
    .replace(/\s+([,.;:!?])/g, "$1")
    .replace(/([,.;:!?]{2,})/g, (_, s: string) => s[0])
    .replace(/[!?]{3,}/g, (s) => s.slice(0, 2))
    .replace(/^[.\-–—:\s]+|[.\-–—:\s]+$/g, "")
    .trim();

  // Se veio tudo minúsculo ou tudo maiúsculo, aplica title case inteligente
  const letters = t.replace(/[^a-zA-ZÀ-ÿ]/g, "");
  const allLower = letters === letters.toLowerCase();
  const allUpper = letters === letters.toUpperCase() && letters.length > 3;

  if (allLower || allUpper) {
    const parts = t.toLowerCase().split(" ");
    t = parts
      .map((w, i) => {
        if (i > 0 && i < parts.length - 1 && SMALL.has(w)) return w;
        return capitalizeWord(w);
      })
      .join(" ");
  } else {
    // Só garante a primeira letra maiúscula
    t = t.charAt(0).toUpperCase() + t.slice(1);
  }

  return t;
}
