# Nexa Lab Calendário Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Painel só com calendário Nexa Lab que recebe posts aprovados da Agência e publica Feed/Reels no Instagram nexalab.co na hora agendada via Meta Graph API.

**Architecture:** Copiar o Painel NexaLab existente, reduzir a UI ao calendário e conta única `nexalab`, expor `POST /api/agency/posts`, guardar tokens Meta no servidor e um cron `GET/POST /api/cron/publish` que publica due posts. A Agência chama a API no “aprovado” (script + regras).

**Tech Stack:** Next.js 16 · React 19 · Tailwind 4 · Zustand · Firebase Auth/Firestore · Vercel Blob · Meta Graph API (Instagram Content Publishing) · Vitest · Vercel Cron

## Global Constraints

- Conta Instagram única: **nexalab.co** (`AccountKey = "nexalab"`).
- Formatos v1: **feed** (imagem única) e **reels** (vídeo). Sem Stories, carrossel ou Facebook Page.
- Publicação **somente** quando `scheduledAt <= now`.
- UI do Painel: **somente calendário** (+ login/auth e banner mínimo de Meta).
- WhatsApp / “aprovação Meta” bridge: **fora de escopo**.
- Tokens Meta e `AGENCY_API_TOKEN` / `CRON_SECRET` só no servidor.
- Estados de post: `scheduled` → `publishing` → `published` | `error`.
- Spec: `docs/superpowers/specs/2026-11-13-nexalab-calendario-design.md`.
- Fonte do código base: `C:\Users\malui\Downloads\_inspect_Painel\painel-marketing-nexalab` (ou o zip equivalente). **Não** copiar `node_modules` nem `.next`.

---

## File map

| Path | Responsibility |
|------|----------------|
| `src/lib/types.ts` | Conta `nexalab`, formatos `feed`\|`reels`, status de publicação |
| `src/store/marketing-store.ts` | Persistência de posts; remover ideias/tarefas do fluxo ativo |
| `src/components/sidebar.tsx` | Só link Calendário (+ logout/tema) |
| `src/app/(app)/calendario/page.tsx` | Única tela de produto |
| `src/app/page.tsx` | Redirect → `/calendario` |
| `src/app/api/agency/posts/route.ts` | Ingestão autenticada da Agência |
| `src/lib/agency-auth.ts` | Valida Bearer `AGENCY_API_TOKEN` |
| `src/lib/meta/graph.ts` | Cliente Graph (container + publish + poll) |
| `src/lib/meta/tokens.ts` | Ler/gravar token longo (Firestore `meta/credentials`) |
| `src/app/api/meta/oauth/start/route.ts` | Inicia OAuth Meta |
| `src/app/api/meta/oauth/callback/route.ts` | Troca code → long-lived token |
| `src/app/api/meta/status/route.ts` | Status conexão (sem vazar token) |
| `src/app/api/cron/publish/route.ts` | Publica due posts |
| `src/lib/publish-due-posts.ts` | Orquestra claim → Meta → status |
| `src/components/meta-banner.tsx` | Aviso “Meta desconectada” / botão conectar |
| `scripts/agency-push-post.mjs` | CLI para Agência enviar mídia+legenda |
| `agencia/INTEGRACAO_PAINEL.md` | Como ligar a Agência real ao Painel |
| `vercel.json` | Cron a cada minuto |
| `.env.example` | Vars Firebase, Blob, Agency, Meta, Cron |
| `tests/agency-posts.test.ts` | Contrato da API Agência |
| `tests/publish-due-posts.test.ts` | Orquestração com Graph mock |

Rotas a **remover** (ou redirect 404): `/hoje`, `/ideias`, `/ideias-diversas`, `/tarefas`, `/config` (config Meta fica no banner + OAuth routes).

---

### Task 1: Bootstrap do Painel no repo

**Files:**
- Create: project root files copied from painel (exceto `node_modules`, `.next`, `.env.local`)
- Create: `.env.example` (merge painel + novas vars)
- Create: `package.json` name → `nexalab-calendario`
- Test: `npm run build` smoke after install

**Interfaces:**
- Consumes: pasta `C:\Users\malui\Downloads\_inspect_Painel\painel-marketing-nexalab`
- Produces: app Next rodando em `npm run dev`

- [ ] **Step 1: Copiar base sem lixo**

```powershell
$src = "C:\Users\malui\Downloads\_inspect_Painel\painel-marketing-nexalab"
$dst = "C:\Users\malui\Projects\nexalab-calendario"
robocopy $src $dst /E /XD node_modules .next .git /XF .env.local
```

Expected: exit code 0–3 (robocopy success range). Confirmar que `docs/superpowers/specs/` e `plans/` do repo atual **permanecem**.

- [ ] **Step 2: Ajustar package.json**

Set `"name": "nexalab-calendario"`. Add scripts:

```json
"test": "vitest run",
"test:watch": "vitest"
```

Add devDependency `vitest` (versão compatível com o Node instalado).

- [ ] **Step 3: Expandir `.env.example`**

Append:

```dotenv
# Agência → Painel
AGENCY_API_TOKEN=troque-este-token-longo

# Cron de publicação
CRON_SECRET=troque-este-segredo-cron

# Meta / Instagram Content Publishing
META_APP_ID=
META_APP_SECRET=
META_GRAPH_API_VERSION=v23.0
META_REDIRECT_URI=http://localhost:3000/api/meta/oauth/callback
# Instagram Business User ID da conta nexalab.co (preenchido após OAuth ou manual)
META_IG_USER_ID=
```

- [ ] **Step 4: Instalar e build**

```powershell
npm install
npm run build
```

Expected: build OK (warnings de lint aceitáveis; erros de tipo não).

- [ ] **Step 5: Commit**

```powershell
git add -A
git commit -m "chore: bootstrap painel Nexa Lab as nexalab-calendario base"
```

Se `git commit` falhar por identity, pedir ao usuário `user.name`/`user.email` locais (não usar `git config` sem autorização explícita) e seguir.

---

### Task 2: Modelo de dados — conta única e status de publicação

**Files:**
- Modify: `src/lib/types.ts`
- Modify: `src/store/marketing-store.ts` (migração de status/account legados)
- Modify: `src/lib/seed.ts` (seed só Nexa Lab / calendário)
- Test: `tests/types-migration.test.ts`

**Interfaces:**
- Produces:
  - `export type AccountKey = "nexalab"`
  - `export type PostFormat = "feed" | "reels"`
  - `export type PostStatus = "scheduled" | "publishing" | "published" | "error"`
  - `Post` gains optional `metaMediaId?: string`, `metaPublishId?: string`, `publishError?: string`, `idempotencyKey?: string`
  - `ACCOUNTS = [{ key: "nexalab", name: "Nexa Lab", handle: "@nexalab.co" | handle real, color: "#BAFF23" }]`
  - `normalizePostStatus(raw: string): PostStatus`
  - `normalizeAccountKey(raw: string): AccountKey` → sempre `"nexalab"` na v1

- [ ] **Step 1: Teste de normalização (falha)**

Create `tests/types-migration.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { normalizePostStatus, normalizeAccountKey } from "@/lib/types";

describe("normalizePostStatus", () => {
  it("maps legacy approved/draft to scheduled", () => {
    expect(normalizePostStatus("approved")).toBe("scheduled");
    expect(normalizePostStatus("draft")).toBe("scheduled");
    expect(normalizePostStatus("rejected")).toBe("error");
  });
  it("keeps publish states", () => {
    expect(normalizePostStatus("scheduled")).toBe("scheduled");
    expect(normalizePostStatus("publishing")).toBe("publishing");
    expect(normalizePostStatus("published")).toBe("published");
    expect(normalizePostStatus("error")).toBe("error");
  });
});

describe("normalizeAccountKey", () => {
  it("collapses franquias/mg_cnh to nexalab", () => {
    expect(normalizeAccountKey("franquias")).toBe("nexalab");
    expect(normalizeAccountKey("mg_cnh")).toBe("nexalab");
    expect(normalizeAccountKey("nexalab")).toBe("nexalab");
  });
});
```

- [ ] **Step 2: Rodar teste — deve falhar**

```powershell
npx vitest run tests/types-migration.test.ts
```

Expected: FAIL (exports ausentes / tipos antigos).

- [ ] **Step 3: Implementar types + normalizers**

Em `src/lib/types.ts`, substituir `AccountKey`, `PostFormat`, `PostStatus`, `ACCOUNTS`, labels/cores/ordem; adicionar campos Meta em `Post`; implementar `normalizePostStatus` e `normalizeAccountKey` conforme os testes. Remover ou deixar de exportar fluxos de `Idea`/`Task` só se ainda referenciados — se o store ainda tipa, manter tipos mas sem UI.

Atualizar `marketing-store` ao hidratar posts do Firestore/local para passar por `normalizePostStatus` / `normalizeAccountKey`.

- [ ] **Step 4: Rodar testes**

```powershell
npx vitest run tests/types-migration.test.ts
```

Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
git add src/lib/types.ts src/store/marketing-store.ts src/lib/seed.ts tests/types-migration.test.ts
git commit -m "feat: nexalab-only account and publish post statuses"
```

---

### Task 3: UI só calendário

**Files:**
- Modify: `src/components/sidebar.tsx`
- Modify: `src/app/page.tsx`
- Modify: `src/app/(app)/layout.tsx` (se redirecionar rotas)
- Delete or stub: `src/app/(app)/hoje/page.tsx`, `ideias/page.tsx`, `ideias-diversas/page.tsx`, `tarefas/page.tsx`, `config/page.tsx` → replace each with `redirect("/calendario")`
- Modify: `src/app/(app)/calendario/page.tsx` — remover filtros de multi-conta; labels novos de status; botão “Tentar de novo” se `error`
- Create: `src/components/meta-banner.tsx` (placeholder: “Meta: não configurada” até Task 5)
- Test: manual + `npm run build`

**Interfaces:**
- Consumes: `PostStatus` / `STATUS_LABEL` / `STATUS_COLOR` da Task 2
- Produces: navegação só Calendário; home → `/calendario`

- [ ] **Step 1: Sidebar mínima**

Em `sidebar.tsx`, deixar apenas:

```ts
const principalLinks = [
  { href: "/calendario", label: "Calendário", icon: CalendarDays },
];
```

Remover `gestaoLinks` e entradas Config/Ideias/Tarefas/Dashboard. Manter marca, tema, logout.

- [ ] **Step 2: Redirects**

`src/app/page.tsx`:

```ts
import { redirect } from "next/navigation";
export default function Home() {
  redirect("/calendario");
}
```

Em cada rota removida, substituir page por:

```ts
import { redirect } from "next/navigation";
export default function Page() {
  redirect("/calendario");
}
```

- [ ] **Step 3: Calendário single-account**

- Remover `FilterGroup` de Instagram multi-perfil (ou fixar `nexalab`).
- Mapear chips: Agendado / Publicando / Publicado / Erro.
- Se `post.status === "error"`, mostrar `publishError` e botão que seta status de volta para `scheduled` (retry na próxima cron).

- [ ] **Step 4: Meta banner stub**

```tsx
// src/components/meta-banner.tsx
export function MetaBanner() {
  return (
    <div className="mb-4 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm">
      Conexão Meta: pendente (será ligada na etapa OAuth).
    </div>
  );
}
```

Incluir no topo de `calendario/page.tsx`.

- [ ] **Step 5: Build**

```powershell
npm run build
```

Expected: SUCCESS; rotas antigas redirecionam.

- [ ] **Step 6: Commit**

```powershell
git add src
git commit -m "feat: calendar-only UI for Nexa Lab"
```

---

### Task 4: API Agência → Painel

**Files:**
- Create: `src/lib/agency-auth.ts`
- Create: `src/app/api/agency/posts/route.ts`
- Create: `tests/agency-posts.test.ts`
- Modify: `.env.example` (já tem token)

**Interfaces:**
- Consumes: Blob upload helpers existentes (`src/app/api/media/upload` / `@vercel/blob`), Firestore persist se disponível
- Produces:

```ts
// POST /api/agency/posts
// Headers: Authorization: Bearer <AGENCY_API_TOKEN>
//         Idempotency-Key?: string
// multipart/form-data OR application/json
// fields: caption: string
//         format: "feed" | "reels"
//         scheduledAt: string (ISO)
//         title?: string
//         sourcePath?: string
//         file?: File (multipart) | mediaUrl?: string (json)
// 200: { postId: string, status: "scheduled" }
// 401 unauthorized | 409 idempotency conflict | 400 validation
```

```ts
export function assertAgencyAuth(req: Request): void
export async function createAgencyPost(input: AgencyPostInput): Promise<{ postId: string }>
```

- [ ] **Step 1: Testes de auth + validação**

`tests/agency-posts.test.ts` — testar `assertAgencyAuth` e um handler helper puro `parseAgencyPostFields` (extrair parsing para `src/lib/agency-posts.ts` para ficar testável sem subir Next):

```ts
import { describe, it, expect } from "vitest";
import { assertAgencyAuth, parseAgencyPostFields } from "@/lib/agency-posts";

describe("assertAgencyAuth", () => {
  it("throws 401 without bearer", () => {
    process.env.AGENCY_API_TOKEN = "secret";
    const req = new Request("http://x", { headers: {} });
    expect(() => assertAgencyAuth(req)).toThrow(/401/);
  });
  it("accepts matching bearer", () => {
    process.env.AGENCY_API_TOKEN = "secret";
    const req = new Request("http://x", {
      headers: { authorization: "Bearer secret" },
    });
    expect(() => assertAgencyAuth(req)).not.toThrow();
  });
});

describe("parseAgencyPostFields", () => {
  it("requires feed|reels, caption, scheduledAt", () => {
    expect(() =>
      parseAgencyPostFields({ caption: "", format: "stories", scheduledAt: "" }),
    ).toThrow();
    const ok = parseAgencyPostFields({
      caption: "Oi",
      format: "reels",
      scheduledAt: "2026-12-01T15:00:00.000Z",
    });
    expect(ok.format).toBe("reels");
  });
});
```

- [ ] **Step 2: Rodar — FAIL**

```powershell
npx vitest run tests/agency-posts.test.ts
```

- [ ] **Step 3: Implementar `src/lib/agency-posts.ts` + route**

- `assertAgencyAuth`: compara `Authorization` com `process.env.AGENCY_API_TOKEN` (timing-safe `crypto.timingSafeEqual` em buffers).
- `parseAgencyPostFields`: valida format ∈ {feed,reels}, caption 1..2200, `scheduledAt` Date válida.
- Route: auth → parse multipart/json → upload Blob se `file` → criar post `account: "nexalab"`, `status: "scheduled"`, `media: [...]`, gravar Firestore via helpers existentes (ou store server-side). Idempotency: se header presente, buscar post com mesmo `idempotencyKey`; se existir retornar o mesmo `postId`; se existir com payload diferente → 409.

- [ ] **Step 4: Testes PASS + smoke manual opcional**

```powershell
npx vitest run tests/agency-posts.test.ts
```

- [ ] **Step 5: Commit**

```powershell
git add src/lib/agency-posts.ts src/app/api/agency/posts/route.ts tests/agency-posts.test.ts
git commit -m "feat: agency ingest API for scheduled Instagram posts"
```

---

### Task 5: OAuth Meta + armazenamento de token

**Files:**
- Create: `src/lib/meta/tokens.ts`
- Create: `src/lib/meta/oauth.ts`
- Create: `src/app/api/meta/oauth/start/route.ts`
- Create: `src/app/api/meta/oauth/callback/route.ts`
- Create: `src/app/api/meta/status/route.ts`
- Modify: `src/components/meta-banner.tsx`
- Test: `tests/meta-oauth.test.ts` (URL builder / token parse com fetch mock)

**Interfaces:**
- Produces:

```ts
export type MetaCredentials = {
  userAccessToken: string; // long-lived, encrypted or server-only field
  igUserId: string;
  pageId?: string;
  expiresAt?: string;
  updatedAt: string;
};

export function buildMetaOAuthUrl(state: string): string
export async function exchangeCodeForLongLivedToken(code: string): Promise<{ accessToken: string; expiresIn?: number }>
export async function saveMetaCredentials(creds: MetaCredentials): Promise<void>
export async function getMetaCredentials(): Promise<MetaCredentials | null>
export async function getMetaConnectionStatus(): Promise<{ connected: boolean; igUserId?: string; expiresAt?: string }>
```

Scopes mínimos v1: `instagram_basic`, `instagram_content_publish`, `pages_show_list`, `pages_read_engagement` (ajustar ao App Review real; documentar em comentário no `.env.example`).

- [ ] **Step 1: Teste URL OAuth**

```ts
import { describe, it, expect } from "vitest";
import { buildMetaOAuthUrl } from "@/lib/meta/oauth";

it("includes app id, redirect, and scopes", () => {
  process.env.META_APP_ID = "123";
  process.env.META_REDIRECT_URI = "http://localhost:3000/api/meta/oauth/callback";
  const url = buildMetaOAuthUrl("abc");
  expect(url).toContain("client_id=123");
  expect(url).toContain("instagram_content_publish");
  expect(url).toContain("state=abc");
});
```

- [ ] **Step 2: FAIL → implement oauth + tokens**

- `start`: gera `state` (cookie httpOnly) → redirect Facebook dialog.
- `callback`: valida state → exchange code → long-lived → resolve IG user id (me/accounts → page → instagram_business_account) → `saveMetaCredentials` em Firestore doc `meta/credentials` (Admin SDK). Nunca retornar token ao client.
- `status`: `{ connected, igUserId, expiresAt }` para o banner.
- Banner: se `!connected`, botão “Conectar Instagram” → `/api/meta/oauth/start`. Se connected, texto discreto “Instagram nexalab.co conectado”.

- [ ] **Step 3: Testes PASS + build**

```powershell
npx vitest run tests/meta-oauth.test.ts
npm run build
```

- [ ] **Step 4: Commit**

```powershell
git add src/lib/meta src/app/api/meta src/components/meta-banner.tsx tests/meta-oauth.test.ts
git commit -m "feat: Meta OAuth and server-side Instagram credentials"
```

---

### Task 6: Cliente Graph + publicação due posts + cron

**Files:**
- Create: `src/lib/meta/graph.ts`
- Create: `src/lib/publish-due-posts.ts`
- Create: `src/app/api/cron/publish/route.ts`
- Create: `vercel.json`
- Create: `tests/publish-due-posts.test.ts`

**Interfaces:**
- Consumes: `getMetaCredentials()`, posts `scheduled` com `scheduledAt <= now`, mídia com `url` pública HTTPS
- Produces:

```ts
export async function createImageContainer(igUserId: string, token: string, imageUrl: string, caption: string): Promise<string>
export async function createReelsContainer(igUserId: string, token: string, videoUrl: string, caption: string): Promise<string>
export async function waitUntilContainerFinished(creationId: string, token: string, opts?: { timeoutMs?: number }): Promise<void>
export async function publishContainer(igUserId: string, token: string, creationId: string): Promise<string>

export type PublishDueResult = {
  attempted: number;
  published: string[];
  errors: { postId: string; message: string }[];
};

export async function publishDuePosts(now?: Date): Promise<PublishDueResult>
```

Auth cron: header `Authorization: Bearer ${CRON_SECRET}` **ou** `?secret=` (Vercel Cron env `CRON_SECRET`).

`vercel.json`:

```json
{
  "crons": [{ "path": "/api/cron/publish", "schedule": "* * * * *" }]
}
```

Fluxo `publishDuePosts`:

1. Credenciais Meta obrigatórias; senão aborta com erro claro.
2. Lista posts `status === "scheduled" && scheduledAt <= now`.
3. Para cada um: set `publishing` (evita double-pick); escolhe feed vs reels; cria container; poll se vídeo; `media_publish`; set `published` + ids; on throw set `error` + `publishError` (mensagem curta Meta).
4. Sem retry automático além do botão da UI (Task 3).

- [ ] **Step 1: Teste com Graph mock**

```ts
import { describe, it, expect, vi } from "vitest";
import { publishDuePosts } from "@/lib/publish-due-posts";

it("publishes due reel and marks published", async () => {
  // mock getDuePosts / savePost / graph functions via dependency injection
  // assert status published and metaPublishId set
});

it("marks error without looping when graph throws", async () => {
  // graph throws → status error, publishError set
});
```

Preferir injetar deps:

```ts
export async function publishDuePosts(
  now: Date,
  deps: {
    listDue: () => Promise<Post[]>;
    save: (post: Post) => Promise<void>;
    graph: { createImageContainer: ...; createReelsContainer: ...; waitUntilContainerFinished: ...; publishContainer: ... };
    getCreds: () => Promise<MetaCredentials | null>;
  },
): Promise<PublishDueResult>
```

- [ ] **Step 2: FAIL → implement graph + publishDuePosts + cron route**

Graph base: `https://graph.facebook.com/${META_GRAPH_API_VERSION}`.

- Feed image: `POST /{ig-user-id}/media` `image_url`, `caption` → id; then `media_publish`.
- Reels: `POST /{ig-user-id}/media` `media_type=REELS`, `video_url`, `caption` → poll `GET /{creation-id}?fields=status_code` until `FINISHED` ou timeout → `media_publish`.

Cron route chama `publishDuePosts(new Date())` após auth.

- [ ] **Step 3: Testes PASS**

```powershell
npx vitest run tests/publish-due-posts.test.ts
```

- [ ] **Step 4: Commit**

```powershell
git add src/lib/meta/graph.ts src/lib/publish-due-posts.ts src/app/api/cron/publish/route.ts vercel.json tests/publish-due-posts.test.ts
git commit -m "feat: scheduled Instagram publish via Meta Graph cron"
```

---

### Task 7: Script e docs da Agência

**Files:**
- Create: `scripts/agency-push-post.mjs`
- Create: `agencia/INTEGRACAO_PAINEL.md`
- Modify: (opcional, na pasta real da Agência se o usuário pedir) `CLAUDE.md` / `CONECTORES.md` — neste repo só documentar o patch

**Interfaces:**
- Consumes: `POST /api/agency/posts`
- Produces: CLI

```bash
node scripts/agency-push-post.mjs \
  --base https://SEU_PAINEL \
  --token $AGENCY_API_TOKEN \
  --file ./video.mp4 \
  --caption-file ./legenda.txt \
  --format reels \
  --at 2026-12-01T18:00:00-03:00 \
  --idempotency aprovados/2026-12-01_video
```

- [ ] **Step 1: Implementar CLI**

Usar `fetch` + `FormData` (Node 20+). Exit 0 imprime `postId`; não-0 imprime erro stderr.

- [ ] **Step 2: Doc `agencia/INTEGRACAO_PAINEL.md`**

Conteúdo obrigatório:

1. No “aprovado”, além de mover para `aprovados/`, rodar o script (ou equivalente).
2. `scheduledAt`: se o usuário não deu hora, perguntar ou default D+1 10:00 America/Sao_Paulo.
3. Se a API falhar: manter `aprovados/`, avisar no Telegram, não publicar na Meta.
4. Patch sugerido para `CONECTORES.md`: linha Postagem Instagram → Painel Nexa Lab API (ligado).

- [ ] **Step 3: Smoke local do script contra parse (sem Meta)**

Com `npm run dev` e token de teste, enviar imagem mínima e ver post `scheduled` no calendário.

- [ ] **Step 4: Commit**

```powershell
git add scripts/agency-push-post.mjs agencia/INTEGRACAO_PAINEL.md
git commit -m "docs: agency push script and Painel integration guide"
```

---

### Task 8: Verificação ponta a ponta (checklist)

**Files:** none new (README curto opcional)

- [ ] **Step 1: Checklist manual**

1. `npm run dev` + login Firebase (ou demo).
2. Conectar Meta (app em modo dev / usuário tester) — banner verde.
3. `node scripts/agency-push-post.mjs ... --at` 2 minutos no futuro.
4. Post aparece no calendário como Agendado.
5. Esperar cron local: `curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/publish`.
6. Status Publicado (ou Erro com mensagem legível).
7. Confirmar no Instagram nexalab.co (conta real ou evidência Graph `published`).

- [ ] **Step 2: README do repo**

Substituir README do painel antigo por instruções: env, `npm run dev`, OAuth Meta, cron, script Agência, link para spec/plan.

- [ ] **Step 3: Commit final**

```powershell
git add README.md
git commit -m "docs: README for Nexa Lab calendar publishing"
```

---

## Spec coverage (self-review)

| Spec item | Task |
|-----------|------|
| Agência → API no aprovado | 4, 7 |
| Painel fonte da verdade / calendário | 3 |
| Conta só nexalab.co | 2, 3 |
| Remover Franquias/MG CNH | 2, 3 |
| Só UI calendário | 3 |
| Publish na hora agendada | 6 |
| Feed + Reels | 6 |
| OAuth/token servidor | 5 |
| Status published/error + retry UI | 2, 3, 6 |
| Sem WhatsApp bridge | — (não há task) |
| Base Painel NexaLab | 1 |

## Type consistency

- `AccountKey`: `"nexalab"` everywhere after Task 2.
- `PostFormat` API: `"feed" | "reels"` (API agency); UI labels via `FORMAT_LABEL`.
- `PostStatus`: `scheduled | publishing | published | error`.
- Cron auth: `CRON_SECRET`; Agency auth: `AGENCY_API_TOKEN`.
