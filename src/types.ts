export type PromptBlockType =
  | 'role'
  | 'task'
  | 'context'
  | 'rules'
  | 'input'
  | 'output'
  | 'examples'
  | 'custom';

export interface StoredPromptBlock {
  id: string;
  type: PromptBlockType;
  title: string;
  content: string;
  enabled: boolean;
}

export type CompositionMode = 'blocks' | 'markdown';

export interface Prompt {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  instructions: string;
  folder_id: string | null;
  category: string | null; // Often folder acts as category, but kept per spec
  tags: string[];
  is_favorite: boolean;
  created_at: string;
  updated_at: string;
  /** Blocos do construtor (inclusive os desativados). Vazio no modo markdown. */
  blocks: StoredPromptBlock[];
  composition_mode: CompositionMode;
  /** Variáveis encontradas nas instruções ({{ x }}, {x}, [X]), calculadas pelo banco. */
  variables: string[];
}

export interface PlaygroundRun {
  id: string;
  prompt_id: string | null;
  model: string;
  temperature: number | null;
  system_instruction: string | null;
  variable_values: Record<string, string>;
  prompt_text: string;
  response_text: string | null;
  error_message: string | null;
  execution_time_ms: number | null;
  created_at: string;
}

export interface Folder {
  id: string;
  user_id: string;
  name: string;
  created_at: string;
}

// Internal app state types
export type ViewMode = 'all' | 'favorites' | 'uncategorized' | 'folder' | 'tag';

export interface AppState {
  prompts: Prompt[];
  folders: Folder[];
  viewMode: ViewMode;
  activeFilterId: string | null; // folder_id or tag string
  searchQuery: string;
}
