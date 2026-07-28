import React from 'react';
import { cn } from '../lib/utils';
import { 
  User, 
  Target, 
  FileText, 
  AlertTriangle, 
  Inbox, 
  Box, 
  Lightbulb, 
  Plus, 
  Trash2, 
  ChevronUp, 
  ChevronDown, 
  Eye, 
  EyeOff, 
  Sparkles,
  Braces
} from 'lucide-react';

export type BlockType = 
  | 'role' 
  | 'task' 
  | 'context' 
  | 'rules' 
  | 'input' 
  | 'output' 
  | 'examples' 
  | 'custom';

export interface PromptBlock {
  id: string;
  type: BlockType;
  title: string;
  content: string;
  enabled: boolean;
}

export const BLOCK_PRESETS: Record<BlockType, { label: string; icon: any; color: string; bgColor: string; defaultTitle: string; defaultPlaceholder: string }> = {
  role: {
    label: 'Persona / Papel',
    icon: User,
    color: 'text-[#0f612d]',
    bgColor: 'bg-[#a6f5b1]/30 border-[#0f612d]/30',
    defaultTitle: '🎭 Persona / Papel do Agente',
    defaultPlaceholder: 'Ex: Atue como um especialista sênior em Marketing B2B e Redação de Copys...',
  },
  task: {
    label: 'Objetivo / Tarefa',
    icon: Target,
    color: 'text-[#0052a3]',
    bgColor: 'bg-[#cbe6ff]/40 border-[#0052a3]/30',
    defaultTitle: '🎯 Objetivo Principal',
    defaultPlaceholder: 'Ex: Escreva um e-mail de vendas frio altamente conversível para o tomador de decisão...',
  },
  context: {
    label: 'Contexto & Fundo',
    icon: FileText,
    color: 'text-[#5f5a7b]',
    bgColor: 'bg-[#dfd8fe]/40 border-[#5f5a7b]/30',
    defaultTitle: '📋 Contexto da Situação',
    defaultPlaceholder: 'Ex: Nossa empresa fornece software de automação financeira para PMEs da área da saúde...',
  },
  rules: {
    label: 'Restrições & Regras',
    icon: AlertTriangle,
    color: 'text-[#ba1a1a]',
    bgColor: 'bg-[#ffdad6]/50 border-[#ba1a1a]/30',
    defaultTitle: '⚠️ Restrições e Regras Negativas',
    defaultPlaceholder: 'Ex: - Não use jargões ultrapassados ou clichês;\n- Limite a resposta a 250 palavras;\n- Mantenha tom empático.',
  },
  input: {
    label: 'Variáveis / Entradas',
    icon: Inbox,
    color: 'text-[#7d5200]',
    bgColor: 'bg-[#ffdea8]/50 border-[#7d5200]/30',
    defaultTitle: '📥 Dados de Entrada & Parâmetros',
    defaultPlaceholder: 'Ex: Nome do cliente: {{ nome_cliente }}\nProduto: {{ produto }}\nDesconto: {{ porcentagem_desconto }}%',
  },
  output: {
    label: 'Formato de Saída',
    icon: Box,
    color: 'text-[#006a6a]',
    bgColor: 'bg-[#9cf0f0]/40 border-[#006a6a]/30',
    defaultTitle: '📦 Formato de Saída Esperado',
    defaultPlaceholder: 'Ex: Retorne o resultado formatado em Markdown com títulos h3 e marcadores claros.',
  },
  examples: {
    label: 'Exemplos (Few-Shot)',
    icon: Lightbulb,
    color: 'text-[#626200]',
    bgColor: 'bg-[#e9e578]/30 border-[#626200]/30',
    defaultTitle: '💡 Exemplos de Entrada e Saída',
    defaultPlaceholder: 'Ex:\n[Exemplo 1]\nEntrada: "Aumentar vendas em 20%"\nSaída: "Estratégia focada em retenção de clientes VIP..."',
  },
  custom: {
    label: 'Bloco Personalizado',
    icon: Sparkles,
    color: 'text-[#1b1c19]',
    bgColor: 'bg-[#f5f4ef] border-[#bfc9bd]/60',
    defaultTitle: '✨ Seção Adicional',
    defaultPlaceholder: 'Insira aqui qualquer instrução complementar...',
  }
};

interface BlockPromptBuilderProps {
  blocks: PromptBlock[];
  onChangeBlocks: (blocks: PromptBlock[]) => void;
}

export function BlockPromptBuilder({ blocks, onChangeBlocks }: BlockPromptBuilderProps) {

  const handleAddBlock = (type: BlockType) => {
    const preset = BLOCK_PRESETS[type];
    const newBlock: PromptBlock = {
      id: 'block_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
      type,
      title: preset.defaultTitle,
      content: '',
      enabled: true,
    };
    onChangeBlocks([...blocks, newBlock]);
  };

  const handleUpdateBlock = (id: string, updates: Partial<PromptBlock>) => {
    onChangeBlocks(blocks.map(b => b.id === id ? { ...b, ...updates } : b));
  };

  const handleDeleteBlock = (id: string) => {
    onChangeBlocks(blocks.filter(b => b.id !== id));
  };

  const handleMoveBlock = (index: number, direction: 'up' | 'down') => {
    if (direction === 'up' && index === 0) return;
    if (direction === 'down' && index === blocks.length - 1) return;
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    const newBlocks = [...blocks];
    const temp = newBlocks[index];
    newBlocks[index] = newBlocks[targetIndex];
    newBlocks[targetIndex] = temp;
    onChangeBlocks(newBlocks);
  };

  const handleInsertVariable = (id: string) => {
    const varName = prompt('Digite o nome da variável (ex: nome_empresa):');
    if (!varName) return;
    const sanitized = varName.trim().toLowerCase().replace(/\s+/g, '_');
    const block = blocks.find(b => b.id === id);
    if (block) {
      handleUpdateBlock(id, {
        content: block.content ? `${block.content} {{ ${sanitized} }}` : `{{ ${sanitized} }}`
      });
    }
  };

  return (
    <div className="space-y-4">
      {/* Selector bar to add new blocks */}
      <div className="bg-[#faf9f4] border border-[#bfc9bd]/60 rounded-2xl p-4">
        <p className="text-xs font-bold uppercase tracking-wider text-[#1b1c19] mb-3 flex items-center gap-1.5">
          <Plus size={15} className="text-[#0f612d]" /> Adicionar Bloco Estruturado
        </p>
        <div className="flex flex-wrap gap-2">
          {(Object.keys(BLOCK_PRESETS) as BlockType[]).map((type) => {
            const preset = BLOCK_PRESETS[type];
            const Icon = preset.icon;
            return (
              <button
                key={type}
                type="button"
                onClick={() => handleAddBlock(type)}
                className={cn(
                  "flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold transition-all border shadow-2xs hover:scale-[1.02] active:scale-95 cursor-pointer",
                  preset.bgColor,
                  preset.color
                )}
              >
                <Icon size={14} />
                <span>{preset.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* List of active blocks */}
      {blocks.length === 0 ? (
        <div className="text-center py-8 px-4 bg-[#faf9f4] rounded-2xl border border-dashed border-[#bfc9bd]/80">
          <Sparkles className="mx-auto text-[#0f612d] mb-2" size={28} />
          <p className="text-sm font-bold text-[#1b1c19]">Nenhum bloco adicionado ainda</p>
          <p className="text-xs text-[#707a6f] mt-1 max-w-sm mx-auto">
            Clique nos botões acima para adicionar componentes ao seu prompt (Persona, Objetivo, Regras, Formato, etc).
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {blocks.map((block, index) => {
            const preset = BLOCK_PRESETS[block.type] || BLOCK_PRESETS.custom;
            const Icon = preset.icon;

            return (
              <div
                key={block.id}
                className={cn(
                  "rounded-2xl border transition-all duration-200 overflow-hidden bg-white shadow-2xs",
                  block.enabled ? "border-[#bfc9bd]/70" : "border-[#efeee9] opacity-60 bg-[#faf9f4]"
                )}
              >
                {/* Block Header */}
                <div className={cn("px-4 py-2.5 flex items-center justify-between border-b border-[#efeee9]", preset.bgColor)}>
                  <div className="flex items-center gap-2.5 flex-1 min-w-0 pr-2">
                    <Icon size={16} className={preset.color} />
                    <input
                      type="text"
                      value={block.title}
                      onChange={(e) => handleUpdateBlock(block.id, { title: e.target.value })}
                      className="bg-transparent text-xs font-extrabold text-[#1b1c19] focus:outline-none focus:bg-white/80 px-2 py-1 rounded-md w-full"
                      placeholder="Título do Bloco"
                    />
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {/* Add variable helper */}
                    <button
                      type="button"
                      onClick={() => handleInsertVariable(block.id)}
                      className="p-1.5 text-[#0f612d] hover:bg-white/80 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer"
                      title="Inserir Variável {{ nome }}"
                    >
                      <Braces size={13} />
                      <span className="hidden sm:inline">+ Variável</span>
                    </button>

                    {/* Enable / Disable toggle */}
                    <button
                      type="button"
                      onClick={() => handleUpdateBlock(block.id, { enabled: !block.enabled })}
                      className="p-1.5 text-[#707a6f] hover:text-[#1b1c19] hover:bg-white/80 rounded-lg transition-all cursor-pointer"
                      title={block.enabled ? "Desativar bloco" : "Ativar bloco"}
                    >
                      {block.enabled ? <Eye size={15} /> : <EyeOff size={15} />}
                    </button>

                    {/* Move Up */}
                    <button
                      type="button"
                      disabled={index === 0}
                      onClick={() => handleMoveBlock(index, 'up')}
                      className="p-1.5 text-[#707a6f] hover:text-[#1b1c19] hover:bg-white/80 disabled:opacity-30 rounded-lg transition-all cursor-pointer"
                      title="Mover para cima"
                    >
                      <ChevronUp size={15} />
                    </button>

                    {/* Move Down */}
                    <button
                      type="button"
                      disabled={index === blocks.length - 1}
                      onClick={() => handleMoveBlock(index, 'down')}
                      className="p-1.5 text-[#707a6f] hover:text-[#1b1c19] hover:bg-white/80 disabled:opacity-30 rounded-lg transition-all cursor-pointer"
                      title="Mover para baixo"
                    >
                      <ChevronDown size={15} />
                    </button>

                    {/* Delete */}
                    <button
                      type="button"
                      onClick={() => handleDeleteBlock(block.id)}
                      className="p-1.5 text-[#ba1a1a] hover:bg-[#ffdad6] rounded-lg transition-all cursor-pointer ml-1"
                      title="Excluir bloco"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>

                {/* Block Content Body */}
                <div className="p-3.5">
                  <textarea
                    rows={3}
                    value={block.content}
                    onChange={(e) => handleUpdateBlock(block.id, { content: e.target.value })}
                    placeholder={preset.defaultPlaceholder}
                    className="w-full bg-[#faf9f4] border border-[#bfc9bd]/40 rounded-xl p-3 text-xs font-mono text-[#1b1c19] placeholder:text-[#707a6f]/50 focus:bg-white focus:ring-2 focus:ring-[#0f612d]/30 focus:border-[#0f612d] transition-all outline-none resize-y"
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// Utility function to convert array of blocks into structured Markdown text
export function compileBlocksToMarkdown(blocks: PromptBlock[]): string {
  return blocks
    .filter(b => b.enabled && b.content.trim() !== '')
    .map(b => {
      const title = b.title.trim();
      return `### ${title}\n${b.content.trim()}`;
    })
    .join('\n\n');
}

// Utility function to parse Markdown text back into blocks if possible
export function parseMarkdownToBlocks(text: string): PromptBlock[] {
  if (!text.trim()) return [];

  const sections = text.split(/(?=^###\s+)/m);
  const blocks: PromptBlock[] = [];

  sections.forEach((sec, idx) => {
    const trimmed = sec.trim();
    if (!trimmed) return;

    if (trimmed.startsWith('###')) {
      const lines = trimmed.split('\n');
      const title = lines[0].replace(/^###\s*/, '').trim();
      const content = lines.slice(1).join('\n').trim();

      // Guess block type based on title keywords
      let type: BlockType = 'custom';
      const lower = title.toLowerCase();
      if (lower.includes('persona') || lower.includes('papel') || lower.includes('role')) type = 'role';
      else if (lower.includes('objetivo') || lower.includes('tarefa') || lower.includes('task')) type = 'task';
      else if (lower.includes('contexto') || lower.includes('fundo') || lower.includes('background')) type = 'context';
      else if (lower.includes('regra') || lower.includes('restriç') || lower.includes('constraint')) type = 'rules';
      else if (lower.includes('variáv') || lower.includes('entrada') || lower.includes('dado')) type = 'input';
      else if (lower.includes('saída') || lower.includes('formato') || lower.includes('output')) type = 'output';
      else if (lower.includes('exemplo') || lower.includes('few-shot')) type = 'examples';

      blocks.push({
        id: 'block_' + idx + '_' + Date.now(),
        type,
        title,
        content,
        enabled: true,
      });
    } else {
      blocks.push({
        id: 'block_' + idx + '_' + Date.now(),
        type: 'custom',
        title: '✨ Instruções',
        content: trimmed,
        enabled: true,
      });
    }
  });

  return blocks;
}
