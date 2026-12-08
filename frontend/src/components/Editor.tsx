import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import type { Editor } from '@tiptap/core';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import UnderlineExt from '@tiptap/extension-underline';
import LinkExt from '@tiptap/extension-link';
import ImageExt from '@tiptap/extension-image';
import Placeholder from '@tiptap/extension-placeholder';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import Highlight from '@tiptap/extension-highlight';
import {
  AlertCircle,
  Bold,
  Check,
  ChevronDown,
  Circle,
  Code2,
  Feather,
  Folder,
  Highlighter,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListChecks,
  ListOrdered,
  Loader2,
  Minus,
  Plus,
  Quote,
  Redo2,
  SquareCode,
  Star,
  Strikethrough,
  Trash2,
  Underline as UnderlineIcon,
  Undo2,
} from 'lucide-react';
import { api, errorMessage, localPreview } from '../api';
import type { Folder as FolderType, Note, SaveStatus, View } from '../types';
import { countChars, flattenFolders, formatClock, formatFullTime } from '../utils';
import { LinkDialog } from './LinkDialog';

interface EditorPaneProps {
  note: Note | null;
  folders: FolderType[];
  loading: boolean;
  autoFocusTitle: boolean;
  onChanged: (note: Note) => void;
  onRequestTrash: (note: Note) => void;
  onToast: (message: string, kind?: 'info' | 'error') => void;
  onCreate: () => void;
}

interface ToolButtonProps {
  title: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
  className?: string;
}

function ToolButton({ title, active, disabled, onClick, children, className = '' }: ToolButtonProps) {
  return (
    <button
      type="button"
      className={`tool-button ${active ? 'active' : ''} ${className}`}
      title={title}
      aria-label={title}
      disabled={disabled}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

function EditorToolbar({
  editor,
  onOpenLink,
  onPickImage,
}: {
  editor: Editor;
  onOpenLink: () => void;
  onPickImage: () => void;
}) {
  const [, forceUpdate] = useReducer((value: number) => value + 1, 0);

  useEffect(() => {
    const update = () => forceUpdate();
    editor.on('selectionUpdate', update);
    editor.on('transaction', update);
    return () => {
      editor.off('selectionUpdate', update);
      editor.off('transaction', update);
    };
  }, [editor]);

  return (
    <div className="editor-toolbar">
      <div className="toolbar-group">
        <ToolButton title="撤销 (Ctrl+Z)" onClick={() => editor.chain().focus().undo().run()}>
          <Undo2 size={16} />
        </ToolButton>
        <ToolButton title="重做 (Ctrl+Shift+Z)" onClick={() => editor.chain().focus().redo().run()}>
          <Redo2 size={16} />
        </ToolButton>
      </div>
      <div className="toolbar-sep" />
      <div className="toolbar-group">
        {([1, 2, 3] as const).map((level) => (
          <ToolButton
            key={level}
            title={`${level} 级标题`}
            className="tool-text"
            active={editor.isActive('heading', { level })}
            onClick={() => editor.chain().focus().toggleHeading({ level }).run()}
          >
            H{level}
          </ToolButton>
        ))}
      </div>
      <div className="toolbar-sep" />
      <div className="toolbar-group">
        <ToolButton
          title="加粗 (Ctrl+B)"
          active={editor.isActive('bold')}
          onClick={() => editor.chain().focus().toggleBold().run()}
        >
          <Bold size={16} />
        </ToolButton>
        <ToolButton
          title="斜体 (Ctrl+I)"
          active={editor.isActive('italic')}
          onClick={() => editor.chain().focus().toggleItalic().run()}
        >
          <Italic size={16} />
        </ToolButton>
        <ToolButton
          title="下划线 (Ctrl+U)"
          active={editor.isActive('underline')}
          onClick={() => editor.chain().focus().toggleUnderline().run()}
        >
          <UnderlineIcon size={16} />
        </ToolButton>
        <ToolButton
          title="删除线"
          active={editor.isActive('strike')}
          onClick={() => editor.chain().focus().toggleStrike().run()}
        >
          <Strikethrough size={16} />
        </ToolButton>
        <ToolButton
          title="高亮"
          active={editor.isActive('highlight')}
          onClick={() => editor.chain().focus().toggleHighlight().run()}
        >
          <Highlighter size={16} />
        </ToolButton>
        <ToolButton
          title="行内代码"
          active={editor.isActive('code')}
          onClick={() => editor.chain().focus().toggleCode().run()}
        >
          <Code2 size={16} />
        </ToolButton>
      </div>
      <div className="toolbar-sep" />
      <div className="toolbar-group">
        <ToolButton
          title="无序列表"
          active={editor.isActive('bulletList')}
          onClick={() => editor.chain().focus().toggleBulletList().run()}
        >
          <List size={16} />
        </ToolButton>
        <ToolButton
          title="有序列表"
          active={editor.isActive('orderedList')}
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
        >
          <ListOrdered size={16} />
        </ToolButton>
        <ToolButton
          title="任务清单"
          active={editor.isActive('taskList')}
          onClick={() => editor.chain().focus().toggleTaskList().run()}
        >
          <ListChecks size={16} />
        </ToolButton>
        <ToolButton
          title="引用"
          active={editor.isActive('blockquote')}
          onClick={() => editor.chain().focus().toggleBlockquote().run()}
        >
          <Quote size={16} />
        </ToolButton>
        <ToolButton
          title="代码块"
          active={editor.isActive('codeBlock')}
          onClick={() => editor.chain().focus().toggleCodeBlock().run()}
        >
          <SquareCode size={16} />
        </ToolButton>
        <ToolButton
          title="分割线"
          onClick={() => editor.chain().focus().setHorizontalRule().run()}
        >
          <Minus size={16} />
        </ToolButton>
      </div>
      <div className="toolbar-sep" />
      <div className="toolbar-group">
        <ToolButton title="添加链接" onClick={onOpenLink} active={editor.isActive('link')}>
          <Link2 size={16} />
        </ToolButton>
        <ToolButton title="插入图片" onClick={onPickImage}>
          <ImagePlus size={16} />
        </ToolButton>
      </div>
    </div>
  );
}

function EmptyEditor({ onCreate }: { onCreate: () => void }) {
  return (
    <div className="editor-empty">
      <div className="empty-illustration">
        <div className="empty-cloud cloud-one" />
        <div className="empty-cloud cloud-two" />
        <span className="empty-feather">
          <Feather size={34} />
        </span>
      </div>
      <h2>选择一篇笔记开始</h2>
      <p>或者新建一篇空白笔记。文字、链接和图片都会保存在本机。</p>
      <button type="button" className="btn btn-primary" onClick={onCreate}>
        <Plus size={16} />
        新建笔记
      </button>
      <div className="empty-shortcuts">
        <span>
          <kbd>Ctrl</kbd>
          <kbd>N</kbd> 新建
        </span>
        <span>
          <kbd>Ctrl</kbd>
          <kbd>K</kbd> 搜索
        </span>
        <span>
          <kbd>Ctrl</kbd>
          <kbd>S</kbd> 保存
        </span>
      </div>
    </div>
  );
}

function imageFilesFrom(data: DataTransfer | null): File[] {
  if (!data) return [];
  const files = Array.from(data.files ?? []).filter((file) => file.type.startsWith('image/'));
  if (files.length > 0) return files;
  if (data.items) {
    for (const item of Array.from(data.items)) {
      if (item.kind === 'file' && item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) files.push(file);
      }
    }
  }
  return files;
}

const MAX_IMAGE_BYTES = 20 * 1024 * 1024;

function NoteEditor({
  note,
  folders,
  autoFocusTitle,
  onChanged,
  onRequestTrash,
  onToast,
}: Omit<EditorPaneProps, 'loading' | 'onCreate' | 'note'> & { note: Note }) {
  const [title, setTitle] = useState(note.title);
  const [folderId, setFolderId] = useState<number | null>(note.folder_id);
  const [starred, setStarred] = useState(note.is_starred);
  const [status, setStatus] = useState<SaveStatus>('saved');
  const [savedAt, setSavedAt] = useState<Date | null>(new Date(note.updated_at));
  const [charCount, setCharCount] = useState(() => countChars(note.content_text));
  const [rev, setRev] = useState(0);
  const [uploading, setUploading] = useState(0);
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkInitial, setLinkInitial] = useState('');

  const titleInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const editorRef = useRef<Editor | null>(null);
  const dirtyRef = useRef(false);
  const savingRef = useRef(false);
  const revRef = useRef(0);
  const titleRef = useRef(title);
  const folderRef = useRef(folderId);
  const contentRef = useRef({ html: note.content, text: note.content_text });
  const onChangedRef = useRef(onChanged);

  titleRef.current = title;
  folderRef.current = folderId;
  onChangedRef.current = onChanged;

  const markDirty = useCallback(() => {
    revRef.current += 1;
    dirtyRef.current = true;
    setRev(revRef.current);
    setStatus('dirty');
  }, []);

  const uploadRef = useRef<(files: File[]) => void>(() => {});

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
        codeBlock: { HTMLAttributes: { class: 'code-block' } },
      }),
      UnderlineExt,
      Highlight,
      LinkExt.configure({
        openOnClick: false,
        autolink: true,
        linkOnPaste: true,
        HTMLAttributes: { rel: 'noopener noreferrer', target: '_blank' },
      }),
      ImageExt.configure({
        inline: false,
        allowBase64: false,
        HTMLAttributes: { class: 'note-image' },
      }),
      Placeholder.configure({ placeholder: '开始记录你的想法…' }),
      TaskList,
      TaskItem.configure({ nested: true }),
    ],
    content: note.content,
    editorProps: {
      attributes: { class: 'prose', spellcheck: 'false' },
      handlePaste: (_view, event) => {
        const images = imageFilesFrom(event.clipboardData);
        if (images.length > 0) {
          event.preventDefault();
          uploadRef.current(images);
          return true;
        }
        return false;
      },
      handleDrop: (_view, event, _slice, moved) => {
        if (moved) return false;
        const images = imageFilesFrom(event.dataTransfer);
        if (images.length > 0) {
          event.preventDefault();
          uploadRef.current(images);
          return true;
        }
        return false;
      },
    },
    onUpdate: ({ editor: currentEditor }) => {
      contentRef.current = {
        html: currentEditor.getHTML(),
        text: currentEditor.getText(),
      };
      setCharCount(countChars(contentRef.current.text));
      markDirty();
    },
  });

  useEffect(() => {
    editorRef.current = editor;
    if (editor) setCharCount(countChars(editor.getText()));
  }, [editor]);

  const saveNow = useCallback(async () => {
    if (!dirtyRef.current || savingRef.current) return;
    savingRef.current = true;
    const revAtStart = revRef.current;
    setStatus('saving');
    try {
      const saved = await api.saveNote(note.id, {
        title: titleRef.current,
        content: contentRef.current.html,
        content_text: contentRef.current.text,
        folder_id: folderRef.current,
      });
      onChanged(saved);
      setSavedAt(new Date());
      if (revRef.current === revAtStart) {
        dirtyRef.current = false;
        setStatus('saved');
      } else {
        setStatus('dirty');
      }
    } catch (error) {
      setStatus('error');
      onToast(errorMessage(error), 'error');
    } finally {
      savingRef.current = false;
      if (dirtyRef.current && revRef.current !== revAtStart) {
        window.setTimeout(() => {
          void saveNowRef.current();
        }, 350);
      }
    }
  }, [note.id, onChanged, onToast]);

  const saveNowRef = useRef(saveNow);
  useEffect(() => {
    saveNowRef.current = saveNow;
  }, [saveNow]);

  useEffect(() => {
    if (!dirtyRef.current) return;
    const timer = window.setTimeout(() => {
      void saveNowRef.current();
    }, 650);
    return () => window.clearTimeout(timer);
  }, [rev, title, folderId]);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        void saveNowRef.current();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  useEffect(() => {
    const id = note.id;
    return () => {
      if (!dirtyRef.current) return;
      void api
        .saveNote(id, {
          title: titleRef.current,
          content: contentRef.current.html,
          content_text: contentRef.current.text,
          folder_id: folderRef.current,
        })
        .then((saved) => onChangedRef.current(saved))
        .catch(() => {
          // 文件夹可能刚被删除，退回到“未分类”再尝试一次，避免丢失最后的修改。
          if (folderRef.current === null) return;
          void api
            .saveNote(id, {
              title: titleRef.current,
              content: contentRef.current.html,
              content_text: contentRef.current.text,
              folder_id: null,
            })
            .then((saved) => onChangedRef.current(saved))
            .catch(() => {});
        });
    };
  }, [note.id]);

  useEffect(() => {
    if (autoFocusTitle) {
      titleInputRef.current?.focus();
      titleInputRef.current?.select();
    }
  }, [autoFocusTitle]);

  const handleFiles = useCallback(
    async (files: File[]) => {
      const images = files.filter((file) => file.type.startsWith('image/'));
      if (images.length === 0) {
        onToast('请选择图片文件', 'error');
        return;
      }
      setUploading((value) => value + images.length);
      for (const file of images) {
        if (file.size > MAX_IMAGE_BYTES) {
          onToast(`图片「${file.name || '剪贴板图片'}」超过 20MB，已跳过`, 'error');
          setUploading((value) => Math.max(0, value - 1));
          continue;
        }
        try {
          const result = await api.uploadImage(file);
          editorRef.current?.chain().focus().setImage({ src: result.url, alt: result.name }).run();
        } catch (error) {
          onToast(errorMessage(error), 'error');
        } finally {
          setUploading((value) => Math.max(0, value - 1));
        }
      }
    },
    [onToast],
  );

  useEffect(() => {
    uploadRef.current = handleFiles;
  }, [handleFiles]);

  const toggleStar = async () => {
    try {
      const updated = await api.setStarred(note.id, !starred);
      setStarred(updated.is_starred);
      onChanged(updated);
    } catch (error) {
      onToast(errorMessage(error), 'error');
    }
  };

  const changeFolder = async (raw: string) => {
    const next = raw ? Number(raw) : null;
    if (next === folderId) return;
    const previous = folderId;
    setFolderId(next);
    folderRef.current = next;
    try {
      const updated = await api.moveNote(note.id, next);
      onChanged(updated);
      onToast(`已移动到「${updated.folder_name ?? '未分类'}」`);
    } catch (error) {
      setFolderId(previous);
      folderRef.current = previous;
      onToast(errorMessage(error), 'error');
    }
  };

  const openLinkDialog = () => {
    if (!editor) return;
    setLinkInitial((editor.getAttributes('link').href as string | undefined) ?? '');
    setLinkOpen(true);
  };

  const applyLink = (url: string) => {
    if (!editor) return;
    if (!url) {
      editor.chain().focus().extendMarkRange('link').unsetLink().run();
    } else if (editor.isActive('link') || !editor.state.selection.empty) {
      editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run();
    } else {
      editor
        .chain()
        .focus()
        .insertContent({
          type: 'text',
          text: url,
          marks: [{ type: 'link', attrs: { href: url } }],
        })
        .run();
    }
    setLinkOpen(false);
  };

  const folderOptions = useMemo(() => flattenFolders(folders), [folders]);
  const currentFolderName =
    folderOptions.find((option) => option.id === folderId)?.name ?? '未分类';

  const trashRequest = () => {
    onRequestTrash({
      ...note,
      title: titleRef.current,
      content: contentRef.current.html,
      content_text: contentRef.current.text,
      folder_id: folderId,
      folder_name: currentFolderName,
      is_starred: starred,
      preview: localPreview(contentRef.current.text),
    });
  };

  const statusLabel =
    status === 'saving'
      ? '保存中…'
      : status === 'dirty'
        ? '未保存'
        : status === 'error'
          ? '保存失败'
          : savedAt
            ? `已保存 ${formatClock(savedAt)}`
            : '已保存';

  return (
    <div className="editor">
      <div className="editor-topbar">
        <label className="folder-select" title="移动笔记">
          <Folder size={14} />
          <select value={folderId === null ? '' : String(folderId)} onChange={(event) => void changeFolder(event.target.value)}>
            <option value="">未分类</option>
            {folderOptions.map((option) => (
              <option key={option.id} value={option.id}>
                {`${'\u3000'.repeat(option.depth)}${option.name}`}
              </option>
            ))}
          </select>
          <ChevronDown size={13} className="select-caret" />
        </label>

        <div className="editor-actions">
          <span className={`save-indicator ${status}`}>
            {status === 'saving' ? (
              <Loader2 size={13} className="spin" />
            ) : status === 'error' ? (
              <AlertCircle size={13} />
            ) : status === 'dirty' ? (
              <Circle size={9} fill="currentColor" />
            ) : (
              <Check size={13} />
            )}
            {statusLabel}
          </span>
          <button
            type="button"
            className={`icon-button star-toggle ${starred ? 'active' : ''}`}
            title={starred ? '取消收藏' : '收藏这篇笔记'}
            onClick={() => void toggleStar()}
          >
            <Star size={17} fill={starred ? 'currentColor' : 'none'} />
          </button>
          <button
            type="button"
            className="icon-button danger-hover"
            title="移到回收站"
            onClick={trashRequest}
          >
            <Trash2 size={17} />
          </button>
        </div>
      </div>

      <div className="editor-scroll">
        <div className="editor-page">
          <input
            ref={titleInputRef}
            className="note-title-input"
            value={title}
            placeholder="无标题笔记"
            maxLength={300}
            onChange={(event) => {
              setTitle(event.target.value);
              markDirty();
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                editor?.commands.focus('start');
              }
            }}
          />
          <div className="note-submeta">
            <span>{formatFullTime(note.created_at)} 创建</span>
            <span className="meta-dot">·</span>
            <span>{charCount} 字</span>
            {uploading > 0 && (
              <>
                <span className="meta-dot">·</span>
                <span className="uploading-note">
                  <Loader2 size={12} className="spin" />
                  正在上传 {uploading} 张图片…
                </span>
              </>
            )}
          </div>

          {editor && (
            <>
              <EditorToolbar
                editor={editor}
                onOpenLink={openLinkDialog}
                onPickImage={() => fileInputRef.current?.click()}
              />
              <div className="editor-body">
                <EditorContent editor={editor} />
              </div>
            </>
          )}

          <div className="editor-foot">
            <span>{charCount} 字</span>
            <span className="meta-dot">·</span>
            <span>内容自动保存在本机</span>
          </div>
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(event) => {
          const files = Array.from(event.currentTarget.files ?? []);
          event.currentTarget.value = '';
          if (files.length > 0) void handleFiles(files);
        }}
      />

      {linkOpen && (
        <LinkDialog
          initialUrl={linkInitial}
          hasSelection={editor ? !editor.state.selection.empty : false}
          onApply={applyLink}
          onClose={() => setLinkOpen(false)}
        />
      )}
    </div>
  );
}

export function EditorPane({
  note,
  folders,
  loading,
  autoFocusTitle,
  onChanged,
  onRequestTrash,
  onToast,
  onCreate,
}: EditorPaneProps) {
  if (!note) {
    if (loading) {
      return (
        <div className="editor-pane">
          <div className="editor-loading">
            <Loader2 size={20} className="spin" />
            正在打开笔记…
          </div>
        </div>
      );
    }
    return (
      <div className="editor-pane">
        <EmptyEditor onCreate={onCreate} />
      </div>
    );
  }

  return (
    <div className="editor-pane">
      {loading && <div className="editor-progress" />}
      <NoteEditor
        key={note.id}
        note={note}
        folders={folders}
        autoFocusTitle={autoFocusTitle}
        onChanged={onChanged}
        onRequestTrash={onRequestTrash}
        onToast={onToast}
      />
    </div>
  );
}
