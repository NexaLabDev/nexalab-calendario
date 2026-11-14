# Nexa Lab — Alterações da identidade visual

O painel enviado foi alterado **no código-fonte**, sem substituir as funcionalidades existentes.

- Nova marca Nexa Lab na barra lateral (aberta/fechada), no menu móvel e na página de login, usando o símbolo enviado.
- Favicon/app icon gerado a partir do mesmo símbolo.
- Tema Nexa Lab com preto/carvão, branco e verde-lima; escuro como padrão, claro opcional.
- Botões, estados selecionados, destaques, bordas, cards, KPIs e calendário adaptados para a identidade verde-lima.
- Nome e metadados do aplicativo rebatizados para Nexa Lab.
- Canais de postagem Franquias e App MG CNH e dados da organização **não foram alterados**.
- Todos os fluxos de login, tarefas, ideias, calendário, mídia, perfis e Firebase existentes foram mantidos.

## Executar

```bash
npm install
cp .env.example .env.local
npm run dev
```

O modo demo funciona sem Firebase configurado. Para sincronizar, configure as mesmas variáveis Firebase e Vercel Blob do projeto original.
