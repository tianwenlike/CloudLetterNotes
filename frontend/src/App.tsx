import { useCallback, useEffect, useRef, useState } from 'react';
import { api, errorMessage, toSummary } from './api';
import { ConfirmDialog } from './components/ConfirmDialog';
import { EditorPane } from './components/Editor';
import { FolderDialog } from './components/FolderDialog';
import { NoteList } from './components/NoteList';
import { Sidebar } from './components/Sidebar';
import { Toast, type ToastState } from './components/Toast';
import type { Folder, Note, NoteSummary, SearchHit, Stats, View } from './types';
import { collectFolderIds, noteDisplayTitle } from './utils';

type DialogState =
  | { kind: 'create-folder'; parentId: number | null; parentName?: string }
  | { kind: 'rename-folder'; folder: Folder }
  | { kind: 'delete-folder'; folder: Folder }
  | { kind: 'trash-note'; note: { id: number; title: string } }
  | { kind: 'delete-note'; note: NoteSummary }
  | { kind: 'empty-trash' };

function App() {
  const [folders, setFolders] = useState<Folder[]>([]);
  const [stats, setStats] = useState<Stats>({ total: 0, starred: 0, trash: 0 });
  const [view, setView] = useState<View>({ kind: 'all' });
  const [expanded, setExpanded] = useState<Set<number>>(new Set());
  const [notes, setNotes] = useState<NoteSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [notesLoading, setNotesLoading] = useState(true);
  const [activeNote, setActiveNote] = useState<Note | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [noteLoading, setNoteLoading] = useState(false);
  const [autoFocusTitle, setAutoFocusTitle] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchHits, setSearchHits] = useState<SearchHit[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [listVersion, setListVersion] = useState(0);
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const toastTimerRef = useRef<number>();
  const autoSelectRef = useRef(true);
  const expandedInitializedRef = useRef(false);
  const notesSeqRef = useRef(0);
  const searchSeqRef = useRef(0);
  const activeNoteRef = useRef<Note | null>(null);
  const createNoteRef = useRef<() => void>(() => {});
  const openNoteRef = useRef<(id: number) => void>(() => {});

  const notify = useCallback((message: string, kind: 'info' | 'error' = 'info') => {
    setToast({ message, kind });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), kind === 'error' ? 4200 : 2400);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const setActive = useCallback((note: Note | null) => {
    activeNoteRef.current = note;
    setActiveNote(note);
    setSelectedId(note ? note.id : null);
  }, []);

  const refreshFolders = useCallback(async () => {
    try {
      const data = await api.getFolders();
      setFolders(data.folders);
      setStats(data.stats);
      if (!expandedInitializedRef.current) {
        expandedInitializedRef.current = true;
        setExpanded(new Set(data.folders.map((folder) => folder.id)));
      }
    } catch (error) {
      notify(errorMessage(error), 'error');
    }
  }, [notify]);

  const openNote = useCallback(
    async (id: number) => {
      const seq = ++notesSeqRef.current;
      setSelectedId(id);
      setAutoFocusTitle(false);
      setNoteLoading(true);
      try {
        const note = await api.getNote(id);
        if (seq !== notesSeqRef.current) return;
        activeNoteRef.current = note;
        setActiveNote(note);
      } catch (error) {
        if (seq !== notesSeqRef.current) return;
        notify(errorMessage(error), 'error');
        setActive(null);
      } finally {
        if (seq === notesSeqRef.current) setNoteLoading(false);
      }
    },
    [notify, setActive],
  );

  openNoteRef.current = openNote;
  createNoteRef.current = () => {};

  useEffect(() => {
    void refreshFolders();
  }, [refreshFolders]);

  useEffect(() => {
    const autoSelect = autoSelectRef.current;
    let cancelled = false;
    setNotesLoading(true);
    const folderId = view.kind === 'folder' ? view.folderId : undefined;
    api
      .listNotes(view.kind, folderId)
      .then((response) => {
        if (cancelled) return;
        setNotes(response.notes);
        setTotal(response.total);
        if (autoSelect) {
          autoSelectRef.current = false;
          if (response.notes.length > 0) {
            void openNoteRef.current(response.notes[0].id);
          } else {
            setActive(null);
          }
        }
      })
      .catch((error) => {
        if (!cancelled) notify(errorMessage(error), 'error');
      })
      .finally(() => {
        if (!cancelled) setNotesLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [view, listVersion, notify, setActive]);

  useEffect(() => {
    const seq = ++searchSeqRef.current;
    const query = searchQuery.trim();
    if (!query) {
      setSearchHits(null);
      setSearching(false);
      return;
    }
    setSearching(true);
    const timer = window.setTimeout(() => {
      api
        .search(query, view.kind === 'folder' ? view.folderId : undefined)
        .then((response) => {
          if (seq === searchSeqRef.current) setSearchHits(response.notes);
        })
        .catch((error) => {
          if (seq === searchSeqRef.current) notify(errorMessage(error), 'error');
        })
        .finally(() => {
          if (seq === searchSeqRef.current) setSearching(false);
        });
    }, 220);
    return () => window.clearTimeout(timer);
  }, [searchQuery, view, notify]);

  const switchView = (next: View) => {
    const same = next.kind === view.kind && next.folderId === view.folderId;
    if (same) {
      setSearchQuery('');
      setSearchHits(null);
      return;
    }
    autoSelectRef.current = true;
    setActive(null);
    setView(next);
    setSearchQuery('');
    setSearchHits(null);
    setSearching(false);
    setAutoFocusTitle(false);
  };

  const createNote = useCallback(async () => {
    const folderId = view.kind === 'folder' ? view.folderId ?? null : null;
    try {
      const note = await api.createNote(folderId);
      autoSelectRef.current = false;
      setSearchQuery('');
      setSearchHits(null);
      setSearching(false);
      setAutoFocusTitle(true);
      setActive(note);
      setNoteLoading(false);
      if (view.kind === 'starred' || view.kind === 'trash') {
        setView({ kind: 'all' });
      }
      setListVersion((value) => value + 1);
      void refreshFolders();
    } catch (error) {
      notify(errorMessage(error), 'error');
    }
  }, [view, notify, refreshFolders, setActive]);

  createNoteRef.current = createNote;

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const modifier = event.ctrlKey || event.metaKey;
      if (modifier && event.key.toLowerCase() === 'n') {
        event.preventDefault();
        void createNoteRef.current();
      } else if (modifier && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  const handleNoteChanged = useCallback(
    (saved: Note) => {
      const current = activeNoteRef.current;
      if (current && current.id === saved.id) {
        setActive(saved);
        if (current.folder_id !== saved.folder_id) void refreshFolders();
      }
      const summary = toSummary(saved);
      setNotes((list) =>
        list.map((item) => (item.id === saved.id ? { ...summary, updated_at: saved.updated_at } : item)),
      );
      setSearchHits((hits) =>
        hits
          ? hits.map((hit) =>
              hit.id === saved.id
                ? {
                    ...hit,
                    title: saved.title,
                    folder_id: saved.folder_id,
                    folder_name: saved.folder_name,
                    updated_at: saved.updated_at,
                    is_starred: saved.is_starred,
                  }
                : hit,
            )
          : hits,
      );
    },
    [refreshFolders, setActive],
  );

  const reloadList = () => setListVersion((value) => value + 1);

  const handleStar = async (note: NoteSummary) => {
    try {
      const updated = await api.setStarred(note.id, !note.is_starred);
      setNotes((list) => {
        if (view.kind === 'starred' && !updated.is_starred) {
          return list.filter((item) => item.id !== updated.id);
        }
        return list.map((item) =>
          item.id === updated.id ? { ...item, is_starred: updated.is_starred } : item,
        );
      });
      setSearchHits((hits) =>
        hits
          ? hits
              .map((hit) =>
                hit.id === updated.id ? { ...hit, is_starred: updated.is_starred } : hit,
              )
              .filter((hit) => view.kind !== 'starred' || hit.is_starred)
          : hits,
      );
      if (activeNoteRef.current?.id === updated.id) {
        setActive({ ...activeNoteRef.current, ...updated });
      }
      void refreshFolders();
    } catch (error) {
      notify(errorMessage(error), 'error');
    }
  };

  const confirmTrash = async (id: number) => {
    await api.setTrashed(id, true);
    if (activeNoteRef.current?.id === id) setActive(null);
    setDialog(null);
    reloadList();
    void refreshFolders();
    notify('已移到回收站');
  };

  const restoreNote = async (note: NoteSummary) => {
    try {
      await api.setTrashed(note.id, false);
      reloadList();
      void refreshFolders();
      notify('笔记已恢复');
    } catch (error) {
      notify(errorMessage(error), 'error');
    }
  };

  const confirmDeleteNote = async (id: number) => {
    await api.deleteNote(id);
    if (activeNoteRef.current?.id === id) setActive(null);
    setDialog(null);
    reloadList();
    void refreshFolders();
    notify('笔记已永久删除');
  };

  const confirmEmptyTrash = async () => {
    const result = await api.emptyTrash();
    if (activeNoteRef.current?.is_trashed) setActive(null);
    setDialog(null);
    reloadList();
    void refreshFolders();
    notify(`回收站已清空，共删除 ${result.deleted} 篇笔记`);
  };

  const moveNote = async (noteId: number, folderId: number) => {
    try {
      const updated = await api.moveNote(noteId, folderId);
      const current = activeNoteRef.current;
      if (current && current.id === noteId) {
        setActive({ ...current, folder_id: updated.folder_id, folder_name: updated.folder_name });
      }
      reloadList();
      void refreshFolders();
      notify(`已移动到「${updated.folder_name ?? '未分类'}」`);
    } catch (error) {
      notify(errorMessage(error), 'error');
    }
  };

  const submitCreateFolder = async (name: string) => {
    if (dialog?.kind !== 'create-folder') return;
    const { parentId } = dialog;
    const created = await api.createFolder(name, parentId);
    if (parentId != null) {
      setExpanded((previous) => new Set(previous).add(parentId));
    }
    await refreshFolders();
    setDialog(null);
    notify(`文件夹「${created.name}」已创建`);
  };

  const submitRenameFolder = async (name: string) => {
    if (dialog?.kind !== 'rename-folder') return;
    const updated = await api.renameFolder(dialog.folder.id, name);
    const current = activeNoteRef.current;
    if (current && current.folder_id === updated.id) {
      setActive({ ...current, folder_name: updated.name });
    }
    await refreshFolders();
    reloadList();
    setDialog(null);
    notify('文件夹已重命名');
  };

  const confirmDeleteFolder = async () => {
    if (dialog?.kind !== 'delete-folder') return;
    const folder = dialog.folder;
    const subtree = collectFolderIds(folders, folder.id);
    const result = await api.deleteFolder(folder.id);

    if (view.kind === 'folder' && view.folderId != null && subtree.has(view.folderId)) {
      autoSelectRef.current = true;
      setActive(null);
      setView({ kind: 'all' });
    }
    const current = activeNoteRef.current;
    if (current?.folder_id != null && subtree.has(current.folder_id)) {
      setActive(null);
    }
    setDialog(null);
    reloadList();
    await refreshFolders();
    notify(
      result.deleted_notes > 0
        ? `文件夹已删除，${result.deleted_notes} 篇笔记已移到回收站`
        : '文件夹已删除',
    );
  };

  const toggleFolder = (id: number) => {
    setExpanded((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const searchMode = searchQuery.trim().length > 0;
  const currentFolderName =
    view.kind === 'folder'
      ? folders.find((folder) => folder.id === view.folderId)?.name ?? '文件夹'
      : '';
  const heading = searchMode
    ? '搜索结果'
    : view.kind === 'all'
      ? '全部笔记'
      : view.kind === 'starred'
        ? '收藏'
        : view.kind === 'trash'
          ? '回收站'
          : currentFolderName;
  const subheading = searchMode
    ? searching
      ? '正在检索本地数据…'
      : `找到 ${searchHits?.length ?? 0} 条相关笔记`
    : view.kind === 'trash'
      ? `共 ${total} 篇待清理`
      : `共 ${total} 篇笔记`;

  return (
    <div className="app">
      <Sidebar
        folders={folders}
        stats={stats}
        view={view}
        expanded={expanded}
        searchQuery={searchQuery}
        searchInputRef={searchInputRef}
        onSearchChange={setSearchQuery}
        onSelectView={switchView}
        onToggleFolder={toggleFolder}
        onCreateFolder={(parentId, parentName) =>
          setDialog({ kind: 'create-folder', parentId, parentName })
        }
        onRenameFolder={(folder) => setDialog({ kind: 'rename-folder', folder })}
        onDeleteFolder={(folder) => setDialog({ kind: 'delete-folder', folder })}
        onDropNote={(noteId, folderId) => void moveNote(noteId, folderId)}
      />

      <NoteList
        mode={searchMode ? 'search' : 'notes'}
        heading={heading}
        subheading={subheading}
        notes={notes}
        hits={searchHits ?? []}
        loading={searchMode ? searching : notesLoading}
        selectedId={selectedId}
        isTrashView={view.kind === 'trash'}
        searchQuery={searchQuery}
        onCreate={() => void createNote()}
        onOpen={(id) => void openNote(id)}
        onStar={(note) => void handleStar(note)}
        onTrash={(note) => setDialog({ kind: 'trash-note', note })}
        onRestore={(note) => void restoreNote(note)}
        onDeleteForever={(note) => setDialog({ kind: 'delete-note', note })}
        onEmptyTrash={() => setDialog({ kind: 'empty-trash' })}
      />

      <EditorPane
        note={activeNote}
        folders={folders}
        loading={noteLoading}
        autoFocusTitle={autoFocusTitle}
        onChanged={handleNoteChanged}
        onRequestTrash={(note) => setDialog({ kind: 'trash-note', note })}
        onToast={notify}
        onCreate={() => void createNote()}
      />

      {dialog?.kind === 'create-folder' && (
        <FolderDialog
          title="新建文件夹"
          subtitle={dialog.parentName ? `创建在「${dialog.parentName}」下` : '创建一个新的顶层文件夹'}
          confirmText="创建"
          onSubmit={submitCreateFolder}
          onClose={() => setDialog(null)}
        />
      )}

      {dialog?.kind === 'rename-folder' && (
        <FolderDialog
          title="重命名文件夹"
          initialName={dialog.folder.name}
          confirmText="保存"
          onSubmit={submitRenameFolder}
          onClose={() => setDialog(null)}
        />
      )}

      {dialog?.kind === 'delete-folder' && (
        <ConfirmDialog
          title="删除文件夹"
          message={`「${dialog.folder.name}」及其子文件夹将被删除，文件夹内的笔记会移到回收站，可以之后恢复。`}
          confirmText="删除文件夹"
          danger
          onConfirm={confirmDeleteFolder}
          onClose={() => setDialog(null)}
        />
      )}

      {dialog?.kind === 'trash-note' && (
        <ConfirmDialog
          title="移到回收站"
          message={`「${noteDisplayTitle(dialog.note.title)}」将被移到回收站，可以随时恢复。`}
          confirmText="移到回收站"
          onConfirm={() => confirmTrash(dialog.note.id)}
          onClose={() => setDialog(null)}
        />
      )}

      {dialog?.kind === 'delete-note' && (
        <ConfirmDialog
          title="永久删除笔记"
          message={`「${noteDisplayTitle(dialog.note.title)}」将被永久删除，此操作无法撤销。`}
          confirmText="永久删除"
          danger
          onConfirm={() => confirmDeleteNote(dialog.note.id)}
          onClose={() => setDialog(null)}
        />
      )}

      {dialog?.kind === 'empty-trash' && (
        <ConfirmDialog
          title="清空回收站"
          message="回收站中的所有笔记将被永久删除，此操作无法撤销。"
          confirmText="清空回收站"
          danger
          onConfirm={confirmEmptyTrash}
          onClose={() => setDialog(null)}
        />
      )}

      <Toast toast={toast} />
    </div>
  );
}

export default App;
