import { createClient } from '@supabase/supabase-js';
import type { Prompt, Folder } from '../types';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase = isSupabaseConfigured 
  ? createClient(supabaseUrl, supabaseAnonKey) 
  : null;

// ==========================================
// DEFAULT SEED PROMPTS (2 Prompt Cards)
// ==========================================

const MOCK_FOLDERS: Folder[] = [
  { id: 'f1', user_id: 'mock-user', name: 'Marketing', created_at: new Date().toISOString() },
  { id: 'f2', user_id: 'mock-user', name: 'Desenvolvimento', created_at: new Date().toISOString() },
];

const MOCK_PROMPTS: Prompt[] = [
  {
    id: 'p1',
    user_id: 'mock-user',
    name: 'Brand Ambassador Program Design',
    description: 'Framework abrangente para lançamento de programa de embaixadores B2B SaaS e defensores de marca.',
    instructions: `### 🎭 Persona / Papel do Agente
Atue como um Especialista Sênior em Marketing de Comunidade com ampla experiência no setor B2B SaaS.

### 🎯 Objetivo Principal
Crie uma proposta detalhada para um novo Programa de Embaixadores de Marca para a empresa {{ nome_empresa }}, atuante no nicho de {{ nicho_empresa }}.

### ⚠️ Restrições e Regras Negativas
- Mantenha tom profissional, estratégico e altamente orientado a dados.
- Limite as sugestões de incentivos a modelos escaláveis de baixo custo inicial.

### 📦 Formato de Saída Esperado
Estruture em Markdown com os tópicos:
1. **Objetivos SMART** (3 a 5 objetivos claros)
2. **Perfil do Embaixador Ideal (ICP)**
3. **Estrutura de Incentivos & Gamificação**
4. **Métricas de Sucesso (KPIs de ROI)**
5. **Cronograma Go-To-Market de 4 semanas**`,
    folder_id: 'f1',
    category: 'Marketing',
    tags: ['Gemini', 'B2B'],
    is_favorite: true,
    created_at: new Date(Date.now() - 86400000 * 2).toISOString(),
    updated_at: new Date(Date.now() - 86400000 * 2).toISOString(),
  },
  {
    id: 'p2',
    user_id: 'mock-user',
    name: 'Analista de Código & Review Refactoring',
    description: 'Especialista em auditoria de código TypeScript, arquitetura limpa, segurança e otimização de performance.',
    instructions: `### 🎭 Persona / Papel do Agente
Atue como um Engenheiro de Software Staff / Arquiteto de Soluções TypeScript especialista em Clean Code.

### 🎯 Objetivo Principal
Analise o trecho de código abaixo e proponha um refactoring focado em legibilidade, desacoplamento e performance.

### 📥 Dados de Entrada & Parâmetros
Linguagem: {{ linguagem }}
Código para análise:
\`\`\`
{{ codigo_fonte }}
\`\`\`

### 📦 Formato de Saída Esperado
Forneça:
1. **Diagnóstico de Debitos Técnicos** (Pontos de atenção)
2. **Código Refatorado** (Completo e pronto para produção)
3. **Explicação das Mudanças Arquiteturais**`,
    folder_id: 'f2',
    category: 'Desenvolvimento',
    tags: ['TypeScript', 'CodeReview'],
    is_favorite: false,
    created_at: new Date(Date.now() - 86400000 * 1).toISOString(),
    updated_at: new Date(Date.now() - 86400000 * 1).toISOString(),
  }
];

// In-memory + localStorage store for fallback mode
const STORAGE_PROMPTS_KEY = 'promptify_prompts_v2';
const STORAGE_FOLDERS_KEY = 'promptify_folders_v2';

const loadStoredPrompts = (): Prompt[] => {
  try {
    const saved = localStorage.getItem(STORAGE_PROMPTS_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
    return MOCK_PROMPTS;
  } catch {
    return MOCK_PROMPTS;
  }
};

const loadStoredFolders = (): Folder[] => {
  try {
    const saved = localStorage.getItem(STORAGE_FOLDERS_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
    return MOCK_FOLDERS;
  } catch {
    return MOCK_FOLDERS;
  }
};


export const localStore = {
  prompts: loadStoredPrompts(),
  folders: loadStoredFolders(),
  
  persist: () => {
    try {
      localStorage.setItem(STORAGE_PROMPTS_KEY, JSON.stringify(localStore.prompts));
      localStorage.setItem(STORAGE_FOLDERS_KEY, JSON.stringify(localStore.folders));
    } catch {
      // Ignore storage errors
    }
  },

  getPrompts: () => [...localStore.prompts].sort((a,b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()),
  getFolders: () => [...localStore.folders],
  
  savePrompt: (prompt: Partial<Prompt> & { name: string; instructions: string }) => {
    const isNew = !prompt.id;
    const now = new Date().toISOString();
    let result: Prompt | undefined;

    if (isNew) {
      const newPrompt: Prompt = {
        ...prompt,
        id: 'p_' + Math.random().toString(36).substr(2, 9),
        user_id: 'mock-user',
        created_at: now,
        updated_at: now,
        description: prompt.description || null,
        folder_id: prompt.folder_id || null,
        category: prompt.category || null,
        tags: prompt.tags || [],
        is_favorite: prompt.is_favorite || false,
        name: prompt.name,
        instructions: prompt.instructions
      };
      localStore.prompts.push(newPrompt);
      result = newPrompt;
    } else {
      const idx = localStore.prompts.findIndex(p => p.id === prompt.id);
      if (idx > -1) {
        localStore.prompts[idx] = { 
          ...localStore.prompts[idx], 
          ...prompt, 
          updated_at: now 
        };
        result = localStore.prompts[idx];
      }
    }
    localStore.persist();
    return result;
  },
  
  deletePrompt: (id: string) => {
    localStore.prompts = localStore.prompts.filter(p => p.id !== id);
    localStore.persist();
  },
  
  toggleFavorite: (id: string) => {
    const p = localStore.prompts.find(p => p.id === id);
    if (p) {
      p.is_favorite = !p.is_favorite;
      localStore.persist();
    }
  },

  createFolder: (name: string) => {
    const newFolder: Folder = {
      id: 'f_' + Math.random().toString(36).substr(2, 9),
      user_id: 'mock-user',
      name,
      created_at: new Date().toISOString()
    };
    localStore.folders.push(newFolder);
    localStore.persist();
    return newFolder;
  }
};
