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
