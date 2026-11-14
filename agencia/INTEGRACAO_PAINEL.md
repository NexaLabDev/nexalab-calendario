# Integração da Agência com o Painel Nexa Lab

O Painel recebe posts aprovados pela API `POST /api/agency/posts`. O envio
apenas agenda o post; a publicação na Meta continua sendo responsabilidade do
Painel.

## Fluxo no “aprovado”

Ao aprovar um conteúdo:

1. Mova o arquivo e a legenda para `aprovados/`, como no fluxo atual.
2. Defina `scheduledAt`:
   - use a data e a hora informadas pelo usuário; ou
   - se o usuário não informou a hora, pergunte; se isso não for possível, use
     **D+1 às 10:00 em `America/Sao_Paulo`** e avise qual horário foi adotado.
3. Execute `scripts/agency-push-post.mjs` (ou uma chamada HTTP equivalente).
4. Considere o agendamento confirmado somente quando o comando terminar com
   exit code `0` e imprimir o `postId`.

Exemplo:

```bash
node scripts/agency-push-post.mjs \
  --base https://SEU_PAINEL \
  --token "$AGENCY_API_TOKEN" \
  --file "./aprovados/video.mp4" \
  --caption-file "./aprovados/legenda.txt" \
  --format reels \
  --at "2026-12-01T18:00:00-03:00" \
  --idempotency "aprovados/2026-12-01_video"
```

No PowerShell, passe o token como `--token $env:AGENCY_API_TOKEN`. O script
requer Node.js 20 ou superior, aceita `feed` ou `reels`, envia
`multipart/form-data` e define o MIME a partir da extensão do arquivo (por
exemplo, `.mp4` como `video/mp4` e `.jpg` como `image/jpeg`).

### Fuso horário obrigatório

`--at` / `scheduledAt` deve ser ISO 8601 **com fuso** (`Z` ou `±hh:mm`), por
exemplo `2026-12-01T18:00:00-03:00` para 18:00 em Brasília. Datas sem fuso são
rejeitadas (HTTP 400 na API; erro no script), pois o servidor interpretaria em
UTC e publicaria 3 h antes.

### Arquivos acima de 4 MB (Reels): use `--media-url`

A Vercel recusa corpos de requisição acima de ~4,5 MB (HTTP 413), então o upload
`multipart` (`--file`) só serve para arquivos pequenos. Para vídeos maiores:

1. Envie o arquivo ao Vercel Blob (acesso `public`) e obtenha a URL HTTPS;
2. Chame o script com `--media-url` no lugar de `--file`:

```bash
node scripts/agency-push-post.mjs \
  --base https://SEU_PAINEL \
  --token "$AGENCY_API_TOKEN" \
  --media-url "https://XXXX.public.blob.vercel-storage.com/video.mp4" \
  --caption-file "./aprovados/legenda.txt" \
  --format reels \
  --at "2026-12-01T18:00:00-03:00" \
  --idempotency "aprovados/2026-12-01_video"
```

Equivale a `POST /api/agency/posts` com JSON
`{ "caption", "format", "scheduledAt", "mediaUrl" }`. A URL deve ser HTTPS
pública; o tipo (vídeo/imagem) é inferido pela extensão (`.mp4`, `.mov`,
`.jpg`, ...). `--file` e `--media-url` são mutuamente exclusivos.

Use uma chave `--idempotency` estável e única para o mesmo conteúdo e horário.
Em uma repetição idêntica, a API devolve o mesmo `postId`; não gere uma chave
nova em tentativas de reenvio.

## Falhas

Se o script ou a API falhar:

- mantenha o conteúdo em `aprovados/`;
- avise no Telegram que o agendamento no Painel falhou, incluindo o erro;
- não publique diretamente na Meta;
- corrija a causa e repita o envio com a mesma chave de idempotência.

O token é secreto. Não o registre em arquivos versionados, legendas, logs ou
mensagens; configure-o como variável de ambiente `AGENCY_API_TOKEN`.

## Patch sugerido na pasta real da Agência

Não aplique este patch a partir deste repositório. Na pasta real da Agência,
adicione ao `CLAUDE.md` a regra:

```md
### Conteúdo aprovado

Ao mover um conteúdo para `aprovados/`, agende-o também no Painel Nexa Lab
conforme `INTEGRACAO_PAINEL.md`. Se não houver hora, pergunte ou adote D+1 às
10:00 em America/Sao_Paulo. Em falha, mantenha o arquivo em `aprovados/`, avise
no Telegram e não publique diretamente na Meta.
```

No `CONECTORES.md`, altere a linha de Postagem Instagram para:

```md
| Postagem Instagram | Painel Nexa Lab API | ligado |
```
