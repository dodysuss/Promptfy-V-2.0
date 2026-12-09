import type { Folder, PlaygroundRun, Prompt, StoredPromptBlock } from '../types';
import { supabase } from './supabase';

const PROMPT_COLUMNS =
  'id, user_id, name, description, instructions, composition_mode, variables, blocks, folder_id, category, tags, is_favorite, created_at, updated_at';
const FOLDER_COLUMNS = 'id, user_id, name, created_at';

export class ServiceError extends Error {}

function fail(error: { message: string } | null, fallback: string): never {
  throw new ServiceError(error?.message || fallback);
}

type PromptRow = Omit<Prompt, 'blocks' | 'tags' | 'variables'> & {
  blocks: StoredPromptBlock[] | null;
  tags: string[] | null;
  variables: string[] | null;
};

function toPrompt(row: PromptRow): Prompt {
  return {
    ...row,
    blocks: row.blocks ?? [],
    tags: row.tags ?? [],
    variables: row.variables ?? [],
  };
}

export async function fetchPrompts(): Promise<Prompt[]> {
  const { data, error } = await supabase
    .from('prompt_library')
    .select(PROMPT_COLUMNS)
    .is('archived_at', null)
    .order('updated_at', { ascending: false });
  if (error) fail(error, 'Erro ao carregar prompts');
  return (data as PromptRow[]).map(toPrompt);
}

export async function fetchPrompt(id: string): Promise<Prompt> {
  const { data, error } = await supabase
    .from('prompt_library')
    .select(PROMPT_COLUMNS)
    .eq('id', id)
    .single();
  if (error) fail(error, 'Prompt não encontrado');
  return toPrompt(data as PromptRow);
}

export async function fetchFolders(): Promise<Folder[]> {
  const { data, error } = await supabase.from('folders').select(FOLDER_COLUMNS);
  if (error) fail(error, 'Erro ao carregar pastas');
  return (data as Folder[]).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}

export async function createFolder(name: string): Promise<Folder> {
  const { data: id, error } = await supabase.rpc('ensure_folder', { p_name: name.trim() });
  if (error) fail(error, 'Erro ao criar pasta');
  const { data, error: readError } = await supabase
    .from('folders')
    .select(FOLDER_COLUMNS)
    .eq('id', id as string)
    .single();
  if (readError) fail(readError, 'Erro ao ler pasta');
  return data as Folder;
}

export interface SavePromptInput {
  id?: string;
  name: string;
  description?: string | null;
  composition_mode: 'blocks' | 'markdown';
  blocks?: StoredPromptBlock[];
  instructions?: string;
  /** id da pasta, '' para nenhuma, ou 'NEW_FOLDER' junto com new_folder_name */
  folder_id?: string | null;
  new_folder_name?: string;
  category?: string | null;
  tags?: string[];
  is_favorite?: boolean;
}

/** Cria ou atualiza um prompt inteiro (função save_prompt do banco). */
export async function savePrompt(input: SavePromptInput): Promise<Prompt> {
  const isNewFolder = input.folder_id === 'NEW_FOLDER';
  const folderName = isNewFolder ? input.new_folder_name?.trim() || null : null;
  const folderId = !isNewFolder && input.folder_id ? input.folder_id : null;

  const { data: id, error } = await supabase.rpc('save_prompt', {
    p_id: input.id ?? null,
    p_name: input.name.trim(),
    p_description: (input.description ?? '').trim(),
    p_blocks:
      input.composition_mode === 'blocks'
        ? (input.blocks ?? []).map((b) => ({
            id: b.id,
            type: b.type,
            title: b.title,
            content: b.content,
            enabled: b.enabled,
          }))
        : null,
    p_instructions: input.composition_mode === 'markdown' ? input.instructions ?? '' : null,
    p_folder_id: folderId,
    p_folder_name: folderName,
    p_clear_folder: !folderId && !folderName,
    p_category: input.category?.trim() || null,
    p_clear_category: !input.category?.trim(),
    p_tags: input.tags ?? [],
    p_is_favorite: input.is_favorite ?? false,
  });
  if (error) fail(error, 'Erro ao salvar prompt');
  return fetchPrompt(id as string);
}

export async function deletePrompt(id: string): Promise<void> {
  const { error } = await supabase.from('items').delete().eq('id', id).eq('kind', 'prompt');
  if (error) fail(error, 'Erro ao apagar prompt');
}

export async function setFavorite(id: string, isFavorite: boolean): Promise<void> {
  const { error } = await supabase.from('items').update({ is_favorite: isFavorite }).eq('id', id);
  if (error) fail(error, 'Erro ao atualizar favorito');
}

/** Conta um uso do prompt (cópia ou execução no Playground). Falhas são ignoradas. */
export async function registerUse(id: string): Promise<void> {
  await supabase.rpc('register_item_use', { p_item_id: id });
}

export async function fetchPlaygroundRuns(promptId: string | null, limit = 20): Promise<PlaygroundRun[]> {
  let query = supabase
    .from('playground_runs')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);
  query = promptId ? query.eq('prompt_id', promptId) : query.is('prompt_id', null);
  const { data, error } = await query;
  if (error) fail(error, 'Erro ao carregar histórico');
  return data as PlaygroundRun[];
}

export async function savePlaygroundRun(
  run: Omit<PlaygroundRun, 'id' | 'created_at'>
): Promise<PlaygroundRun> {
  const { data, error } = await supabase.from('playground_runs').insert(run).select('*').single();
  if (error) fail(error, 'Erro ao salvar execução');
  return data as PlaygroundRun;
}
