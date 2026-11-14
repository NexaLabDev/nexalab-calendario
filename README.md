# Painel de Marketing Interno — Nexa Lab

Hub interno de conteúdo e tarefas com identidade Nexa Lab (preto, branco e verde-lima).

Os perfis **Franquias** e **App MG CNH** são mantidos, assim como login, calendário, posts, ideias, tarefas e armazenamento.

O tema escuro é o padrão; o botão de tema continua permitindo alternar para claro.

## Stack
Next.js · Tailwind · Zustand · Firebase Auth/Firestore · Vercel Blob

## Rodar local
```bash
npm install
cp .env.example .env.local   # preencha as chaves
npm run dev
```

Abra [http://localhost:3000](http://localhost:3000).

Guia: [`docs/firebase-setup.md`](docs/firebase-setup.md).

## O que usa a nuvem
- **Firebase Auth** — e-mail/senha
- **Firestore** — ideias, posts, tarefas, equipe
- **Vercel Blob** — fotos, vídeos e documentos (sem Blaze)
