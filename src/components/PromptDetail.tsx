import React from 'react';
import { cn } from '../lib/utils';
import type { Prompt, Folder } from '../types';
import Markdown from 'react-markdown';
import { Copy, Edit2, Trash2, Star, Folder as FolderIcon, ChevronLeft, Sparkles, Tag as TagIcon, Play } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { registerUse } from '../lib/promptService';

interface PromptDetailProps {
  prompt: Prompt | null;
  folder: Folder | undefined;
  onEdit: () => void;
  onDelete: () => void;
  onToggleFavorite: () => void;
  onClose: () => void;
  onOpenPlayground?: () => void;
}

export function PromptDetail({ 
  prompt, 
  folder, 
  onEdit, 
  onDelete, 
  onToggleFavorite,
  onClose,
  onOpenPlayground
}: PromptDetailProps) {

  if (!prompt) {
    return (
      <section className="hidden lg:flex flex-1 flex-col bg-white overflow-hidden lg:m-4 lg:rounded-3xl lg:border lg:border-[#bfc9bd]/60 items-center justify-center text-[#707a6f]">
         <div className="text-center max-w-md p-8">
            <div className="w-20 h-20 bg-[#f5f4ef] rounded-3xl mx-auto flex items-center justify-center mb-6 shadow-xs border border-[#bfc9bd]/40">
               <Sparkles size={36} className="text-[#0f612d]" />
            </div>
            <h3 className="text-2xl font-extrabold text-[#1b1c19] mb-2 tracking-tight">Selecione um Prompt</h3>
            <p className="text-sm text-[#404940] leading-relaxed">
              Escolha um prompt na lista lateral para visualizar suas instruções detalhadas, editar, testar no Playground ou copiar o template.
            </p>
         </div>
      </section>
    );
  }

  const handleCopy = () => {
    navigator.clipboard.writeText(prompt.instructions);
    void registerUse(prompt.id);
    toast.success('Prompt copiado para a área de transferência!');
  };

  return (
    <section className={cn(
      "flex-1 flex flex-col bg-white overflow-hidden lg:m-4 lg:rounded-3xl lg:border lg:border-[#bfc9bd]/60 shadow-sm",
      !prompt ? "hidden lg:flex" : "flex absolute lg:relative z-20 inset-0 lg:inset-auto"
    )}>
      {/* Top Action Bar */}
      <div className="px-6 py-4 border-b border-[#bfc9bd]/40 flex justify-between items-center bg-[#faf9f4] shrink-0">
        <div className="flex items-center gap-3">
          <button 
            onClick={onClose}
            className="lg:hidden text-[#707a6f] hover:text-[#1b1c19] hover:bg-[#e9e8e3] p-1.5 rounded-full transition-colors cursor-pointer"
            title="Voltar à lista"
          >
             <ChevronLeft size={22} />
          </button>
          <span className="text-xs font-bold text-[#707a6f] uppercase tracking-wider hidden sm:inline-block">Visualizando Prompt</span>
        </div>
        
        <div className="flex items-center gap-2">
          {onOpenPlayground && (
            <button 
              onClick={onOpenPlayground}
              className="flex items-center gap-2 px-3.5 py-2 text-xs font-bold text-white bg-[#0f612d] hover:bg-[#005323] rounded-xl transition-all shadow-2xs active:scale-95 cursor-pointer"
            >
              <Play size={15} className="fill-white" />
              <span>Testar no Playground</span>
            </button>
          )}

          <button 
             onClick={onEdit}
             className="flex items-center gap-2 px-3.5 py-2 text-xs font-bold text-[#404940] hover:text-[#1b1c19] hover:bg-[#e9e8e3] rounded-xl transition-all cursor-pointer"
          >
            <Edit2 size={16} />
            <span className="hidden sm:inline">Editar</span>
          </button>

          <button 
            onClick={() => {
              if (window.confirm('Tem certeza que deseja deletar este prompt?')) {
                onDelete();
              }
            }}
            className="flex items-center gap-2 px-3.5 py-2 text-xs font-bold text-[#ba1a1a] hover:bg-[#ffdad6]/60 rounded-xl transition-all cursor-pointer"
          >
            <Trash2 size={16} />
            <span className="hidden sm:inline">Deletar</span>
          </button>
        </div>
      </div>

      {/* Main Detail Scroll Area */}
      <div className="flex-1 overflow-y-auto px-6 md:px-10 py-8 custom-scrollbar max-w-4xl mx-auto w-full space-y-8">
        
        {/* Header Title & Badges */}
        <div className="relative border-b border-[#efeee9] pb-6">
          <div className="absolute top-0 right-0">
            <button 
              onClick={onToggleFavorite}
              className={cn(
                "p-2 rounded-full transition-all cursor-pointer",
                prompt.is_favorite 
                  ? "text-[#0f612d] bg-[#a6f5b1]/30 hover:bg-[#a6f5b1]/50" 
                  : "text-[#707a6f] hover:text-[#0f612d] hover:bg-[#efeee9]"
              )}
              title={prompt.is_favorite ? "Remover dos Favoritos" : "Favoritar"}
            >
              <Star size={24} className={prompt.is_favorite ? "fill-[#0f612d]" : ""} />
            </button>
          </div>
          
          <h1 className="text-3xl md:text-4xl font-extrabold text-[#1b1c19] mb-4 leading-tight pr-14 tracking-tight">
            {prompt.name}
          </h1>
          
          <div className="flex flex-wrap items-center gap-2 mb-4">
            {folder && (
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#5f5a7b] bg-[#dfd8fe] px-3 py-1 rounded-lg uppercase tracking-wider">
                <FolderIcon size={14} />
                <span>{folder.name}</span>
              </div>
            )}
            
            {prompt.tags.map(tag => (
              <span key={tag} className="flex items-center gap-1 bg-[#bdefc5] text-[#00210d] text-xs font-bold px-3 py-1 rounded-lg uppercase tracking-wider">
                <TagIcon size={12} />
                {tag}
              </span>
            ))}
          </div>
          
          {prompt.description && (
             <p className="text-base text-[#404940] leading-relaxed font-normal">
               {prompt.description}
             </p>
          )}
        </div>

        {/* Prompt Template Code Box */}
        <div className="bg-[#faf9f4] border border-[#bfc9bd]/60 rounded-2xl overflow-hidden shadow-xs">
          <div className="px-5 py-3 border-b border-[#bfc9bd]/40 flex justify-between items-center bg-[#f5f4ef] flex-wrap gap-2">
            <span className="text-[11px] font-bold text-[#707a6f] uppercase tracking-wider">Template de Instrução</span>
            
            <div className="flex items-center gap-2">
              {onOpenPlayground && (
                <button
                  onClick={onOpenPlayground}
                  className="flex items-center gap-1.5 text-xs font-bold text-[#0f612d] bg-[#a6f5b1]/40 hover:bg-[#a6f5b1]/60 px-3.5 py-2 rounded-xl transition-all cursor-pointer"
                >
                  <Play size={14} className="fill-[#0f612d]" />
                  <span>Testar no Playground</span>
                </button>
              )}

              <button 
                onClick={handleCopy}
                className="flex items-center gap-2 text-xs font-bold text-[#ffffff] bg-[#0f612d] hover:bg-[#005323] px-4 py-2 rounded-xl transition-all shadow-xs active:scale-95 cursor-pointer"
              >
                  <Copy size={15} />
                  <span>Copiar Prompt</span>
              </button>
            </div>
          </div>
          
          <div className="p-6 bg-white">
            <div className="text-sm font-sans text-[#1b1c19] leading-relaxed overflow-x-auto">
               <Markdown 
                 components={{
                   h1: ({node, ...props}) => <h1 className="text-2xl font-bold mt-5 mb-3 text-[#1b1c19]" {...props} />,
                   h2: ({node, ...props}) => <h2 className="text-xl font-bold mt-4 mb-2 text-[#1b1c19]" {...props} />,
                   h3: ({node, ...props}) => <h3 className="text-lg font-bold mt-3 mb-1.5 text-[#1b1c19]" {...props} />,
                   p: ({node, ...props}) => <p className="mb-4 leading-relaxed text-[#1b1c19]" {...props} />,
                   ul: ({node, ...props}) => <ul className="list-disc pl-6 mb-4 space-y-1 text-[#1b1c19]" {...props} />,
                   ol: ({node, ...props}) => <ol className="list-decimal pl-6 mb-4 space-y-1 text-[#1b1c19]" {...props} />,
                   li: ({node, ...props}) => <li className="mb-1" {...props} />,
                   code: ({node, ...props}) => <code className="bg-[#efeee9] text-[#0f612d] px-2 py-0.5 rounded-md text-xs font-mono font-semibold" {...props} />,
                   pre: ({node, ...props}) => <pre className="bg-[#1b1c19] text-[#b9ffc1] p-4 rounded-xl mb-4 overflow-x-auto text-xs font-mono leading-relaxed" {...props} />,
                   strong: ({node, ...props}) => <strong className="font-bold text-[#1b1c19]" {...props} />
                 }}
               >
                 {prompt.instructions}
               </Markdown>
            </div>
          </div>
        </div>

      </div>
    </section>
  );
}
