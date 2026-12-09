import React, { useState, useEffect, useRef } from 'react';
import type { Prompt, Folder } from '../types';
import type { SavePromptInput } from '../lib/promptService';
import { PlusCircle, X, Tag, Code, Heading, List, Save, Image as ImageIcon, Link2, Quote, Blocks, FileText } from 'lucide-react';
import Markdown from 'react-markdown';
import { cn } from '../lib/utils';
import { toast } from 'react-hot-toast';
import { 
  BlockPromptBuilder, 
  PromptBlock, 
  compileBlocksToMarkdown, 
  parseMarkdownToBlocks 
} from './BlockPromptBuilder';

interface CreatePromptModalProps {
  onClose: () => void;
  onSave: (data: SavePromptInput) => Promise<boolean> | void;
  folders: Folder[];
  allTags: string[];
  initialData?: Prompt;
}

export function CreatePromptModal({ 
  onClose, 
  onSave, 
  folders, 
  allTags,
  initialData 
}: CreatePromptModalProps) {
  
  const [name, setName] = useState(initialData?.name || '');
  const [description, setDescription] = useState(initialData?.description || '');
  const [instructions, setInstructions] = useState(initialData?.instructions || '');
  
  const [folderId, setFolderId] = useState(initialData?.folder_id || '');
  const [newFolderName, setNewFolderName] = useState('');
  
  const [tags, setTags] = useState<string[]>(initialData?.tags || []);
  const [tagInput, setTagInput] = useState('');

  const [isFavorite, setIsFavorite] = useState(initialData?.is_favorite || false);
  
  // Creation mode: 'blocks' or 'markdown' (vem do banco ao editar)
  const [compositionMode, setCompositionMode] = useState<'blocks' | 'markdown'>(
    initialData?.composition_mode ?? 'blocks'
  );
  const [isSaving, setIsSaving] = useState(false);
  const [editorTab, setEditorTab] = useState<'write' | 'preview'>('write');
  
  // Blocks state
  const [blocks, setBlocks] = useState<PromptBlock[]>(() => {
    // Blocos salvos no banco (inclui os desativados)
    if (initialData?.blocks && initialData.blocks.length > 0) {
      return initialData.blocks.map(b => ({ ...b }));
    }
    if (initialData?.instructions) {
      const parsed = parseMarkdownToBlocks(initialData.instructions);
      if (parsed.length > 0) return parsed;
    }
    // Default blocks for new prompt
    return [
      {
        id: 'b_1',
        type: 'role',
        title: '🎭 Persona / Papel do Agente',
        content: 'Atue como um especialista sênior em [Sua Área].',
        enabled: true,
      },
      {
        id: 'b_2',
        type: 'task',
        title: '🎯 Objetivo Principal',
        content: 'Sua tarefa é {{ tarefa_principal }} seguindo os melhores padrões.',
        enabled: true,
      }
    ];
  });

  const inputRef = useRef<HTMLInputElement>(null);
  const editorRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (inputRef.current) {
       inputRef.current.focus();
    }
  }, []);

  // Sync blocks to instructions whenever blocks change in 'blocks' mode
  const handleBlocksChange = (newBlocks: PromptBlock[]) => {
    setBlocks(newBlocks);
    if (compositionMode === 'blocks') {
      const compiled = compileBlocksToMarkdown(newBlocks);
      setInstructions(compiled);
    }
  };

  // When switching modes, sync state
  const handleSwitchCompositionMode = (mode: 'blocks' | 'markdown') => {
    if (mode === 'blocks') {
      // Parse current markdown text to blocks if available
      if (instructions.trim()) {
        const parsed = parseMarkdownToBlocks(instructions);
        if (parsed.length > 0) {
          setBlocks(parsed);
        }
      }
    } else {
      // Compile blocks to markdown text
      const compiled = compileBlocksToMarkdown(blocks);
      if (compiled.trim()) {
        setInstructions(compiled);
      }
    }
    setCompositionMode(mode);
  };

  const handleAddTag = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      const newTag = tagInput.trim().toLowerCase();
      if (newTag && !tags.includes(newTag)) {
        setTags([...tags, newTag]);
      }
      setTagInput('');
    }
  };

  const removeTag = (tagToRemove: string) => {
    setTags(tags.filter(t => t !== tagToRemove));
  };

  const handleSave = async () => {
    let finalInstructions = instructions;
    if (compositionMode === 'blocks') {
      finalInstructions = compileBlocksToMarkdown(blocks);
    }

    if (!name.trim() || !finalInstructions.trim()) {
      toast.error('Por favor, preencha o nome e as instruções do prompt.');
      return;
    }

    if (folderId === 'NEW_FOLDER' && !newFolderName.trim()) {
      toast.error('Informe o nome da nova pasta.');
      return;
    }

    if (isSaving) return;
    setIsSaving(true);
    try {
      await onSave({
        id: initialData?.id,
        name,
        description,
        composition_mode: compositionMode,
        blocks: compositionMode === 'blocks' ? blocks : undefined,
        instructions: compositionMode === 'markdown' ? finalInstructions : undefined,
        folder_id: folderId,
        new_folder_name: newFolderName,
        tags,
        is_favorite: isFavorite,
        category: initialData?.category ?? null,
      });
    } finally {
      setIsSaving(false);
    }
  };

  const insertMarkdown = (prefix: string, suffix = '', defaultText = '') => {
    const textarea = editorRef.current;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const text = textarea.value;
    const selectedText = text.substring(start, end) || defaultText;

    const newText = text.substring(0, start) + prefix + selectedText + suffix + text.substring(end);
    setInstructions(newText);

    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(start + prefix.length, start + prefix.length + selectedText.length);
    }, 0);
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#1b1c19]/60 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 animate-in fade-in duration-200">
      {/* Modal Container */}
      <div className="bg-white w-full max-w-4xl rounded-3xl border border-[#bfc9bd]/60 shadow-2xl flex flex-col max-h-[92vh] overflow-hidden animate-in zoom-in-95 duration-200">
        
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#efeee9] bg-[#faf9f4] shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#a6f5b1] text-[#00210a] flex items-center justify-center font-bold shadow-xs">
              <PlusCircle size={22} className="stroke-[2.5]" />
            </div>
            <div>
              <h2 className="text-xl font-extrabold text-[#1b1c19] tracking-tight">
                 {initialData ? 'Editar Prompt' : 'Novo Prompt'}
              </h2>
              <p className="text-xs font-medium text-[#707a6f]">
                 {initialData ? 'Atualize os dados e a estrutura em blocos do seu prompt.' : 'Cadastre um novo template reutilizável no seu repositório.'}
              </p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="text-[#707a6f] hover:text-[#1b1c19] hover:bg-[#e9e8e3] transition-all p-2 rounded-full cursor-pointer"
            type="button"
          >
            <X size={20} />
          </button>
        </div>

        {/* Modal Body (Scrollable) */}
        <div className="p-6 overflow-y-auto flex-1 flex flex-col gap-5 bg-white custom-scrollbar">
          
          {/* Nome do Prompt */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[#1b1c19] mb-1.5" htmlFor="promptName">
              Nome do Prompt <span className="text-[#ba1a1a]">*</span>
            </label>
            <input 
              ref={inputRef}
              id="promptName" 
              type="text" 
              value={name}
              onChange={e => setName(e.target.value)}
              className="w-full bg-[#faf9f4] border border-[#bfc9bd]/60 rounded-xl px-4 py-3 text-sm font-semibold text-[#1b1c19] placeholder:text-[#707a6f]/60 focus:ring-2 focus:ring-[#0f612d]/30 focus:border-[#0f612d] focus:bg-white transition-all outline-none" 
              placeholder="Ex: Analista de Dados Sênior — Refatoração Python" 
            />
          </div>

          {/* Descrição Curta */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[#1b1c19] mb-1.5" htmlFor="shortDesc">Descrição Curta</label>
            <input 
              id="shortDesc" 
              type="text" 
              value={description}
              onChange={e => setDescription(e.target.value)}
              className="w-full bg-[#faf9f4] border border-[#bfc9bd]/60 rounded-xl px-4 py-3 text-sm text-[#1b1c19] placeholder:text-[#707a6f]/60 focus:ring-2 focus:ring-[#0f612d]/30 focus:border-[#0f612d] focus:bg-white transition-all outline-none" 
              placeholder="Resumo rápido sobre a utilidade e objetivo deste prompt." 
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Pasta */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#1b1c19] mb-1.5" htmlFor="folderSelect">Pasta</label>
              <select 
                id="folderSelect" 
                value={folderId}
                onChange={e => setFolderId(e.target.value)}
                className="w-full bg-[#faf9f4] border border-[#bfc9bd]/60 rounded-xl px-4 py-3 text-sm font-medium text-[#1b1c19] focus:ring-2 focus:ring-[#0f612d]/30 focus:border-[#0f612d] focus:bg-white transition-all outline-none cursor-pointer"
              >
                <option value="">Sem pasta selecionada</option>
                {folders.map(f => (
                  <option key={f.id} value={f.id}>{f.name}</option>
                ))}
                <option value="NEW_FOLDER">+ Criar nova pasta...</option>
              </select>
              
              {/* Conditional Input for New Folder */}
              {folderId === 'NEW_FOLDER' && (
                <div className="mt-2.5 animate-in slide-in-from-top-2 duration-200">
                  <input
                    type="text"
                    value={newFolderName}
                    onChange={e => setNewFolderName(e.target.value)}
                    placeholder="Digite o nome da nova pasta"
                    className="w-full bg-[#f5f4ef] border border-[#0f612d] rounded-xl px-4 py-2.5 text-sm text-[#1b1c19] outline-none font-semibold"
                  />
                </div>
              )}
            </div>

            {/* Tags */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#1b1c19] mb-1.5" htmlFor="tagsInput">Tags</label>
              <div className="relative">
                <Tag className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#707a6f]" size={16} />
                <input 
                  id="tagsInput" 
                  type="text" 
                  value={tagInput}
                  onChange={e => setTagInput(e.target.value)}
                  onKeyDown={handleAddTag}
                  className="w-full bg-[#faf9f4] border border-[#bfc9bd]/60 rounded-xl pl-10 pr-4 py-3 text-sm text-[#1b1c19] placeholder:text-[#707a6f]/60 focus:ring-2 focus:ring-[#0f612d]/30 focus:border-[#0f612d] focus:bg-white transition-all outline-none" 
                  placeholder="Pressione Enter para adicionar tag" 
                />
              </div>
              
              <div className="flex flex-wrap gap-1.5 mt-2.5">
                {tags.map(tag => (
                  <span 
                     key={tag} 
                     className="inline-flex items-center gap-1.5 bg-[#bdefc5] text-[#00210d] px-2.5 py-1 rounded-lg text-xs font-bold uppercase tracking-wider"
                  >
                    #{tag} 
                    <button type="button" onClick={() => removeTag(tag)} className="hover:text-[#ba1a1a] focus:outline-none cursor-pointer">
                       <X size={13} />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Prompt Composition Section with Mode Selector */}
          <div className="flex flex-col space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#efeee9] pb-2">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#1b1c19]">
                  Instruções do Prompt <span className="text-[#ba1a1a]">*</span>
                </label>
                <p className="text-[11px] text-[#707a6f]">
                  Crie em blocos estruturados ou escreva livremente em Markdown.
                </p>
              </div>

              {/* Composition Mode Selector */}
              <div className="flex bg-[#f5f4ef] p-1 rounded-xl border border-[#bfc9bd]/40 shrink-0">
                <button
                  type="button"
                  onClick={() => handleSwitchCompositionMode('blocks')}
                  className={cn(
                    "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer",
                    compositionMode === 'blocks'
                      ? "bg-[#0f612d] text-white shadow-2xs"
                      : "text-[#707a6f] hover:text-[#1b1c19]"
                  )}
                >
                  <Blocks size={14} />
                  <span>Escrever em Blocos</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchCompositionMode('markdown')}
                  className={cn(
                    "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer",
                    compositionMode === 'markdown'
                      ? "bg-[#0f612d] text-white shadow-2xs"
                      : "text-[#707a6f] hover:text-[#1b1c19]"
                  )}
                >
                  <FileText size={14} />
                  <span>Editor Livre (Markdown)</span>
                </button>
              </div>
            </div>

            {/* Mode 1: Block Builder */}
            {compositionMode === 'blocks' ? (
              <BlockPromptBuilder 
                blocks={blocks}
                onChangeBlocks={handleBlocksChange}
              />
            ) : (
              /* Mode 2: Markdown / Free Text Editor */
              <div className="flex flex-col flex-1 border border-[#bfc9bd]/60 rounded-2xl overflow-hidden focus-within:ring-2 focus-within:ring-[#0f612d]/30 focus-within:border-[#0f612d] transition-all bg-white shadow-xs">
                
                {/* Editor Tabs */}
                <div className="flex items-center border-b border-[#efeee9] bg-[#faf9f4] px-2 shrink-0">
                  <button 
                    type="button" 
                    onClick={() => setEditorTab('write')} 
                    className={cn("px-4 py-2.5 text-xs font-bold uppercase tracking-wider border-b-2 transition-colors cursor-pointer", editorTab === 'write' ? "border-[#0f612d] text-[#0f612d]" : "border-transparent text-[#707a6f] hover:text-[#1b1c19]")}
                  >
                    Escrever
                  </button>
                  <button 
                    type="button" 
                    onClick={() => setEditorTab('preview')} 
                    className={cn("px-4 py-2.5 text-xs font-bold uppercase tracking-wider border-b-2 transition-colors cursor-pointer", editorTab === 'preview' ? "border-[#0f612d] text-[#0f612d]" : "border-transparent text-[#707a6f] hover:text-[#1b1c19]")}
                  >
                    Visualizar
                  </button>
                </div>

                {/* Toolbar */}
                {editorTab === 'write' && (
                  <div className="bg-[#f5f4ef] border-b border-[#bfc9bd]/40 px-3 py-1.5 flex items-center gap-1 shrink-0 flex-wrap">
                    <button type="button" onClick={() => insertMarkdown('**', '**', 'negrito')} className="p-1.5 text-[#404940] hover:text-[#1b1c19] hover:bg-[#e9e8e3] rounded-lg transition-colors font-extrabold text-xs w-7 text-center cursor-pointer" title="Negrito">B</button>
                    <button type="button" onClick={() => insertMarkdown('*', '*', 'itálico')} className="p-1.5 text-[#404940] hover:text-[#1b1c19] hover:bg-[#e9e8e3] rounded-lg transition-colors italic text-xs w-7 text-center cursor-pointer" title="Itálico">I</button>
                    <div className="w-px h-4 bg-[#bfc9bd] mx-1"></div>
                    <button type="button" onClick={() => insertMarkdown('### ', '', 'Título')} className="p-1.5 text-[#404940] hover:text-[#1b1c19] hover:bg-[#e9e8e3] rounded-lg transition-colors flex items-center justify-center w-7 cursor-pointer" title="Título"><Heading size={15} /></button>
                    <button type="button" onClick={() => insertMarkdown('- ', '', 'Item da lista')} className="p-1.5 text-[#404940] hover:text-[#1b1c19] hover:bg-[#e9e8e3] rounded-lg transition-colors flex items-center justify-center w-7 cursor-pointer" title="Lista"><List size={15} /></button>
                    <button type="button" onClick={() => insertMarkdown('> ', '', 'Citação')} className="p-1.5 text-[#404940] hover:text-[#1b1c19] hover:bg-[#e9e8e3] rounded-lg transition-colors flex items-center justify-center w-7 cursor-pointer" title="Citação"><Quote size={15} /></button>
                    <div className="w-px h-4 bg-[#bfc9bd] mx-1"></div>
                    <button type="button" onClick={() => insertMarkdown('[', '](https://...)', 'texto do link')} className="p-1.5 text-[#404940] hover:text-[#1b1c19] hover:bg-[#e9e8e3] rounded-lg transition-colors flex items-center justify-center w-7 cursor-pointer" title="Link"><Link2 size={15} /></button>
                    <button type="button" onClick={() => insertMarkdown('![', '](url-da-imagem)', 'texto alternativo')} className="p-1.5 text-[#404940] hover:text-[#1b1c19] hover:bg-[#e9e8e3] rounded-lg transition-colors flex items-center justify-center w-7 cursor-pointer" title="Imagem"><ImageIcon size={15} /></button>
                    <button type="button" onClick={() => insertMarkdown('```\n', '\n```', 'código aqui')} className="p-1.5 text-[#404940] hover:text-[#1b1c19] hover:bg-[#e9e8e3] rounded-lg transition-colors flex items-center justify-center w-7 cursor-pointer" title="Bloco de Código"><Code size={15} /></button>
                  </div>
                )}

                {editorTab === 'write' ? (
                  <textarea 
                    ref={editorRef}
                    id="promptInstructions" 
                    value={instructions}
                    onChange={e => setInstructions(e.target.value)}
                    className="w-full flex-1 bg-white p-4 font-mono text-xs text-[#1b1c19] placeholder:text-[#707a6f]/50 outline-none border-none resize-none min-h-[250px] leading-relaxed custom-scrollbar" 
                    placeholder="Atue como um especialista em...
Sua tarefa é...
Parâmetros de entrada:
- {{ variavel_1 }}
- {{ variavel_2 }}" 
                  />
                ) : (
                  <div className="w-full flex-1 bg-white p-4 text-sm text-[#1b1c19] overflow-y-auto min-h-[250px] custom-scrollbar">
                    {instructions.trim() ? (
                      <Markdown 
                        components={{
                          h1: ({node, ...props}) => <h1 className="text-xl font-bold mt-3 mb-2 text-[#1b1c19]" {...props} />,
                          h2: ({node, ...props}) => <h2 className="text-lg font-bold mt-3 mb-2 text-[#1b1c19]" {...props} />,
                          h3: ({node, ...props}) => <h3 className="text-base font-bold mt-2 mb-1 text-[#1b1c19]" {...props} />,
                          p: ({node, ...props}) => <p className="mb-3 leading-relaxed" {...props} />,
                          ul: ({node, ...props}) => <ul className="list-disc pl-5 mb-3" {...props} />,
                          ol: ({node, ...props}) => <ol className="list-decimal pl-5 mb-3" {...props} />,
                          li: ({node, ...props}) => <li className="mb-1" {...props} />,
                          code: ({node, ...props}) => <code className="bg-[#efeee9] text-[#0f612d] px-1.5 py-0.5 rounded text-xs font-mono font-semibold" {...props} />,
                          pre: ({node, ...props}) => <pre className="bg-[#1b1c19] text-[#b9ffc1] p-3 rounded-xl mb-3 overflow-x-auto text-xs font-mono" {...props} />,
                          strong: ({node, ...props}) => <strong className="font-bold text-[#1b1c19]" {...props} />
                        }}
                      >
                        {instructions}
                      </Markdown>
                    ) : (
                      <p className="text-[#707a6f] italic text-xs">Nenhum conteúdo para visualizar.</p>
                    )}
                  </div>
                )}
                
                <div className="bg-[#faf9f4] border-t border-[#efeee9] px-4 py-2 flex items-center justify-between text-[11px] text-[#707a6f] font-medium shrink-0">
                  <div className="flex items-center gap-3 w-full justify-end">
                     <span>{instructions.length} caracteres</span>
                     <div className="w-px h-3 bg-[#bfc9bd]"></div>
                     <span>{instructions.split(/\s+/).filter(Boolean).length} palavras</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Modal Footer (Actions) */}
        <div className="px-6 py-4 border-t border-[#efeee9] bg-[#faf9f4] flex flex-col sm:flex-row justify-between items-center gap-3 shrink-0">
          <label className="flex items-center gap-2 text-xs font-bold text-[#404940] cursor-pointer">
             <input 
               type="checkbox" 
               checked={isFavorite}
               onChange={e => setIsFavorite(e.target.checked)}
               className="rounded border-[#bfc9bd] text-[#0f612d] focus:ring-[#0f612d] w-4 h-4"
             />
             <span>Marcar como Favorito</span>
          </label>

          <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
            <button 
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-xs font-bold text-[#707a6f] hover:text-[#1b1c19] hover:bg-[#e9e8e3] transition-all cursor-pointer" 
              type="button"
            >
              Cancelar
            </button>
            <button 
              onClick={handleSave}
              disabled={isSaving}
              className="px-6 py-2.5 rounded-xl text-xs font-bold bg-[#0f612d] hover:bg-[#005323] text-white transition-all shadow-md active:scale-[0.98] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-70 disabled:cursor-wait" 
              type="button"
            >
              <Save size={16} /> <span>{isSaving ? 'Salvando...' : initialData ? 'Atualizar Prompt' : 'Salvar Prompt'}</span>
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}
