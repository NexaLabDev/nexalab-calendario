# Firebase + Vercel Blob + deploy

## Serviços

| Serviço | Uso |
|---------|-----|
| Firebase Auth | Login e-mail/senha |
| Firestore | Equipe, ideias, posts, tarefas |
| Vercel Blob | Fotos, vídeos e documentos |
| Vercel | Hospedagem do Next.js |

**Não usa** Firebase Storage / Hosting / Blaze.

## Variáveis (`.env.local` e Vercel)

```
NEXT_PUBLIC_FIREBASE_API_KEY=
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=
NEXT_PUBLIC_FIREBASE_PROJECT_ID=
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=
NEXT_PUBLIC_FIREBASE_APP_ID=

FIREBASE_ADMIN_CLIENT_EMAIL=
FIREBASE_ADMIN_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"

BOOTSTRAP_SECRET=

BLOB_READ_WRITE_TOKEN=
```

`BLOB_READ_WRITE_TOKEN`: Vercel → Project → Storage → Create Blob Store → copiar token.

## Deploy

**Produção:** https://painel-marketing-interno-v2.vercel.app

Repo: https://github.com/LuizaDevv/painel-marketing-interno-v2

No Firebase Console → Authentication → Settings → Authorized domains, adicione:
`painel-marketing-interno-v2.vercel.app`

Login admin: `marketing@mgmultas.com.br` (senha do bootstrap).
