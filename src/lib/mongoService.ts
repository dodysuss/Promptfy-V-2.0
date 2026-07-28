import type { Prompt, Folder } from '../types';
import { localStore } from './supabase';

export interface MongoStatus {
  configured: boolean;
  connected: boolean;
  message?: string;
}

export async function checkMongoStatus(): Promise<MongoStatus> {
  try {
    const res = await fetch('/api/mongodb/status');
    if (!res.ok) return { configured: false, connected: false, message: 'API indisponível' };
    const data = await res.json();
    return data;
  } catch {
    return { configured: false, connected: false, message: 'Servidor offline ou sem conexão' };
  }
}

export async function fetchPromptsMongo(): Promise<Prompt[]> {
  try {
    const status = await checkMongoStatus();
    if (status.connected) {
      const res = await fetch('/api/prompts');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data) && data.length > 0) {
          return data;
        }
      }
    }
  } catch (err) {
    console.warn('Fallback para localStore:', err);
  }
  return localStore.getPrompts();
}

export async function savePromptMongo(prompt: Partial<Prompt> & { name: string; instructions: string }): Promise<Prompt | null> {
  // Always save locally first for instant UX
  const localSaved = localStore.savePrompt(prompt);

  try {
    const status = await checkMongoStatus();
    if (status.connected) {
      const res = await fetch('/api/prompts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(localSaved || prompt),
      });
      if (res.ok) {
        return await res.json();
      }
    }
  } catch (err) {
    console.warn('Erro ao salvar no MongoDB:', err);
  }

  return localSaved || null;
}

export async function deletePromptMongo(id: string): Promise<boolean> {
  localStore.deletePrompt(id);

  try {
    const status = await checkMongoStatus();
    if (status.connected) {
      await fetch(`/api/prompts/${id}`, { method: 'DELETE' });
    }
  } catch (err) {
    console.warn('Erro ao deletar no MongoDB:', err);
  }

  return true;
}
