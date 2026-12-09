import React from 'react';
import { cn } from '../lib/utils';
import type { Folder, ViewMode } from '../types';
import { 
    Plus, 
    LayoutList, 
    FolderX, 
    Star, 
    Folder as FolderIcon,
    Tag,
    ChevronsLeft,
    Bot,
    LogOut
} from 'lucide-react';

interface SidebarProps {
  folders: Folder[];
  tags: string[];
  viewMode: ViewMode;
  activeFilterId: string | null;
  onSetViewMode: (mode: ViewMode, id?: string | null) => void;
  onNewPrompt: () => void;
  onOpenPlayground: () => void;
  isOpen: boolean;
  onCloseMobile?: () => void;
  userName: string;
  userEmail: string;
  onSignOut: () => void;
}

export function Sidebar({ 
  folders, 
  tags, 
  viewMode, 
  activeFilterId, 
  onSetViewMode, 
  onNewPrompt,
  onOpenPlayground,
  isOpen,
  onCloseMobile,
  userName,
  userEmail,
  onSignOut
}: SidebarProps) {
  const initials = userName
    .split(/\s+/)
    .filter(Boolean)
    .map(part => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase() || 'U';
  
  const NavItem = ({ 
    icon: Icon, 
    label, 
    isActive, 
    onClick,
    count,
    badge
  }: { 
    icon: any, 
    label: string, 
    isActive: boolean, 
    onClick: () => void,
    count?: number,
    badge?: string
  }) => (
    <button 
      onClick={onClick}
      className={cn(
        "flex items-center justify-between px-3.5 py-2.5 rounded-xl transition-all duration-200 w-full text-left group cursor-pointer",
        isActive 
          ? "bg-[#e9e8e3] text-[#0f612d] font-semibold shadow-xs" 
          : "text-[#404940] hover:text-[#1b1c19] hover:bg-[#f5f4ef]"
      )}
    >
      <div className="flex items-center gap-3 min-w-0">
        <Icon size={18} className={cn("shrink-0 transition-colors", isActive ? "text-[#0f612d]" : "text-[#707a6f] group-hover:text-[#1b1c19]")} />
        <span className="text-sm truncate">{label}</span>
      </div>
      {badge && (
        <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-[#0f612d] text-white uppercase tracking-wider shrink-0">
          {badge}
        </span>
      )}
      {typeof count === 'number' && (
        <span className={cn(
          "text-[11px] px-2 py-0.5 rounded-full font-medium transition-colors shrink-0",
          isActive ? "bg-[#a6f5b1] text-[#00210a]" : "bg-[#efeee9] text-[#707a6f]"
        )}>
          {count}
        </span>
      )}
    </button>
  );

  return (
    <aside className={cn(
      "glass-sidebar fixed lg:relative z-50 h-full w-[280px] border-r border-[#bfc9bd]/60 flex flex-col p-5 gap-6 shrink-0 transition-transform duration-300 ease-out shadow-xl lg:shadow-none",
      isOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
    )}>
      {/* Header */}
      <div className="flex items-center justify-between pt-1">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl shadow-md bg-[#0f612d] flex items-center justify-center text-white font-extrabold text-lg tracking-tight">
            P
          </div>
          <div>
            <h1 className="text-xl font-extrabold text-[#0f612d] tracking-tight leading-none flex items-center gap-1.5">
              Promptify
            </h1>
            <p className="text-[10px] font-bold text-[#707a6f] uppercase tracking-wider mt-1">Workspace</p>
          </div>
        </div>
        <button 
          onClick={onCloseMobile}
          className="text-[#707a6f] hover:bg-[#e9e8e3] p-1.5 rounded-full transition-all lg:hidden"
          title="Fechar menu"
        >
            <ChevronsLeft size={20} />
        </button>
      </div>

      {/* Action Buttons */}
      <div className="space-y-2">
        <button 
          onClick={onNewPrompt}
          className="w-full bg-[#0f612d] hover:bg-[#005323] text-white py-3 px-4 rounded-xl font-semibold flex items-center justify-center gap-2.5 transition-all duration-200 shadow-md hover:shadow-lg active:scale-[0.98] cursor-pointer text-xs uppercase tracking-wider"
        >
          <Plus size={18} className="stroke-[2.5]" />
          <span>Novo Prompt</span>
        </button>

        <button 
          onClick={onOpenPlayground}
          className="w-full bg-[#faf9f4] hover:bg-[#f0eee6] text-[#0f612d] border border-[#0f612d]/30 py-2.5 px-4 rounded-xl font-bold flex items-center justify-center gap-2 transition-all duration-200 active:scale-[0.98] cursor-pointer text-xs"
        >
          <Bot size={17} className="text-[#0f612d]" />
          <span>Painel Playground IA</span>
        </button>
      </div>

      {/* Navigation Tabs */}
      <nav className="flex-1 overflow-y-auto pr-1 custom-scrollbar space-y-1">
        <div className="space-y-1">
          <NavItem 
            icon={LayoutList} 
            label="Todos os Prompts" 
            isActive={viewMode === 'all'} 
            onClick={() => onSetViewMode('all')} 
          />
          <NavItem 
            icon={FolderX} 
            label="Sem categoria" 
            isActive={viewMode === 'uncategorized'} 
            onClick={() => onSetViewMode('uncategorized')} 
          />
          <NavItem 
            icon={Star} 
            label="Favoritos" 
            isActive={viewMode === 'favorites'} 
            onClick={() => onSetViewMode('favorites')} 
          />
        </div>

        {folders.length > 0 && (
          <div className="pt-5 pb-1">
            <p className="text-[10px] font-bold text-[#707a6f] px-3.5 uppercase tracking-widest">Pastas</p>
            <div className="space-y-1 mt-2">
              {folders.map(folder => (
                <NavItem 
                  key={folder.id}
                  icon={FolderIcon} 
                  label={folder.name} 
                  isActive={viewMode === 'folder' && activeFilterId === folder.id} 
                  onClick={() => onSetViewMode('folder', folder.id)} 
                />
              ))}
            </div>
          </div>
        )}

        {tags.length > 0 && (
          <div className="pt-5 pb-1">
            <p className="text-[10px] font-bold text-[#707a6f] px-3.5 uppercase tracking-widest">Tags</p>
            <div className="space-y-1 mt-2">
              {tags.map(tag => (
                <NavItem 
                  key={tag}
                  icon={Tag} 
                  label={tag} 
                  isActive={viewMode === 'tag' && activeFilterId === tag} 
                  onClick={() => onSetViewMode('tag', tag)} 
                />
              ))}
            </div>
          </div>
        )}
      </nav>

      {/* Footer User Profile */}
      <div className="mt-auto border-t border-[#bfc9bd]/60 pt-4 space-y-2">
        <div className="flex items-center gap-3 px-3 py-2.5 bg-white rounded-2xl border border-[#bfc9bd]/60 shadow-xs hover:border-[#0f612d]/40 transition-all">
          <div className="w-8 h-8 rounded-full bg-[#dfd8fe] text-[#5f5a7b] flex items-center justify-center font-bold text-xs ring-2 ring-white shrink-0">
            {initials}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-bold text-[#1b1c19] truncate">{userName}</p>
            <p className="text-[10px] font-semibold text-[#707a6f] truncate">{userEmail}</p>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="text-[#707a6f] hover:text-[#ba1a1a] hover:bg-[#ffdad6]/50 p-1.5 rounded-lg transition-all cursor-pointer shrink-0"
            title="Sair"
            aria-label="Sair"
          >
            <LogOut size={15} />
          </button>
        </div>
      </div>
    </aside>
  );
}
