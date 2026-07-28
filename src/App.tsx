import React, { useState, useMemo, useEffect } from 'react';
import { Sidebar } from './components/Sidebar';
import { PromptList } from './components/PromptList';
import { PromptDetail } from './components/PromptDetail';
import { CreatePromptModal } from './components/CreatePromptModal';
import { PlaygroundModal } from './components/PlaygroundModal';
import { localStore } from './lib/supabase';
import { fetchPromptsMongo, savePromptMongo, deletePromptMongo, checkMongoStatus, MongoStatus } from './lib/mongoService';
import type { Prompt, Folder, ViewMode } from './types';
import { Toaster, toast } from 'react-hot-toast';
import { Menu, Search, Bell, HelpCircle, Bot, Database } from 'lucide-react';

export default function App() {
  const [prompts, setPrompts] = useState<Prompt[]>([]);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [mongoStatus, setMongoStatus] = useState<MongoStatus>({ configured: false, connected: false });
  
  const [viewMode, setViewMode] = useState<ViewMode>('all');
  const [activeFilterId, setActiveFilterId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  
  const [selectedPromptId, setSelectedPromptId] = useState<string | null>(null);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [promptToEdit, setPromptToEdit] = useState<Prompt | null>(null);

  // Playground state
  const [isPlaygroundOpen, setIsPlaygroundOpen] = useState(false);
  const [playgroundPrompt, setPlaygroundPrompt] = useState<Prompt | null>(null);

  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  // Initialize data and load prompts from MongoDB or local store
  useEffect(() => {
    const initData = async () => {
      const status = await checkMongoStatus();
      setMongoStatus(status);

      const loadedPrompts = await fetchPromptsMongo();
      setPrompts(loadedPrompts);
      setFolders(localStore.getFolders());
    };
    initData();
  }, []);

  const handleCreatePrompt = async (data: any) => {
    let finalFolderId = data.folder_id;
    if (data.folder_id === 'NEW_FOLDER' && data.new_folder_name) {
       const newFolder = localStore.createFolder(data.new_folder_name);
       setFolders(localStore.getFolders());
       finalFolderId = newFolder.id;
    }

    const saved = await savePromptMongo({
      ...data,
      folder_id: finalFolderId
    });

    if (saved) {
      const updatedPrompts = await fetchPromptsMongo();
      setPrompts(updatedPrompts);
      setIsCreateModalOpen(false);
      setPromptToEdit(null);
      setSelectedPromptId(saved.id);
      toast.success(data.id ? 'Prompt atualizado com sucesso!' : 'Novo prompt cadastrado com sucesso!');
    }
  };

  const handleDeletePrompt = async (id: string) => {
    await deletePromptMongo(id);
    const updatedPrompts = await fetchPromptsMongo();
    setPrompts(updatedPrompts);
    if (selectedPromptId === id) setSelectedPromptId(null);
    toast.success('Prompt removido do repositório.');
  };

  const handleToggleFavorite = (id: string) => {
    localStore.toggleFavorite(id);
    setPrompts(localStore.getPrompts());
  };


  const handleOpenPlayground = (targetPrompt?: Prompt | null) => {
    const promptToUse = targetPrompt || selectedPrompt || (prompts.length > 0 ? prompts[0] : null);
    setPlaygroundPrompt(promptToUse);
    setIsPlaygroundOpen(true);
  };

  // Filtering Logic
  const filteredPrompts = useMemo(() => {
    let result = prompts;

    if (viewMode === 'favorites') {
      result = result.filter(p => p.is_favorite);
    } else if (viewMode === 'uncategorized') {
      result = result.filter(p => !p.folder_id);
    } else if (viewMode === 'folder' && activeFilterId) {
      result = result.filter(p => p.folder_id === activeFilterId);
    } else if (viewMode === 'tag' && activeFilterId) {
      result = result.filter(p => p.tags.includes(activeFilterId));
    }

    if (searchQuery.trim() !== '') {
      const lowerQ = searchQuery.toLowerCase();
      result = result.filter(p => 
        p.name.toLowerCase().includes(lowerQ) || 
        (p.description?.toLowerCase().includes(lowerQ)) ||
        p.instructions.toLowerCase().includes(lowerQ)
      );
    }

    return result;
  }, [prompts, viewMode, activeFilterId, searchQuery]);

  const selectedPrompt = useMemo(() => {
    return prompts.find(p => p.id === selectedPromptId) || null;
  }, [prompts, selectedPromptId]);

  const allTags = useMemo(() => {
    const tags = new Set<string>();
    prompts.forEach(p => p.tags.forEach(t => tags.add(t)));
    return Array.from(tags).sort();
  }, [prompts]);

  return (
    <div className="bg-[#fcfbf6] text-[#1b1c19] h-screen overflow-hidden flex font-sans relative antialiased selection:bg-[#a6f5b1] selection:text-[#00210a]">
      {mongoStatus.connected ? (
        <div className="absolute top-0 w-full bg-[#0f612d] text-white text-[11px] font-mono text-center py-1 z-[100] border-b border-[#005323] flex items-center justify-center gap-2">
          <Database size={13} /> MongoDB Conectado — Prompts sincronizados via Mongoose
        </div>
      ) : (
        <div className="absolute top-0 w-full bg-[#1b1c19] text-[#b9ffc1] text-[11px] font-mono text-center py-1 z-[100] border-b border-[#0f612d] flex items-center justify-center gap-2">
          <Database size={13} /> Modo Local Persistente — Adicione MONGODB_URI no .env para conectar ao MongoDB em Nuvem
        </div>
      )}

      {/* Mobile Sidebar Overlay */}
      {isMobileSidebarOpen && (
         <div 
           className="fixed inset-0 bg-[#1b1c19]/50 z-40 lg:hidden backdrop-blur-xs transition-all"
           onClick={() => setIsMobileSidebarOpen(false)}
         />
      )}

      <Sidebar 
        folders={folders}
        tags={allTags}
        viewMode={viewMode}
        activeFilterId={activeFilterId}
        onSetViewMode={(mode, id = null) => {
          setViewMode(mode);
          setActiveFilterId(id);
          setIsMobileSidebarOpen(false);
        }}
        onNewPrompt={() => {
          setPromptToEdit(null);
          setIsCreateModalOpen(true);
        }}
        onOpenPlayground={() => handleOpenPlayground(null)}
        isOpen={isMobileSidebarOpen}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
      />

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col h-full overflow-hidden bg-[#fcfbf6] relative z-10 pt-[env(safe-area-inset-top)]">
        {/* Top App Bar */}
        <header className="flex justify-between items-center px-4 md:px-8 py-3.5 w-full sticky top-0 z-30 bg-[#fcfbf6]/90 backdrop-blur-md flex-shrink-0 border-b border-[#efeee9]">
          <div className="flex items-center gap-3">
            <button 
              className="lg:hidden text-[#404940] hover:bg-[#e9e8e3] p-2 rounded-xl transition-all cursor-pointer"
              onClick={() => setIsMobileSidebarOpen(true)}
              aria-label="Abrir Menu"
            >
              <Menu size={22} />
            </button>
            <span className="lg:hidden text-base font-extrabold text-[#1b1c19] tracking-tight">Promptify</span>
          </div>

          <div className="flex items-center gap-4 ml-auto w-full md:w-auto justify-end">
            <div className="relative flex-1 md:w-[380px] md:flex-none">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#707a6f]" size={17} />
              <input 
                type="text"
                className="w-full bg-[#f5f4ef] border border-[#bfc9bd]/50 rounded-2xl py-2 pl-10 pr-4 text-xs font-medium text-[#1b1c19] focus:ring-2 focus:ring-[#0f612d]/30 focus:border-[#0f612d] focus:bg-white transition-all placeholder:text-[#707a6f]/70 outline-none" 
                placeholder="Pesquisar prompts por nome, tags ou instruções..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            <div className="flex items-center gap-2">
              <button 
                onClick={() => handleOpenPlayground(selectedPrompt)}
                className="hidden sm:flex items-center gap-2 bg-[#0f612d] hover:bg-[#005323] text-white px-3.5 py-2 rounded-xl text-xs font-bold transition-all shadow-2xs active:scale-95 cursor-pointer"
              >
                <Bot size={16} />
                <span>Playground IA</span>
              </button>

              <button 
                className="text-[#707a6f] hover:text-[#1b1c19] hover:bg-[#e9e8e3] p-2 rounded-xl transition-all cursor-pointer relative"
                title="Notificações"
              >
                <Bell size={19} />
                <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-[#0f612d]"></span>
              </button>
              <button 
                className="text-[#707a6f] hover:text-[#1b1c19] hover:bg-[#e9e8e3] p-2 rounded-xl transition-all cursor-pointer"
                title="Ajuda e Documentação"
              >
                <HelpCircle size={19} />
              </button>
            </div>
          </div>
        </header>

        <div className="flex-1 flex overflow-hidden">
          {/* Feed Central */}
          <PromptList 
            prompts={filteredPrompts}
            folders={folders}
            selectedId={selectedPromptId}
            onSelect={setSelectedPromptId}
            viewMode={viewMode}
            activeFilterId={activeFilterId}
          />

          {/* Prompt Detail */}
          <PromptDetail 
            prompt={selectedPrompt}
            folder={folders.find(f => f.id === selectedPrompt?.folder_id)}
            onEdit={() => {
              setPromptToEdit(selectedPrompt);
              setIsCreateModalOpen(true);
            }}
            onDelete={() => selectedPrompt && handleDeletePrompt(selectedPrompt.id)}
            onToggleFavorite={() => selectedPrompt && handleToggleFavorite(selectedPrompt.id)}
            onClose={() => setSelectedPromptId(null)}
            onOpenPlayground={() => handleOpenPlayground(selectedPrompt)}
          />
        </div>
      </main>

      {/* New Prompt Modal */}
      {isCreateModalOpen && (
        <CreatePromptModal 
          onClose={() => {
            setIsCreateModalOpen(false);
            setPromptToEdit(null);
          }}
          onSave={handleCreatePrompt}
          folders={folders}
          allTags={allTags}
          initialData={promptToEdit || undefined}
        />
      )}

      {/* Playground Modal */}
      <PlaygroundModal 
        isOpen={isPlaygroundOpen}
        onClose={() => setIsPlaygroundOpen(false)}
        prompt={playgroundPrompt}
      />

      <Toaster 
        position="bottom-right"
        toastOptions={{
          style: {
            background: '#1b1c19',
            color: '#ffffff',
            borderRadius: '12px',
            fontSize: '13px',
            fontWeight: 600,
            padding: '12px 16px',
            boxShadow: '0 10px 25px -5px rgba(0,0,0,0.1)'
          }
        }}
      />
    </div>
  );
}
