# Promptify 2.0

Gerenciador de prompts de IA com construtor em blocos, pastas, tags, favoritos, editor Markdown e Playground com o Gemini.

## Stack

| Camada | Tecnologia |
| --- | --- |
| Front-end | React 19 + Vite + Tailwind CSS 4 |
| Servidor | Express (`server.ts` local, `api/index.ts` na Vercel), só para o Playground (Gemini) |
| Banco de dados | [Supabase](https://supabase.com/) (Postgres com Row Level Security) |
| Login | Supabase Auth (e-mail e senha) |
| IA | Google Gemini (`@google/genai`) |

O navegador fala direto com o Supabase. Cada usuário só lê e altera os próprios dados, porque todas as tabelas têm Row Level Security.

## Rodando localmente

**Pré-requisitos:** Node.js 20+ e um projeto no Supabase (ou Docker para rodar o Supabase local).

1. Instale as dependências: `npm install`
2. Crie o banco: no Supabase, abra **SQL Editor**, cole o arquivo [`supabase/migrations/20261209000000_promptify_v2_schema.sql`](supabase/migrations/20261209000000_promptify_v2_schema.sql) e clique em **Run** (ou use `npx supabase db push`).
3. Copie `.env.example` para `.env` e preencha `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` e `GEMINI_API_KEY`.
4. Rode o app: `npm run dev` e abra [http://localhost:3000](http://localhost:3000).

### Supabase local (opcional)

Com Docker instalado, `npx supabase start` sobe Postgres, Auth e API na sua máquina e já aplica a migração. Use a `API_URL` e a `PUBLISHABLE_KEY` que o comando imprime no `.env`. Os e-mails de confirmação ficam em [http://127.0.0.1:54324](http://127.0.0.1:54324).

## Banco de dados

O esquema completo está em [`supabase/migrations`](supabase/migrations):

- `items` é a base da biblioteca (prompt, skill ou link), com pasta, categoria, tags, favorito e busca.
- `prompts`, `prompt_blocks` e `prompt_versions` guardam o prompt, os blocos do construtor (inclusive os desativados) e o histórico de edições.
- `playground_runs` guarda o histórico de execuções do Playground.
- `folders`, `categories`, `tags`, `item_tags`, `skills`, `skill_files`, `links` e `profiles` completam o modelo.
- A view `prompt_library` devolve os prompts no formato do tipo `Prompt` de `src/types.ts`, e a função `save_prompt` cria ou atualiza um prompt inteiro numa transação.

## Publicação (Vercel)

Configure em **Environment Variables**: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` e `GEMINI_API_KEY`. No Supabase, em **Authentication > URL Configuration**, coloque a URL do app em *Site URL* e em *Redirect URLs*, para o link de confirmação de cadastro funcionar.
