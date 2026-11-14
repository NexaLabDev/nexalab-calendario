# Calendário de Conteúdo — Nexa Lab

Painel interno para receber conteúdos aprovados pela Agência, agendar posts e
publicá-los no Instagram `nexalab.co` pela Meta Graph API.

## Requisitos

- Node.js 20 ou superior;
- projeto Firebase com Auth e Firestore;
- token Vercel Blob para armazenar as mídias;
- Meta App com Instagram Content Publishing e a conta `nexalab.co` vinculada a
  uma Página do Facebook.

## Configuração

Instale as dependências e crie o arquivo local de ambiente:

```bash
npm install
cp .env.example .env.local
```

No PowerShell, use `Copy-Item .env.example .env.local`.

Preencha as variáveis de `.env.local`:

| Grupo | Variáveis | Uso |
| --- | --- | --- |
| Firebase web | `NEXT_PUBLIC_FIREBASE_API_KEY`, `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`, `NEXT_PUBLIC_FIREBASE_PROJECT_ID`, `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`, `NEXT_PUBLIC_FIREBASE_APP_ID` | Login no navegador e dados do painel |
| Firebase Admin | `FIREBASE_ADMIN_CLIENT_EMAIL`, `FIREBASE_ADMIN_PRIVATE_KEY` | Autorização no servidor, equipe e credenciais Meta |
| Primeiro acesso | `BOOTSTRAP_SECRET` | Protege `POST /api/admin/bootstrap` |
| Mídia | `BLOB_READ_WRITE_TOKEN` | Upload para Vercel Blob |
| Agência | `AGENCY_API_TOKEN` | Protege `POST /api/agency/posts` |
| Cron | `CRON_SECRET` | Protege `GET /api/cron/publish` |
| Meta | `META_APP_ID`, `META_APP_SECRET`, `META_GRAPH_API_VERSION`, `META_REDIRECT_URI` | OAuth e publicação no Instagram |
| Conta Meta | `META_IG_USER_ID` (opcional) | Restringe a conexão ao ID esperado; sem ele, o OAuth exige o username `nexalab.co` |

Não versione `.env.local`, tokens ou chaves privadas. Em
`FIREBASE_ADMIN_PRIVATE_KEY`, preserve as quebras de linha como `\n`.
Consulte também o [guia do Firebase](docs/firebase-setup.md).

## Rodar localmente

```bash
npm run dev
```

Abra [http://localhost:3000](http://localhost:3000). Sem configuração Firebase,
o botão de modo local/demo permite inspecionar o painel, mas não substitui o
teste de autenticação e publicação reais.

## Conectar a Meta (administrador)

1. No painel da Meta, configure o URI de redirecionamento exatamente igual a
   `META_REDIRECT_URI`, por exemplo
   `http://localhost:3000/api/meta/oauth/callback`. O host deve ser o mesmo em
   que o painel foi aberto para que o cookie de segurança seja enviado.
2. Enquanto o Meta App estiver em modo de desenvolvimento, adicione a conta
   usada no fluxo como administradora, desenvolvedora ou tester do app.
3. Entre no painel com uma conta da equipe que tenha papel `admin`.
4. Em `/calendario`, clique em **Conectar Instagram**, autorize as permissões e
   confirme que aparece `Instagram nexalab.co conectado`.

O fluxo solicita `instagram_basic`, `instagram_content_publish`,
`pages_show_list` e `pages_read_engagement`. O token longo fica somente no
Firestore (`meta/credentials`). Sem Firebase Admin, apenas no desenvolvimento
local, ele é salvo em `.data/meta-credentials.json`, que é ignorado pelo Git.

## Receber um post da Agência

Configure `AGENCY_API_TOKEN` no painel e no ambiente da Agência. Exemplo:

```bash
node scripts/agency-push-post.mjs \
  --base http://localhost:3000 \
  --token "$AGENCY_API_TOKEN" \
  --file "./aprovados/video.mp4" \
  --caption-file "./aprovados/legenda.txt" \
  --format reels \
  --at "2026-12-01T18:00:00-03:00" \
  --idempotency "aprovados/2026-12-01_video"
```

No PowerShell, use `--token $env:AGENCY_API_TOKEN`. O comando bem-sucedido
imprime o `postId`. Reenvie o mesmo conteúdo com a mesma chave de idempotência.
O contrato completo está em
[`agencia/INTEGRACAO_PAINEL.md`](agencia/INTEGRACAO_PAINEL.md).

## Executar a publicação agendada

O endpoint publica os posts vencidos e deve ser chamado periodicamente pela
plataforma de cron. Execução manual local:

```bash
curl -H "Authorization: Bearer $CRON_SECRET" \
  http://localhost:3000/api/cron/publish
```

No PowerShell:

```powershell
curl.exe -H "Authorization: Bearer $env:CRON_SECRET" `
  http://localhost:3000/api/cron/publish
```

## Checklist ponta a ponta

As etapas abaixo exigem credenciais e acesso à conta Meta; não são validadas
apenas pelo build automatizado.

- [ ] Iniciar `npm run dev` e entrar com Firebase (ou demo apenas para UI).
- [ ] Como admin/tester do Meta App, conectar a Meta e ver o estado conectado.
- [ ] Enviar uma mídia pelo script da Agência com `--at` dois minutos no futuro.
- [ ] Confirmar no calendário que o post aparece como **Agendado**.
- [ ] Após o horário, chamar `/api/cron/publish` com `CRON_SECRET`.
- [ ] Confirmar o status **Publicado** ou **Erro** com mensagem legível.
- [ ] Confirmar a publicação em `nexalab.co` ou obter evidência `published` da
  Graph API.

Nunca marque a última etapa como concluída sem verificar a conta real ou a
resposta correspondente da Meta.

## Verificações locais

```bash
npm test
npm run lint
npm run build
```

## Documentação do projeto

- [Especificação](docs/superpowers/specs/2026-11-13-nexalab-calendario-design.md)
- [Plano de implementação](docs/superpowers/plans/2026-11-13-nexalab-calendario.md)
- [Integração da Agência](agencia/INTEGRACAO_PAINEL.md)
