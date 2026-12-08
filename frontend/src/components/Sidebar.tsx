import { useEffect, useRef, useState, type RefObject } from 'react';
import {
  ChevronRight,
  Database,
  Feather,
  Folder,
  FolderPlus,
  Layers3,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import type { Folder as FolderType, Stats, View } from '../types';
import { buildFolderTree, type FolderNode } from '../utils';

interface SidebarProps {
  folders: FolderType[];
  stats: Stats;
  view: View;
  expanded: Set<number>;
  searchQuery: string;
  searchInputRef: RefObject<HTMLInputElement>;
  onSearchChange: (query: string) => void;
  onSelectView: (view: View) => void;
  onToggleFolder: (id: number) => void;
  onCreateFolder: (parentId: number | null, parentName?: string) => void;
  onRenameFolder: (folder: FolderType) => void;
  onDeleteFolder: (folder: FolderType) => void;
  onDropNote: (noteId: number, folderId: number) => void;
}

interface TreeContext {
  expanded: Set<number>;
  view: View;
  onToggleFolder: (id: number) => void;
  onSelectView: (view: View) => void;
  onCreateFolder: (parentId: number | null, parentName?: string) => void;
  onRenameFolder: (folder: FolderType) => void;
  onDeleteFolder: (folder: FolderType) => void;
  onDropNote: (noteId: number, folderId: number) => void;
}

function NavButton({
  icon,
  label,
  count,
  active,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  count: number;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button type="button" className={`nav-button ${active ? 'active' : ''}`} onClick={onClick}>
      <span className="nav-icon">{icon}</span>
      <span className="nav-label">{label}</span>
      {count > 0 && <span className="nav-count">{count}</span>}
    </button>
  );
}

function FolderTreeItem({
  node,
  depth,
  ctx,
}: {
  node: FolderNode;
  depth: number;
  ctx: TreeContext;
}) {
  const folder = node.folder;
  const hasChildren = node.children.length > 0;
  const expanded = ctx.expanded.has(folder.id);
  const active = ctx.view.kind === 'folder' && ctx.view.folderId === folder.id;
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuPosition, setMenuPosition] = useState({ x: 0, y: 0 });
  const [dropActive, setDropActive] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const rowRef = useRef<HTMLDivElement>(null);

  const openMenuAt = (x: number, y: number) => {
    const left = Math.max(8, Math.min(x, window.innerWidth - 172));
    const top = Math.max(8, Math.min(y, window.innerHeight - 132));
    setMenuPosition({ x: left, y: top });
    setMenuOpen(true);
  };

  useEffect(() => {
    if (!menuOpen) return;
    const close = (event: MouseEvent) => {
      if (
        menuRef.current &&
        !menuRef.current.contains(event.target as Node) &&
        !rowRef.current?.contains(event.target as Node)
      ) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [menuOpen]);

  return (
    <div className="folder-branch">
      <div
        ref={rowRef}
        className={`folder-row ${active ? 'active' : ''} ${dropActive ? 'drop-target' : ''}`}
        style={{ paddingLeft: 8 + depth * 14 }}
        onDragOver={(event) => {
          if (!event.dataTransfer.types.includes('application/x-yunjian-note')) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = 'move';
          setDropActive(true);
        }}
        onDragLeave={() => setDropActive(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDropActive(false);
          const raw = event.dataTransfer.getData('application/x-yunjian-note');
          const noteId = Number(raw);
          if (Number.isFinite(noteId) && noteId > 0) {
            ctx.onDropNote(noteId, folder.id);
          }
        }}
        onContextMenu={(event) => {
          event.preventDefault();
          openMenuAt(event.clientX, event.clientY);
        }}
      >
        <button
          type="button"
          className={`tree-chevron ${hasChildren ? '' : 'invisible'} ${expanded ? 'open' : ''}`}
          title={expanded ? '收起' : '展开'}
          onClick={(event) => {
            event.stopPropagation();
            ctx.onToggleFolder(folder.id);
          }}
        >
          <ChevronRight size={14} />
        </button>
        <button
          type="button"
          className="folder-main"
          onClick={() => ctx.onSelectView({ kind: 'folder', folderId: folder.id })}
          title={folder.name}
        >
          <Folder size={15} className="folder-svg" />
          <span className="folder-label">{folder.name}</span>
          {folder.note_count > 0 && <span className="tree-count">{folder.note_count}</span>}
        </button>
        <div className="tree-actions">
          <button
            type="button"
            className="mini-icon-button"
            title="新建子文件夹"
            onClick={(event) => {
              event.stopPropagation();
              ctx.onCreateFolder(folder.id, folder.name);
            }}
          >
            <Plus size={13} />
          </button>
          <button
            type="button"
            className="mini-icon-button"
            title="更多操作"
            onClick={(event) => {
              event.stopPropagation();
              if (menuOpen) {
                setMenuOpen(false);
                return;
              }
              const rect = event.currentTarget.getBoundingClientRect();
              openMenuAt(rect.right - 156, rect.bottom + 4);
            }}
          >
            <MoreHorizontal size={14} />
          </button>
        </div>

        {menuOpen && (
          <div
            className="tree-menu"
            ref={menuRef}
            style={{ top: menuPosition.y, left: menuPosition.x }}
          >
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                ctx.onCreateFolder(folder.id, folder.name);
              }}
            >
              <FolderPlus size={14} /> 新建子文件夹
            </button>
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                ctx.onRenameFolder(folder);
              }}
            >
              <Pencil size={14} /> 重命名
            </button>
            <button
              type="button"
              className="danger"
              onClick={() => {
                setMenuOpen(false);
                ctx.onDeleteFolder(folder);
              }}
            >
              <Trash2 size={14} /> 删除文件夹
            </button>
          </div>
        )}
      </div>
      {expanded &&
        node.children.map((child) => (
          <FolderTreeItem key={child.folder.id} node={child} depth={depth + 1} ctx={ctx} />
        ))}
    </div>
  );
}

export function Sidebar({
  folders,
  stats,
  view,
  expanded,
  searchQuery,
  searchInputRef,
  onSearchChange,
  onSelectView,
  onToggleFolder,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder,
  onDropNote,
}: SidebarProps) {
  const roots = buildFolderTree(folders);
  const ctx: TreeContext = {
    expanded,
    view,
    onToggleFolder,
    onSelectView,
    onCreateFolder,
    onRenameFolder,
    onDeleteFolder,
    onDropNote,
  };

  return (
    <aside className="sidebar">
      <div className="brand">
        <span className="brand-mark">
          <Feather size={18} />
        </span>
        <div className="brand-text">
          <span className="brand-name">云笺</span>
          <span className="brand-sub">本地笔记</span>
        </div>
      </div>

      <div className="search-box">
        <Search size={15} className="search-icon" />
        <input
          ref={searchInputRef}
          value={searchQuery}
          placeholder="搜索标题与正文…"
          onChange={(event) => onSearchChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              onSearchChange('');
              event.currentTarget.blur();
            }
          }}
        />
        {searchQuery ? (
          <button
            type="button"
            className="search-clear"
            title="清空搜索"
            onClick={() => {
              onSearchChange('');
              searchInputRef.current?.focus();
            }}
          >
            <X size={14} />
          </button>
        ) : (
          <kbd className="search-kbd">Ctrl K</kbd>
        )}
      </div>

      <nav className="quick-nav">
        <NavButton
          icon={<Layers3 size={16} />}
          label="全部笔记"
          count={stats.total}
          active={view.kind === 'all'}
          onClick={() => onSelectView({ kind: 'all' })}
        />
        <NavButton
          icon={<Star size={16} />}
          label="收藏"
          count={stats.starred}
          active={view.kind === 'starred'}
          onClick={() => onSelectView({ kind: 'starred' })}
        />
        <NavButton
          icon={<Trash2 size={16} />}
          label="回收站"
          count={stats.trash}
          active={view.kind === 'trash'}
          onClick={() => onSelectView({ kind: 'trash' })}
        />
      </nav>

      <div className="folder-section-head">
        <span>文件夹</span>
        <div className="folder-head-actions">
          <button
            type="button"
            className="mini-icon-button"
            title="新建文件夹"
            onClick={() => onCreateFolder(null)}
          >
            <Plus size={15} />
          </button>
        </div>
      </div>

      <div className="folder-tree">
        {roots.length === 0 ? (
          <div className="sidebar-empty">
            <p>还没有文件夹</p>
            <button type="button" onClick={() => onCreateFolder(null)}>
              创建一个
            </button>
          </div>
        ) : (
          roots.map((node) => (
            <FolderTreeItem key={node.folder.id} node={node} depth={0} ctx={ctx} />
          ))
        )}
      </div>

      <div className="sidebar-footer">
        <Database size={14} />
        <span>SQLite 本地存储</span>
        <span className="footer-dot" />
        <span>离线可用</span>
      </div>
    </aside>
  );
}
