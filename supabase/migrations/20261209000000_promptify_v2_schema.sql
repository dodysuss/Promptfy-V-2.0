-- =============================================================================
-- Promptify 2.0 — Esquema inicial do banco (Supabase / Postgres 15+)
-- Substitui o MongoDB (coleções "prompts" e "folders" via Mongoose).
-- =============================================================================
-- Como aplicar:
--   * Supabase Dashboard > SQL Editor > cole este arquivo inteiro > Run
--   * ou, com a Supabase CLI:  supabase db push
--
-- Visão geral
--   profiles          perfil do usuário (1:1 com auth.users)
--   folders           pastas (aninháveis) compartilhadas por todos os tipos de item
--   categories        categorias do usuário
--   tags              tags do usuário
--   items             tabela base da biblioteca: prompt | skill | link
--   item_tags         N:N entre items e tags
--   prompts           dados específicos do prompt (1:1 com items): instruções,
--                     modo de composição (blocos ou markdown) e variáveis {{ }}
--   prompt_blocks     blocos tipados e ordenáveis (persona, tarefa, regras...)
--   prompt_versions   histórico (snapshots) de cada prompt
--   playground_runs   histórico de execuções do Playground IA (Gemini)
--   skills            dados específicos da skill (1:1 com items)
--   skill_files       arquivos extras de uma skill (scripts, referências)
--   links             dados específicos da URL útil (1:1 com items)
--
-- Regras gerais
--   * Toda linha pertence a um usuário (user_id = auth.uid()) e é protegida por RLS.
--   * FKs compostas (id, user_id) garantem que um item só aponte para pastas,
--     categorias, tags e blocos do MESMO usuário.
--   * FKs compostas (id, kind) garantem que um registro de "prompts" só exista
--     para um item do tipo 'prompt' (idem para skills e links).
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. Extensões
-- -----------------------------------------------------------------------------
create schema if not exists extensions;
create extension if not exists pg_trgm  with schema extensions;
create extension if not exists unaccent with schema extensions;

-- -----------------------------------------------------------------------------
-- 2. Tipos
-- -----------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_type where typname = 'item_kind' and typnamespace = 'public'::regnamespace) then
    create type public.item_kind as enum ('prompt', 'skill', 'link');
  end if;
  -- Mesmos tipos de bloco do BlockPromptBuilder.tsx
  if not exists (select 1 from pg_type where typname = 'prompt_block_type' and typnamespace = 'public'::regnamespace) then
    create type public.prompt_block_type as enum ('role', 'task', 'context', 'rules', 'input', 'output', 'examples', 'custom');
  end if;
  -- Modo de criação do CreatePromptModal.tsx
  if not exists (select 1 from pg_type where typname = 'prompt_composition' and typnamespace = 'public'::regnamespace) then
    create type public.prompt_composition as enum ('blocks', 'markdown');
  end if;
end$$;

-- -----------------------------------------------------------------------------
-- 3. Funções utilitárias
-- -----------------------------------------------------------------------------

-- unaccent() não é IMMUTABLE; este wrapper permite usá-lo em colunas geradas e índices.
create or replace function public.immutable_unaccent(p_text text)
returns text
language sql
immutable
parallel safe
strict
set search_path = ''
as $$
  select extensions.unaccent('extensions.unaccent'::regdictionary, p_text)
$$;

-- Atualiza updated_at automaticamente.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Extrai as variáveis de um texto, com as mesmas regras do PlaygroundModal.tsx:
-- {{ variavel }}, {variavel} ou [VARIAVEL]. Ordem de aparição, sem repetir.
create or replace function public.extract_prompt_variables(p_text text)
returns text[]
language sql
immutable
parallel safe
set search_path = ''
as $$
  select coalesce(array_agg(v order by first_pos), '{}')
  from (
    select v, min(ord) as first_pos
    from (
      select coalesce(m[1], m[2], m[3]) as v, ord
      from regexp_matches(
             coalesce(p_text, ''),
             '\{\{\s*([a-zA-Z0-9_]+)\s*\}\}|\{([a-zA-Z0-9_]+)\}|\[([A-Z0-9_]+)\]',
             'g'
           ) with ordinality as t(m, ord)
    ) x
    where v is not null and btrim(v) <> ''
    group by v
  ) y
$$;

-- -----------------------------------------------------------------------------
-- 4. Tabelas
-- -----------------------------------------------------------------------------

-- 4.1 Perfis -------------------------------------------------------------------
create table public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  display_name  text check (display_name is null or char_length(display_name) <= 120),
  avatar_url    text,
  locale        text not null default 'pt-BR',
  preferences   jsonb not null default '{}'::jsonb,   -- tema, ordenação padrão, etc.
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
comment on table public.profiles is 'Perfil do usuário (1:1 com auth.users). Criado automaticamente no cadastro.';

-- 4.2 Pastas -------------------------------------------------------------------
create table public.folders (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  parent_id   uuid,
  name        text not null check (char_length(btrim(name)) between 1 and 100),
  color       text check (color is null or color ~ '^#[0-9A-Fa-f]{6}$'),
  icon        text check (icon is null or char_length(icon) <= 50),
  position    integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint folders_id_user_key unique (id, user_id),
  constraint folders_parent_fk foreign key (parent_id, user_id)
    references public.folders (id, user_id) on delete cascade,
  constraint folders_not_self_parent check (parent_id is null or parent_id <> id)
);
comment on table public.folders is 'Pastas do usuário. parent_id permite subpastas (opcional). Valem para prompts, skills e links.';

-- Nome único (sem diferenciar maiúsculas) dentro da mesma pasta-pai.
create unique index folders_user_parent_name_uidx
  on public.folders (user_id, coalesce(parent_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(btrim(name)));
create index folders_parent_idx on public.folders (parent_id);

-- 4.3 Categorias ---------------------------------------------------------------
create table public.categories (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null check (char_length(btrim(name)) between 1 and 100),
  color       text check (color is null or color ~ '^#[0-9A-Fa-f]{6}$'),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint categories_id_user_key unique (id, user_id)
);
create unique index categories_user_name_uidx on public.categories (user_id, lower(btrim(name)));

-- 4.4 Tags ---------------------------------------------------------------------
create table public.tags (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null check (char_length(btrim(name)) between 1 and 60),
  color       text check (color is null or color ~ '^#[0-9A-Fa-f]{6}$'),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint tags_id_user_key unique (id, user_id)
);
create unique index tags_user_name_uidx on public.tags (user_id, lower(btrim(name)));

-- 4.5 Items (base da biblioteca) -----------------------------------------------
create table public.items (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind          public.item_kind not null,
  name          text not null check (char_length(btrim(name)) between 1 and 200),
  description   text not null default '' check (char_length(description) <= 2000),
  folder_id     uuid,
  category_id   uuid,
  is_favorite   boolean not null default false,
  is_pinned     boolean not null default false,
  archived_at   timestamptz,
  use_count     integer not null default 0 check (use_count >= 0),
  last_used_at  timestamptz,
  -- Texto extra para busca (blocos do prompt, conteúdo da skill, URL do link).
  -- Mantido por triggers; não escreva nele pela aplicação.
  search_text   text not null default '',
  -- Busca por palavra (full-text, português, sem acento).
  search_vector tsvector generated always as (
       setweight(to_tsvector('portuguese', public.immutable_unaccent(name)), 'A')
    || setweight(to_tsvector('portuguese', public.immutable_unaccent(description)), 'B')
    || setweight(to_tsvector('portuguese', public.immutable_unaccent(search_text)), 'C')
  ) stored,
  -- Busca por trecho (ILIKE '%...%'), igual à busca atual do app.
  search_blob   text generated always as (
    lower(public.immutable_unaccent(name || ' ' || description || ' ' || search_text))
  ) stored,
  legacy_id     text,          -- id original no lowdb (db.json), usado só na migração
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint items_id_user_key unique (id, user_id),
  constraint items_id_kind_key unique (id, kind),
  constraint items_folder_fk foreign key (folder_id, user_id)
    references public.folders (id, user_id) on delete set null (folder_id),
  constraint items_category_fk foreign key (category_id, user_id)
    references public.categories (id, user_id) on delete set null (category_id)
);
comment on table public.items is 'Tabela base da biblioteca. Cada prompt, skill ou link tem uma linha aqui + uma linha na tabela do seu tipo.';
comment on column public.items.search_text is 'Mantido por triggers (blocos, conteúdo da skill, URL). Não escrever pela aplicação.';

create index items_user_kind_updated_idx on public.items (user_id, kind, updated_at desc);
create index items_user_favorite_idx     on public.items (user_id, kind) where is_favorite;
create index items_user_pinned_idx       on public.items (user_id, kind) where is_pinned;
create index items_user_last_used_idx    on public.items (user_id, last_used_at desc nulls last);
create index items_folder_idx            on public.items (folder_id) where folder_id is not null;
create index items_category_idx          on public.items (category_id) where category_id is not null;
create index items_search_vector_idx     on public.items using gin (search_vector);
create index items_search_blob_trgm_idx  on public.items using gin (search_blob extensions.gin_trgm_ops);
create unique index items_user_legacy_uidx on public.items (user_id, legacy_id) where legacy_id is not null;

-- 4.6 Tags dos items (N:N) -----------------------------------------------------
create table public.item_tags (
  item_id     uuid not null,
  tag_id      uuid not null,
  user_id     uuid not null default auth.uid(),
  created_at  timestamptz not null default now(),
  primary key (item_id, tag_id),
  constraint item_tags_item_fk foreign key (item_id, user_id)
    references public.items (id, user_id) on delete cascade,
  constraint item_tags_tag_fk foreign key (tag_id, user_id)
    references public.tags (id, user_id) on delete cascade
);
create index item_tags_tag_idx  on public.item_tags (tag_id);
create index item_tags_user_idx on public.item_tags (user_id);

-- 4.7 Prompts ------------------------------------------------------------------
create table public.prompts (
  item_id        uuid primary key,
  kind           public.item_kind not null default 'prompt' check (kind = 'prompt'),
  user_id           uuid not null default auth.uid(),
  composition_mode  public.prompt_composition not null default 'blocks',
  -- Texto final do prompt (o campo "instructions" do MongoDB, o que é copiado).
  -- Modo 'blocks': montado por trigger a partir dos blocos ativos, no formato
  --   "### Título\nconteúdo", separados por linha em branco (compileBlocksToMarkdown).
  -- Modo 'markdown': escrito diretamente pelo usuário.
  instructions      text not null default '',
  -- Variáveis encontradas nas instruções ({{ x }}, {x}, [X]). Mantido por trigger.
  variables         text[] not null default '{}',
  target_model      text check (target_model is null or char_length(target_model) <= 100),
  constraint prompts_item_kind_fk foreign key (item_id, kind)
    references public.items (id, kind) on delete cascade,
  constraint prompts_item_user_fk foreign key (item_id, user_id)
    references public.items (id, user_id) on delete cascade,
  constraint prompts_item_user_key unique (item_id, user_id)
);
comment on column public.prompts.instructions is 'Texto final do prompt (o que é copiado e enviado ao Playground). No modo blocks é mantido por trigger.';
comment on column public.prompts.variables is 'Variáveis encontradas nas instruções. Mantido por trigger.';

-- 4.8 Blocos do prompt ---------------------------------------------------------
create table public.prompt_blocks (
  id          uuid primary key default gen_random_uuid(),
  prompt_id   uuid not null,
  user_id     uuid not null default auth.uid(),
  position    integer not null check (position >= 0),
  block_type  public.prompt_block_type not null default 'custom',
  title       text not null check (char_length(btrim(title)) between 1 and 120),
  content     text not null default '',
  enabled     boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint prompt_blocks_prompt_fk foreign key (prompt_id, user_id)
    references public.prompts (item_id, user_id) on delete cascade,
  -- DEFERRABLE permite reordenar blocos dentro de uma transação sem colisão.
  constraint prompt_blocks_position_key unique (prompt_id, position) deferrable initially deferred
);
create index prompt_blocks_user_idx on public.prompt_blocks (user_id);

-- 4.9 Versões do prompt --------------------------------------------------------
create table public.prompt_versions (
  id             uuid primary key default gen_random_uuid(),
  prompt_id      uuid not null,
  user_id        uuid not null default auth.uid(),
  version        integer not null check (version >= 1),
  name           text not null,
  description    text not null default '',
  composition_mode public.prompt_composition not null default 'blocks',
  blocks         jsonb not null default '[]'::jsonb,  -- [{id,type,title,content,enabled}]
  instructions   text not null default '',
  note           text,
  created_at     timestamptz not null default now(),
  constraint prompt_versions_prompt_fk foreign key (prompt_id, user_id)
    references public.prompts (item_id, user_id) on delete cascade,
  constraint prompt_versions_version_key unique (prompt_id, version)
);
create index prompt_versions_user_idx on public.prompt_versions (user_id);

-- 4.10 Skills ------------------------------------------------------------------
create table public.skills (
  item_id      uuid primary key,
  kind         public.item_kind not null default 'skill' check (kind = 'skill'),
  user_id      uuid not null default auth.uid(),
  content      text not null default '',             -- corpo principal (ex.: SKILL.md)
  source_url   text check (source_url is null or source_url ~* '^https?://'),
  version      text check (version is null or char_length(version) <= 50),
  metadata     jsonb not null default '{}'::jsonb,   -- frontmatter, plataforma, etc.
  updated_at   timestamptz not null default now(),
  constraint skills_item_kind_fk foreign key (item_id, kind)
    references public.items (id, kind) on delete cascade,
  constraint skills_item_user_fk foreign key (item_id, user_id)
    references public.items (id, user_id) on delete cascade,
  constraint skills_item_user_key unique (item_id, user_id)
);

create table public.skill_files (
  id          uuid primary key default gen_random_uuid(),
  skill_id    uuid not null,
  user_id     uuid not null default auth.uid(),
  path        text not null check (char_length(btrim(path)) between 1 and 255),
  content     text not null default '',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint skill_files_skill_fk foreign key (skill_id, user_id)
    references public.skills (item_id, user_id) on delete cascade,
  constraint skill_files_path_key unique (skill_id, path)
);
create index skill_files_user_idx on public.skill_files (user_id);

-- 4.11 Links (URLs úteis) ------------------------------------------------------
create table public.links (
  item_id            uuid primary key,
  kind               public.item_kind not null default 'link' check (kind = 'link'),
  user_id            uuid not null default auth.uid(),
  url                text not null check (url ~* '^https?://' and char_length(url) <= 2048),
  domain             text generated always as (lower(substring(url from '^[A-Za-z]+://(?:[^@/]*@)?([^/?#:]+)'))) stored,
  site_name          text,
  favicon_url        text,
  preview_image_url  text,
  last_checked_at    timestamptz,
  is_broken          boolean not null default false,
  updated_at         timestamptz not null default now(),
  constraint links_item_kind_fk foreign key (item_id, kind)
    references public.items (id, kind) on delete cascade,
  constraint links_item_user_fk foreign key (item_id, user_id)
    references public.items (id, user_id) on delete cascade
);
create unique index links_user_url_uidx on public.links (user_id, url);
create index links_user_domain_idx on public.links (user_id, domain);

-- 4.12 Execuções do Playground IA ---------------------------------------------
create table public.playground_runs (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null default auth.uid() references auth.users (id) on delete cascade,
  prompt_id           uuid,                       -- prompt de origem (opcional)
  model               text not null check (char_length(model) <= 100),
  temperature         numeric(3,2) check (temperature is null or temperature between 0 and 2),
  system_instruction  text,
  variable_values     jsonb not null default '{}'::jsonb,  -- {"nome_empresa": "ACME"}
  prompt_text         text not null,              -- texto já com as variáveis preenchidas
  response_text       text,
  error_message       text,
  execution_time_ms   integer check (execution_time_ms is null or execution_time_ms >= 0),
  created_at          timestamptz not null default now(),
  constraint playground_runs_prompt_fk foreign key (prompt_id, user_id)
    references public.items (id, user_id) on delete set null (prompt_id)
);
comment on table public.playground_runs is 'Histórico do Playground IA (hoje fica só na memória do navegador).';
create index playground_runs_user_created_idx on public.playground_runs (user_id, created_at desc);
create index playground_runs_prompt_idx on public.playground_runs (prompt_id, created_at desc) where prompt_id is not null;

-- -----------------------------------------------------------------------------
-- 5. Triggers
-- -----------------------------------------------------------------------------

-- 5.1 updated_at
create trigger profiles_set_updated_at      before update on public.profiles      for each row execute function public.set_updated_at();
create trigger folders_set_updated_at       before update on public.folders       for each row execute function public.set_updated_at();
create trigger categories_set_updated_at    before update on public.categories    for each row execute function public.set_updated_at();
create trigger tags_set_updated_at          before update on public.tags          for each row execute function public.set_updated_at();
create trigger items_set_updated_at         before update on public.items         for each row execute function public.set_updated_at();
create trigger prompt_blocks_set_updated_at before update on public.prompt_blocks for each row execute function public.set_updated_at();
create trigger skills_set_updated_at        before update on public.skills        for each row execute function public.set_updated_at();
create trigger skill_files_set_updated_at   before update on public.skill_files   for each row execute function public.set_updated_at();
create trigger links_set_updated_at         before update on public.links         for each row execute function public.set_updated_at();

-- 5.2 Perfil criado automaticamente no cadastro (Supabase Auth)
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name, avatar_url)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'name', new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 5.3 Impede ciclos de pastas (A dentro de B dentro de A)
create or replace function public.folders_prevent_cycle()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.parent_id is not null and exists (
    with recursive ancestors as (
      select f.id, f.parent_id from public.folders f where f.id = new.parent_id
      union all
      select f.id, f.parent_id from public.folders f join ancestors a on f.id = a.parent_id
    )
    select 1 from ancestors where id = new.id
  ) then
    raise exception 'Uma pasta não pode ficar dentro de si mesma ou de uma subpasta sua';
  end if;
  return new;
end;
$$;

create trigger folders_prevent_cycle
  before insert or update of parent_id on public.folders
  for each row execute function public.folders_prevent_cycle();

-- 5.4 Instruções, variáveis e texto de busca do prompt
-- Modo 'blocks': instruções = blocos ativos com conteúdo, "### Título\nconteúdo",
-- separados por linha em branco (igual ao compileBlocksToMarkdown do front).
create or replace function public.refresh_prompt_text(p_prompt_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_mode     public.prompt_composition;
  v_compiled text;
begin
  select composition_mode into v_mode from public.prompts where item_id = p_prompt_id;
  if v_mode is distinct from 'blocks' then
    return;
  end if;

  select coalesce(
           string_agg('### ' || btrim(b.title) || E'\n' || btrim(b.content), E'\n\n' order by b.position)
             filter (where b.enabled and btrim(b.content) <> ''),
           '')
    into v_compiled
    from public.prompt_blocks b
   where b.prompt_id = p_prompt_id;

  update public.prompts set instructions = v_compiled
   where item_id = p_prompt_id and instructions is distinct from v_compiled;

  perform public.refresh_prompt_search(p_prompt_id);
end;
$$;

-- Variáveis calculadas sempre que as instruções mudam
create or replace function public.prompts_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.variables := public.extract_prompt_variables(new.instructions);
  return new;
end;
$$;

create trigger prompts_before_write
  before insert or update of instructions on public.prompts
  for each row execute function public.prompts_before_write();

-- Texto de busca do item = instruções + blocos inativos (que não entram nas instruções)
create or replace function public.refresh_prompt_search(p_prompt_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_text text;
begin
  select concat_ws(' ', p.instructions,
           (select string_agg(b.title || ' ' || b.content, ' ' order by b.position)
              from public.prompt_blocks b
             where b.prompt_id = p.item_id and not b.enabled))
    into v_text
    from public.prompts p
   where p.item_id = p_prompt_id;

  update public.items set search_text = coalesce(v_text, '')
   where id = p_prompt_id and search_text is distinct from coalesce(v_text, '');
end;
$$;

create or replace function public.prompts_sync_search()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform public.refresh_prompt_search(new.item_id);
  return null;
end;
$$;

create trigger prompts_sync_search
  after insert or update of instructions on public.prompts
  for each row execute function public.prompts_sync_search();

create or replace function public.prompt_blocks_after_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op in ('INSERT', 'UPDATE') then
    perform public.refresh_prompt_text(new.prompt_id);
  end if;
  if tg_op in ('DELETE', 'UPDATE') and (tg_op = 'DELETE' or old.prompt_id <> new.prompt_id) then
    perform public.refresh_prompt_text(old.prompt_id);
  end if;
  return null;
end;
$$;

create trigger prompt_blocks_after_change
  after insert or update or delete on public.prompt_blocks
  for each row execute function public.prompt_blocks_after_change();

-- 5.5 Texto de busca das skills e links
create or replace function public.skills_sync_search()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  update public.items set search_text = new.content
   where id = new.item_id and search_text is distinct from new.content;
  return null;
end;
$$;

create trigger skills_sync_search
  after insert or update of content on public.skills
  for each row execute function public.skills_sync_search();

create or replace function public.links_sync_search()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_text text := concat_ws(' ', new.url, new.domain, new.site_name);
begin
  update public.items set search_text = v_text
   where id = new.item_id and search_text is distinct from v_text;
  return null;
end;
$$;

create trigger links_sync_search
  after insert or update of url, site_name on public.links
  for each row execute function public.links_sync_search();

-- 5.6 Alterar tags de um item atualiza o updated_at do item
create or replace function public.item_tags_touch_item()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  update public.items set updated_at = now()
   where id = coalesce(new.item_id, old.item_id);
  return null;
end;
$$;

create trigger item_tags_touch_item
  after insert or delete on public.item_tags
  for each row execute function public.item_tags_touch_item();

-- -----------------------------------------------------------------------------
-- 6. Row Level Security
-- -----------------------------------------------------------------------------
alter table public.profiles        enable row level security;
alter table public.folders         enable row level security;
alter table public.categories      enable row level security;
alter table public.tags            enable row level security;
alter table public.items           enable row level security;
alter table public.item_tags       enable row level security;
alter table public.prompts         enable row level security;
alter table public.prompt_blocks   enable row level security;
alter table public.prompt_versions enable row level security;
alter table public.skills          enable row level security;
alter table public.skill_files     enable row level security;
alter table public.links           enable row level security;
alter table public.playground_runs enable row level security;

-- Perfis: cada um vê e edita o próprio (a criação é feita pelo trigger).
create policy "profiles: ler o próprio"   on public.profiles for select to authenticated using ((select auth.uid()) = id);
create policy "profiles: editar o próprio" on public.profiles for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

-- Demais tabelas: dono = user_id. Uma política por operação, só para usuários logados.
do $$
declare
  t text;
begin
  foreach t in array array[
    'folders', 'categories', 'tags', 'items', 'item_tags', 'prompts',
    'prompt_blocks', 'prompt_versions', 'skills', 'skill_files', 'links',
    'playground_runs'
  ]
  loop
    execute format('create policy %I on public.%I for select to authenticated using ((select auth.uid()) = user_id)', t || ': ler os próprios', t);
    execute format('create policy %I on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)', t || ': criar os próprios', t);
    execute format('create policy %I on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t || ': editar os próprios', t);
    execute format('create policy %I on public.%I for delete to authenticated using ((select auth.uid()) = user_id)', t || ': apagar os próprios', t);
  end loop;
end$$;

-- Históricos não podem ser editados depois de gravados.
drop policy "prompt_versions: editar os próprios" on public.prompt_versions;
drop policy "playground_runs: editar os próprios" on public.playground_runs;

-- -----------------------------------------------------------------------------
-- 7. View de leitura compatível com o formato atual do app (tipo Prompt)
-- -----------------------------------------------------------------------------
create or replace view public.prompt_library
with (security_invoker = true)
as
select
  i.id,
  i.user_id,
  i.name,
  i.description,
  p.instructions,
  p.composition_mode,
  p.variables,
  coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', b.id, 'type', b.block_type, 'title', b.title, 'content', b.content, 'enabled', b.enabled
           ) order by b.position)
      from public.prompt_blocks b
     where b.prompt_id = i.id
  ), '[]'::jsonb) as blocks,
  i.folder_id,
  f.name as folder_name,
  i.category_id,
  c.name as category,
  coalesce((
    select array_agg(t.name order by lower(t.name))
      from public.item_tags it
      join public.tags t on t.id = it.tag_id
     where it.item_id = i.id
  ), '{}'::text[]) as tags,
  i.is_favorite,
  i.is_pinned,
  i.archived_at,
  i.use_count,
  i.last_used_at,
  i.created_at,
  i.updated_at
from public.items i
join public.prompts p on p.item_id = i.id
left join public.folders f on f.id = i.folder_id
left join public.categories c on c.id = i.category_id
where i.kind = 'prompt';

comment on view public.prompt_library is 'Prompts no mesmo formato do tipo Prompt do front-end (src/types.ts), mais blocks, variables e composition_mode.';

-- -----------------------------------------------------------------------------
-- 8. Funções RPC (chamadas pelo app com supabase.rpc). Todas rodam com as
--    permissões do usuário logado (SECURITY INVOKER), então a RLS vale.
-- -----------------------------------------------------------------------------

-- 8.1 Encontra ou cria pasta / categoria / tag pelo nome (sem diferenciar maiúsculas)
create or replace function public.ensure_folder(p_name text, p_parent_id uuid default null)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_name text := btrim(p_name);
  v_id   uuid;
begin
  if v_name is null or v_name = '' then
    return null;
  end if;

  select id into v_id from public.folders
   where user_id = auth.uid()
     and parent_id is not distinct from p_parent_id
     and lower(btrim(name)) = lower(v_name);

  if v_id is null then
    insert into public.folders (name, parent_id) values (v_name, p_parent_id)
    returning id into v_id;
  end if;
  return v_id;
end;
$$;

create or replace function public.ensure_category(p_name text)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_name text := btrim(p_name);
  v_id   uuid;
begin
  if v_name is null or v_name = '' then
    return null;
  end if;
  insert into public.categories (name) values (v_name)
  on conflict (user_id, lower(btrim(name))) do nothing
  returning id into v_id;
  if v_id is null then
    select id into v_id from public.categories
     where user_id = auth.uid() and lower(btrim(name)) = lower(v_name);
  end if;
  return v_id;
end;
$$;

create or replace function public.ensure_tag(p_name text)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_name text := btrim(p_name);
  v_id   uuid;
begin
  if v_name is null or v_name = '' then
    return null;
  end if;
  insert into public.tags (name) values (v_name)
  on conflict (user_id, lower(btrim(name))) do nothing
  returning id into v_id;
  if v_id is null then
    select id into v_id from public.tags
     where user_id = auth.uid() and lower(btrim(name)) = lower(v_name);
  end if;
  return v_id;
end;
$$;

-- 8.2 Define as tags de um item (substitui a lista inteira)
create or replace function public.set_item_tags(p_item_id uuid, p_tags text[])
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_tag_ids uuid[];
begin
  select coalesce(array_agg(distinct public.ensure_tag(t)) filter (where nullif(btrim(t), '') is not null), '{}')
    into v_tag_ids
    from unnest(coalesce(p_tags, '{}')) as t;

  delete from public.item_tags
   where item_id = p_item_id and not (tag_id = any (v_tag_ids));

  insert into public.item_tags (item_id, tag_id)
  select p_item_id, x from unnest(v_tag_ids) as x
  on conflict do nothing;
end;
$$;

-- 8.3 Cria ou atualiza um prompt inteiro numa única transação.
--     Substitui o POST /api/prompts (upsert) do servidor Express.
--     Parâmetros NULL = "não alterar" (no update). Para tirar pasta/categoria,
--     use p_clear_folder / p_clear_category.
--     Conteúdo, um dos dois:
--       p_blocks       -> modo 'blocks':   [{"id"?, "type"?, "title", "content", "enabled"?}, ...]
--       p_instructions -> modo 'markdown': texto livre (os blocos são apagados)
create or replace function public.save_prompt(
  p_id              uuid    default null,
  p_name            text    default null,
  p_description     text    default null,
  p_blocks          jsonb   default null,
  p_instructions    text    default null,
  p_folder_id       uuid    default null,
  p_folder_name     text    default null,
  p_clear_folder    boolean default false,
  p_category        text    default null,
  p_clear_category  boolean default false,
  p_tags            text[]  default null,
  p_is_favorite     boolean default null,
  p_create_version  boolean default true
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_id          uuid := p_id;
  v_is_new      boolean := p_id is null;
  v_folder_id   uuid;
  v_category_id uuid;
  v_block       jsonb;
  v_pos         integer := 0;
  v_keep_ids    uuid[] := '{}';
  v_block_id    uuid;
  v_type        public.prompt_block_type;
begin
  if auth.uid() is null then
    raise exception 'Não autenticado' using errcode = '28000';
  end if;

  if p_blocks is not null and p_instructions is not null then
    raise exception 'Envie blocos ou instruções em markdown, não os dois' using errcode = '22023';
  end if;

  -- Validação do conteúdo (mesma regra do CreatePromptModal: instruções não vazias)
  if p_blocks is not null then
    if jsonb_typeof(p_blocks) <> 'array' or not exists (
      select 1 from jsonb_array_elements(p_blocks) e
       where coalesce((e ->> 'enabled')::boolean, true)
         and btrim(coalesce(e ->> 'content', '')) <> ''
    ) then
      raise exception 'Preencha o conteúdo de pelo menos um bloco ativo' using errcode = '22023';
    end if;
  elsif p_instructions is not null then
    if btrim(p_instructions) = '' then
      raise exception 'Preencha as instruções do prompt' using errcode = '22023';
    end if;
  elsif v_is_new then
    raise exception 'Preencha as instruções do prompt' using errcode = '22023';
  end if;

  -- Pasta: id existente tem prioridade; senão, nome (cria se não existir)
  if p_folder_id is not null then
    select id into v_folder_id from public.folders where id = p_folder_id and user_id = auth.uid();
  end if;
  if v_folder_id is null and nullif(btrim(p_folder_name), '') is not null then
    v_folder_id := public.ensure_folder(p_folder_name);
  end if;

  if p_category is not null then
    v_category_id := public.ensure_category(p_category);
  end if;

  if v_is_new then
    if nullif(btrim(p_name), '') is null then
      raise exception 'Nome é obrigatório' using errcode = '22023';
    end if;

    insert into public.items (kind, name, description, folder_id, category_id, is_favorite)
    values ('prompt', btrim(p_name), btrim(coalesce(p_description, '')),
            v_folder_id, v_category_id, coalesce(p_is_favorite, false))
    returning id into v_id;

    insert into public.prompts (item_id, composition_mode)
    values (v_id, case when p_blocks is not null then 'blocks' else 'markdown' end::public.prompt_composition);
  else
    -- Snapshot do estado anterior antes de mudar conteúdo
    if p_create_version and (p_blocks is not null or p_instructions is not null or p_name is not null or p_description is not null) then
      perform public.create_prompt_version(v_id);
    end if;

    update public.items set
      name        = coalesce(btrim(nullif(btrim(p_name), '')), name),
      description = coalesce(btrim(p_description), description),
      folder_id   = case
                      when p_clear_folder then null
                      when v_folder_id is not null then v_folder_id
                      else folder_id
                    end,
      category_id = case
                      when p_clear_category then null
                      when v_category_id is not null then v_category_id
                      else category_id
                    end,
      is_favorite = coalesce(p_is_favorite, is_favorite)
    where id = v_id and kind = 'prompt';

    if not found then
      raise exception 'Prompt não encontrado' using errcode = 'P0002';
    end if;
  end if;

  -- Conteúdo em markdown: grava o texto e remove os blocos
  if p_instructions is not null then
    update public.prompts set composition_mode = 'markdown', instructions = p_instructions
     where item_id = v_id;
    delete from public.prompt_blocks where prompt_id = v_id;
  end if;

  -- Conteúdo em blocos: substitui a lista inteira, preservando ids conhecidos
  if p_blocks is not null then
    update public.prompts set composition_mode = 'blocks' where item_id = v_id;
    -- libera as posições para a reordenação (constraint é DEFERRABLE)
    update public.prompt_blocks set position = position + 100000 where prompt_id = v_id;

    for v_block in select value from jsonb_array_elements(p_blocks)
    loop
      v_block_id := null;
      if (v_block ->> 'id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
        v_block_id := (v_block ->> 'id')::uuid;
      end if;

      v_type := case
                  when (v_block ->> 'type') in ('role','task','context','rules','input','output','examples','custom')
                    then (v_block ->> 'type')::public.prompt_block_type
                  else 'custom'
                end;

      if v_block_id is not null and exists (
        select 1 from public.prompt_blocks where id = v_block_id and prompt_id = v_id
      ) then
        update public.prompt_blocks set
          position   = v_pos,
          block_type = v_type,
          title      = coalesce(nullif(btrim(v_block ->> 'title'), ''), 'Bloco ' || (v_pos + 1)),
          content    = coalesce(v_block ->> 'content', ''),
          enabled    = coalesce((v_block ->> 'enabled')::boolean, true)
        where id = v_block_id;
      else
        insert into public.prompt_blocks (prompt_id, position, block_type, title, content, enabled)
        values (
          v_id, v_pos, v_type,
          coalesce(nullif(btrim(v_block ->> 'title'), ''), 'Bloco ' || (v_pos + 1)),
          coalesce(v_block ->> 'content', ''),
          coalesce((v_block ->> 'enabled')::boolean, true)
        )
        returning id into v_block_id;
      end if;

      v_keep_ids := v_keep_ids || v_block_id;
      v_pos := v_pos + 1;
    end loop;

    delete from public.prompt_blocks where prompt_id = v_id and not (id = any (v_keep_ids));
    perform public.refresh_prompt_text(v_id);
  end if;

  if p_tags is not null then
    perform public.set_item_tags(v_id, p_tags);
  end if;

  return v_id;
end;
$$;

-- 8.4 Grava um snapshot da versão atual do prompt
create or replace function public.create_prompt_version(p_prompt_id uuid, p_note text default null)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_version integer;
begin
  select coalesce(max(version), 0) + 1 into v_version
    from public.prompt_versions where prompt_id = p_prompt_id;

  insert into public.prompt_versions (prompt_id, version, name, description, composition_mode, blocks, instructions, note)
  select l.id, v_version, l.name, l.description, l.composition_mode, l.blocks, l.instructions, p_note
    from public.prompt_library l
   where l.id = p_prompt_id;

  if not found then
    return null;
  end if;
  return v_version;
end;
$$;

-- 8.5 Restaura uma versão antiga (a versão atual vira um novo snapshot antes)
create or replace function public.restore_prompt_version(p_prompt_id uuid, p_version integer)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_row public.prompt_versions;
begin
  select * into v_row from public.prompt_versions
   where prompt_id = p_prompt_id and version = p_version;
  if not found then
    raise exception 'Versão não encontrada' using errcode = 'P0002';
  end if;

  if v_row.composition_mode = 'blocks' then
    return public.save_prompt(
      p_id          => p_prompt_id,
      p_name        => v_row.name,
      p_description => v_row.description,
      p_blocks      => v_row.blocks
    );
  end if;
  return public.save_prompt(
    p_id           => p_prompt_id,
    p_name         => v_row.name,
    p_description  => v_row.description,
    p_instructions => v_row.instructions
  );
end;
$$;

-- 8.6 Registra uso (ex.: ao clicar em "Copiar tudo" ou abrir um link)
create or replace function public.register_item_use(p_item_id uuid)
returns void
language sql
set search_path = ''
as $$
  update public.items
     set use_count = use_count + 1, last_used_at = now()
   where id = p_item_id;
$$;

-- 8.7 Busca na biblioteca (nome, descrição, blocos/conteúdo, categoria e tags),
--     sem diferenciar acentos nem maiúsculas.
create or replace function public.search_items(
  p_query  text,
  p_kind   public.item_kind default null,
  p_limit  integer default 50
)
returns setof public.items
language sql
stable
set search_path = ''
as $$
  with q as (
    select lower(public.immutable_unaccent(btrim(coalesce(p_query, '')))) as term
  )
  select i.*
    from public.items i, q
   where (p_kind is null or i.kind = p_kind)
     and i.archived_at is null
     and (
          q.term = ''
       or i.search_blob like '%' || q.term || '%'
       or i.search_vector @@ websearch_to_tsquery('portuguese', q.term)
       or exists (select 1 from public.categories c
                   where c.id = i.category_id
                     and lower(public.immutable_unaccent(c.name)) like '%' || q.term || '%')
       or exists (select 1 from public.item_tags it join public.tags t on t.id = it.tag_id
                   where it.item_id = i.id
                     and lower(public.immutable_unaccent(t.name)) like '%' || q.term || '%')
     )
   order by
     case when q.term = '' then 0
          else ts_rank(i.search_vector, websearch_to_tsquery('portuguese', q.term)) end desc,
     i.updated_at desc
   limit greatest(1, least(coalesce(p_limit, 50), 500));
$$;

-- Permissões das funções: só usuários logados
revoke execute on function public.ensure_folder(text, uuid)                        from public, anon;
revoke execute on function public.ensure_category(text)                            from public, anon;
revoke execute on function public.ensure_tag(text)                                 from public, anon;
revoke execute on function public.set_item_tags(uuid, text[])                      from public, anon;
revoke execute on function public.save_prompt(uuid, text, text, jsonb, text, uuid, text, boolean, text, boolean, text[], boolean, boolean) from public, anon;
revoke execute on function public.create_prompt_version(uuid, text)                from public, anon;
revoke execute on function public.restore_prompt_version(uuid, integer)            from public, anon;
revoke execute on function public.register_item_use(uuid)                          from public, anon;
revoke execute on function public.search_items(text, public.item_kind, integer)    from public, anon;
revoke execute on function public.handle_new_user()                                from public, anon, authenticated;

grant execute on function public.ensure_folder(text, uuid)                         to authenticated;
grant execute on function public.ensure_category(text)                             to authenticated;
grant execute on function public.ensure_tag(text)                                  to authenticated;
grant execute on function public.set_item_tags(uuid, text[])                       to authenticated;
grant execute on function public.save_prompt(uuid, text, text, jsonb, text, uuid, text, boolean, text, boolean, text[], boolean, boolean) to authenticated;
grant execute on function public.create_prompt_version(uuid, text)                 to authenticated;
grant execute on function public.restore_prompt_version(uuid, integer)             to authenticated;
grant execute on function public.register_item_use(uuid)                           to authenticated;
grant execute on function public.search_items(text, public.item_kind, integer)     to authenticated;

-- Visitantes anônimos não acessam nenhuma tabela/view (a RLS já bloquearia; isto é reforço).
revoke all on all tables in schema public from anon;

commit;
