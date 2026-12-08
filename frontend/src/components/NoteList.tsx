import {
  FilePlus2,
  FileText,
  Loader2,
  Plus,
  RotateCcw,
  SearchX,
  Star,
  Trash2,
} from 'lucide-react';
import type { NoteSummary, SearchHit } from '../types';
import {
  folderDisplayName,
  formatUpdated,
  noteDisplayTitle,
  splitHighlighted,
} from '../utils';

interface NoteListProps {
  mode: 'notes' | 'search';
  heading: string;
  subheading: string;
  notes: NoteSummary[];
  hits: SearchHit[];
  loading: boolean;
  selectedId: number | null;
  isTrashView: boolean;
  searchQuery: string;
  onCreate: () => void;
  onOpen: (id: number) => void;
  onStar: (note: NoteSummary) => void;
  onTrash: (note: NoteSummary) => void;
  onRestore: (note: NoteSummary) => void;
  onDeleteForever: (note: NoteSummary) => void;
  onEmptyTrash: () => void;
}

function HighlightedText({ text }: { text: string }) {
  return (
    <>
      {splitHighlighted(text).map((part, index) =>
        part.highlight ? <mark key={index}>{part.text}</mark> : <span key={index}>{part.text}</span>,
      )}
    </>
  );
}

function ListSkeleton() {
  return (
    <div className="skeleton-list" aria-label="加载中">
      {[0, 1, 2, 3, 4].map((item) => (
        <div className="skeleton-item" key={item}>
          <div className="skeleton-line title" />
          <div className="skeleton-line" />
          <div className="skeleton-line short" />
        </div>
      ))}
    </div>
  );
}

function EmptyNotes({ isTrashView, onCreate }: { isTrashView: boolean; onCreate: () => void }) {
  return (
    <div className="list-empty">
      <span className="empty-icon">{isTrashView ? <Trash2 size={22} /> : <FileText size={22} />}</span>
      <h3>{isTrashView ? '回收站是空的' : '还没有笔记'}</h3>
      <p>{isTrashView ? '被删除的笔记会暂时放在这里。' : '记录一个想法，或者粘贴一段资料。'}</p>
      {!isTrashView && (
        <button type="button" className="btn btn-primary btn-small" onClick={onCreate}>
          <Plus size={14} />
          新建笔记
        </button>
      )}
    </div>
  );
}

export function NoteList({
  mode,
  heading,
  subheading,
  notes,
  hits,
  loading,
  selectedId,
  isTrashView,
  searchQuery,
  onCreate,
  onOpen,
  onStar,
  onTrash,
  onRestore,
  onDeleteForever,
  onEmptyTrash,
}: NoteListProps) {
  const searchMode = mode === 'search';
  const isEmpty = searchMode ? hits.length === 0 : notes.length === 0;

  return (
    <section className="notes-panel">
      <header className="list-head">
        <div className="list-heading">
          <h2>{heading}</h2>
          <p>{subheading}</p>
        </div>
        <div className="list-head-actions">
          {isTrashView && mode === 'notes' && notes.length > 0 && (
            <button type="button" className="text-button danger-text" onClick={onEmptyTrash}>
              清空
            </button>
          )}
          {!isTrashView && (
            <button type="button" className="new-note-button" onClick={onCreate} title="新建笔记 (Ctrl+N)">
              <FilePlus2 size={16} />
              <span>新建</span>
            </button>
          )}
        </div>
      </header>

      <div className="list-scroll">
        {loading && !searchMode ? (
          <ListSkeleton />
        ) : searchMode && loading ? (
          <div className="search-loading">
            <Loader2 size={17} className="spin" />
            正在搜索…
          </div>
        ) : isEmpty ? (
          searchMode ? (
            <div className="list-empty">
              <span className="empty-icon">
                <SearchX size={22} />
              </span>
              <h3>没有找到相关笔记</h3>
              <p>
                没有与「{searchQuery.trim()}」匹配的内容，换个关键词试试。
              </p>
            </div>
          ) : (
            <EmptyNotes isTrashView={isTrashView} onCreate={onCreate} />
          )
        ) : searchMode ? (
          <div className="note-list">
            {hits.map((hit) => (
              <article
                key={hit.id}
                className={`note-item search-hit ${selectedId === hit.id ? 'active' : ''}`}
                onClick={() => onOpen(hit.id)}
              >
                <div className="note-item-head">
                  <h3>{noteDisplayTitle(hit.title)}</h3>
                </div>
                <p className="search-snippet">
                  <HighlightedText text={hit.snippet} />
                </p>
                <div className="note-meta">
                  <span>{folderDisplayName(hit.folder_name)}</span>
                  <span className="meta-dot">·</span>
                  <span>{formatUpdated(hit.updated_at)}</span>
                  {hit.is_starred && (
                    <span className="starred-badge">
                      <Star size={11} fill="currentColor" /> 收藏
                    </span>
                  )}
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="note-list">
            {notes.map((note) => (
              <article
                key={note.id}
                className={`note-item ${selectedId === note.id ? 'active' : ''} ${note.is_starred ? 'has-star' : ''}`}
                onClick={() => onOpen(note.id)}
                draggable={!isTrashView}
                onDragStart={(event) => {
                  event.dataTransfer.setData('application/x-yunjian-note', String(note.id));
                  event.dataTransfer.effectAllowed = 'move';
                }}
              >
                <div className="note-item-head">
                  <h3>{noteDisplayTitle(note.title)}</h3>
                  <div className="note-actions">
                    {isTrashView ? (
                      <>
                        <button
                          type="button"
                          className="mini-icon-button"
                          title="恢复"
                          onClick={(event) => {
                            event.stopPropagation();
                            onRestore(note);
                          }}
                        >
                          <RotateCcw size={14} />
                        </button>
                        <button
                          type="button"
                          className="mini-icon-button danger-text"
                          title="永久删除"
                          onClick={(event) => {
                            event.stopPropagation();
                            onDeleteForever(note);
                          }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          className={`mini-icon-button star-button ${note.is_starred ? 'on' : ''}`}
                          title={note.is_starred ? '取消收藏' : '收藏'}
                          onClick={(event) => {
                            event.stopPropagation();
                            onStar(note);
                          }}
                        >
                          <Star size={14} fill={note.is_starred ? 'currentColor' : 'none'} />
                        </button>
                        <button
                          type="button"
                          className="mini-icon-button danger-text"
                          title="移到回收站"
                          onClick={(event) => {
                            event.stopPropagation();
                            onTrash(note);
                          }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </>
                    )}
                  </div>
                </div>
                {note.preview && <p className="note-preview">{note.preview}</p>}
                <div className="note-meta">
                  <span className="folder-pill">{folderDisplayName(note.folder_name)}</span>
                  <span className="meta-dot">·</span>
                  <span>{formatUpdated(note.updated_at)}</span>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
