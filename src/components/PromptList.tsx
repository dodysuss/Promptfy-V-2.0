import React from 'react';
import { cn } from '../lib/utils';
import type { Prompt, Folder, ViewMode } from '../types';
import { formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Copy, Star, Folder as FolderIcon, Sparkles } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { registerUse } from '../lib/promptService';

interface PromptListProps {
  loading?: boolean;
  prompts: Prompt[];
  folders: Folder[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  viewMode: ViewMode;
  activeFilterId: string | null;
}

export function PromptList({ 
  loading = false,
  prompts, 
  folders, 
  selectedId, 
  onSelect,
  viewMode,
  activeFilterId
}: PromptListProps) {

  let title = "Todos os Prompts";
  if (viewMode === 'favorites') title = "Favoritos";
  if (viewMode === 'uncategorized') title = "Sem Categoria";
  if (viewMode === 'folder') {
     title = folders.find(f => f.id === activeFilterId)?.name || "Pasta";
  }
  if (viewMode === 'tag') {
     title = `Tag: ${activeFilterId}`;
  }

  const handleCopy = (e: React.MouseEvent, id: string, text: string) => {
    e.stopPropagation();
    navigator.clipboard.writeText(text);
    void registerUse(id);
    toast.success('Prompt copiado para a área de transferência!');
  };

  return (
    <section className={cn(
      "w-full lg:w-[42%] xl:w-[36%] flex flex-col border-r border-[#bfc9bd]/60 bg-[#faf9f4] overflow-hidden transition-all duration-300 shrink-0",
      selectedId ? "hidden lg:flex" : "flex"
    )}>
      {/* Header section */}
      <div className="pt-4 pb-3 px-5 md:px-6 shrink-0 border-b border-[#bfc9bd]/30 flex items-center justify-between">
        <div>
          <h2 className="text-xl font-extrabold text-[#1b1c19] tracking-tight">{title}</h2>
          <p className="text-xs font-medium text-[#707a6f] mt-0.5">
            {prompts.length} {prompts.length === 1 ? 'prompt disponível' : 'prompts disponíveis'}
          </p>
        </div>
      </div>

      {/* Cards Scrollable Feed */}
      <div className="flex-1 overflow-y-auto px-4 md:px-5 py-4 space-y-3 custom-scrollbar">
        {loading ? (
           <div className="py-16 text-center text-xs font-medium text-[#707a6f]">Carregando sua biblioteca...</div>
        ) : prompts.length === 0 ? (
           <div className="py-16 px-6 text-center text-[#707a6f] flex flex-col items-center justify-center my-auto rounded-3xl border border-dashed border-[#bfc9bd] bg-white/50">
             <div className="w-14 h-14 bg-[#efeee9] rounded-2xl flex items-center justify-center mb-3.5 shadow-xs">
                <Sparkles className="text-[#0f612d]" size={24} />
             </div>
             <p className="font-bold text-[#1b1c19] text-base">Nenhum prompt encontrado</p>
             <p className="text-xs text-[#707a6f] mt-1 max-w-xs">Crie um novo prompt ou altere seus filtros de busca.</p>
           </div>
        ) : (
          prompts.map(prompt => {
            const isSelected = selectedId === prompt.id;
            const folder = folders.find(f => f.id === prompt.folder_id);

            return (
              <div 
                key={prompt.id}
                onClick={() => onSelect(prompt.id)}
                className={cn(
                  "rounded-2xl p-4 transition-all duration-200 cursor-pointer group relative border",
                  isSelected 
                    ? "bg-white border-[#0f612d] shadow-md ring-1 ring-[#0f612d]/20" 
                    : "bg-white/80 border-[#bfc9bd]/50 hover:border-[#0f612d]/40 hover:bg-white hover:shadow-sm"
                )}
              >
                {/* Actions overlay */}
                <div className={cn(
                  "absolute top-3.5 right-3.5 flex items-center gap-1 transition-opacity",
                  isSelected ? "opacity-100" : "opacity-0 group-hover:opacity-100"
                )}>
                  <button 
                    onClick={(e) => handleCopy(e, prompt.id, prompt.instructions)}
                    className="p-1.5 text-[#707a6f] hover:text-[#0f612d] hover:bg-[#a6f5b1]/40 rounded-lg transition-colors cursor-pointer" 
                    title="Copiar prompt"
                  >
                    <Copy size={16} />
                  </button>
                </div>

                {/* Badges row */}
                <div className="flex flex-wrap items-center gap-1.5 mb-2.5 pr-12">
                  {folder && (
                    <span className="inline-flex items-center gap-1 bg-[#dfd8fe] text-[#625d7d] text-[10px] font-bold px-2 py-0.5 rounded-md uppercase tracking-wider">
                      <FolderIcon size={10} />
                      {folder.name}
                    </span>
                  )}
                  {prompt.tags.slice(0, 3).map(tag => (
                    <span key={tag} className="bg-[#bdefc5] text-[#00210d] text-[10px] font-bold px-2 py-0.5 rounded-md uppercase tracking-wider">
                      #{tag}
                    </span>
                  ))}
                </div>

                <h3 className="text-base font-bold mb-1.5 pr-8 leading-snug text-[#1b1c19] line-clamp-2">
                  {prompt.name}
                </h3>
                
                <p className="text-xs text-[#404940] line-clamp-2 mb-3 leading-relaxed min-h-[36px]">
                  {prompt.description || "Sem descrição curta informada."}
                </p>

                <div className="flex items-center justify-between text-[11px] font-medium text-[#707a6f] pt-1 border-t border-[#efeee9]">
                  <span>
                    {formatDistanceToNow(new Date(prompt.updated_at), { addSuffix: true, locale: ptBR })}
                  </span>
                  {prompt.is_favorite && (
                     <Star size={14} className="text-[#0f612d] fill-[#0f612d]" />
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}

