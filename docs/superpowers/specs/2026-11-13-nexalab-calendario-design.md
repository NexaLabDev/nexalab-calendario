# Nexa Lab Calendário — Design

## Objetivo

Dois sistemas ligados: a **Agência** (Telegram) produz e aprova conteúdo; o **Painel** é a fonte da verdade do calendário e publica automaticamente no Instagram **nexalab.co** (Feed + Reels) na data/hora agendada, via Meta Graph API.

A ponte WhatsApp / “aprovação Meta” **não faz parte** deste produto.

## Decisões fechadas

| Tema | Decisão |
|------|---------|
| Forma de integração | API no Painel + gancho na Agência ao “aprovado” |
| Momento da publicação | Somente na data/hora do calendário |
| Canais Meta | Instagram Feed + Reels |
| Conta | Só nexalab.co |
| Perfis do Painel | Remover Franquias e App MG CNH; só Nexa Lab |
| UI do Painel | Somente tela de calendário |
| Fora de escopo | WhatsApp bridge, Stories, Facebook Page, Ads, ideias, tarefas, demais telas |

## Arquitetura

```
Telegram → Agência (produção + "aprovado")
                ↓  POST /api/agency/posts  (token)
         Painel Nexa Lab (fonte da verdade)
           · calendário / posts / mídia
           · conta Instagram nexalab.co
                ↓  na data/hora agendada
         Meta Graph API (Feed + Reels)
```

### Agência

- Continua no fluxo atual (Telegram, pastas `pendentes/` → `aprovados/`).
- No “aprovado”, além de mover arquivos, chama o Painel com mídia, legenda, formato (`feed` | `reel`) e `scheduledAt`.
- Não publica direto na Meta.

### Painel

- App Next.js (base: Painel Marketing NexaLab).
- Única superfície: calendário.
- Persiste posts/mídia (Firebase / Blob como no painel atual, ajustado ao perfil único).
- OAuth Meta no servidor; tokens nunca no cliente.
- Worker/cron publica posts com `scheduledAt <= now` e status agendado.

## Fluxo de dados

1. Agência produz peça (imagem/vídeo + `legenda.txt`) e aguarda **aprovado**.
2. No aprovado: grava em `aprovados/` **e** `POST /api/agency/posts`.
3. Painel cria post **aprovado/agendado** e exibe no calendário.
4. Cron (ex.: a cada 1 minuto) seleciona due posts → upload de mídia → container Instagram → publish Graph API.
5. Sucesso → status **publicado** (+ id Meta). Falha → status **erro** no calendário; retry controlado (sem retry cego infinito).

Edição de horário/legenda no card do calendário. Criação manual no Painel é opcional (fallback sem Agência), não obrigatória na v1.

## Contrato Agência → Painel (resumo)

`POST /api/agency/posts`

- Auth: Bearer token de integração (`AGENCY_API_TOKEN`).
- Body: mídia (upload multipart ou URL já no Blob), `caption`, `format` (`feed` | `reel`), `scheduledAt` (ISO), metadados opcionais (`sourcePath`, `client`).
- Resposta: `postId`, status `scheduled`.

Idempotência desejável via chave (`Idempotency-Key` ou hash de caminho+horario) para não duplicar se a Agência reenviar.

## Publicação Meta

- Instagram Business / Creator ligado a Page Facebook da Nexa Lab.
- Permissões necessárias de conteúdo (ex.: publicação de conteúdo Instagram via Graph).
- Fluxo clássico: create media container → (poll status se vídeo) → `media_publish`.
- Feed: imagem ou carrossel conforme capacidade v1 (mínimo: imagem única + Reels vídeo).
- Reels: vídeo + legenda.

## Estados do post

`scheduled` → `publishing` → `published` | `error`

(Calendário pode mapear rótulos em português: Agendado, Publicando, Publicado, Erro.)

## Tratamento de erros

- Falha Meta (token, mídia, política): marca `error`, registra mensagem curta; não republica sozinho em loop.
- Token expirado: superfície no calendário / config mínima de reconexão Meta (sem voltar as telas extras do painel antigo).
- Agência: se o POST falhar, manter em `aprovados/` e avisar no Telegram para reenvio/manual.

## Escopo v1

**Entra**

- Calendário único Nexa Lab
- API Agência → Painel
- OAuth/token Meta no servidor
- Publish Feed + Reels no horário
- Status publicado / erro

**Não entra**

- WhatsApp / App Review bridge
- Franquias / App MG CNH
- Stories, Facebook Page orgânica, Ads
- Banco de ideias, tarefas, demais telas do painel antigo

## Base de código

- Partir do `Painel_Marketing_NexaLab_Projeto_Atualizado` (Next.js + Firebase + Blob).
- Remover/ocultar rotas e canais que não sejam calendário Nexa Lab.
- Adaptar regras da Agência (`CLAUDE.md` / conectores) para chamar a API no “aprovado”.

## Critérios de sucesso

1. Aprovar um Reels na Agência agenda no calendário do Painel.
2. Na hora marcada, o post aparece no Instagram nexalab.co.
3. Operador só usa calendário no Painel para acompanhar e corrigir horário/erro.
