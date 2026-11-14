# Painel Marketing Interno — MG Multas

## Objetivo
Hub interno da equipe de marketing (não franqueados) para organizar ideias/inspirações e programar posts em dois Instagrams: **Franquias** e **App MG CNH**, com checklist/lembretes do dia.

## Escopo v1
- Login Google (Supabase Auth) com allowlist de e-mails; modo demo local sem Supabase
- Hoje: checklist dos posts do dia
- Calendário: mês/semana, filtro por perfil, status Ideia → Rascunho → Aprovado → Publicado
- Banco de ideias: título, link, nota, tags, perfil (Franquias / MG CNH / ambos)
- Ideia → Agendar (vira post no calendário)
- Identidade MG Multas (logo + vermelho da marca)

## Fora da v1
- Publicação via API Instagram
- Portal de franqueados
- Módulo pesado de tarefas

## Stack
Next.js (App Router) + Tailwind + Zustand (persistência local / demo) + Supabase (Auth Google + Postgres quando configurado)

## Dados
- accounts: franquias | mg_cnh
- ideas: title, link, note, tags[], target
- posts: account, title, caption, format, status, scheduled_at, idea_id, checklist_done
- allowed_emails / profiles

## Decisão
Opção 3 (stack diferente do portal de franqueados), backend escolhido como Supabase por velocidade e estabilidade para equipe remota.
