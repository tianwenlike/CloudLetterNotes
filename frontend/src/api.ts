import type {
  Folder,
  FoldersResponse,
  Note,
  NoteSummary,
  NotesResponse,
  SaveNotePayload,
  SearchHit,
  ViewKind,
} from './types';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, { cache: 'no-store', ...init });
  } catch {
    throw new Error('无法连接本地服务，请确认后端仍在运行');
  }

  if (!response.ok) {
    let message = `请求失败 (${response.status})`;
    try {
      const data = (await response.json()) as { error?: string };
      if (data?.error) message = data.error;
    } catch {
      // 忽略非 JSON 错误响应
    }
    throw new Error(message);
  }

  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}

function jsonInit(method: string, body: unknown): RequestInit {
  return {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  };
}

export interface UploadResult {
  url: string;
  name: string;
  size: number;
}

export const api = {
  health: () => request<{ ok: boolean; data_dir: string; version: string }>('/api/health'),

  getFolders: () => request<FoldersResponse>('/api/folders'),

  createFolder: (name: string, parentId: number | null) =>
    request<Folder>('/api/folders', jsonInit('POST', { name, parent_id: parentId })),

  renameFolder: (id: number, name: string) =>
    request<Folder>(`/api/folders/${id}`, jsonInit('PATCH', { name })),

  deleteFolder: (id: number) =>
    request<{ ok: boolean; deleted_notes: number }>(`/api/folders/${id}`, { method: 'DELETE' }),

  listNotes: (view: ViewKind, folderId?: number) => {
    const params = new URLSearchParams({ view });
    if (folderId != null) params.set('folder_id', String(folderId));
    return request<NotesResponse>(`/api/notes?${params.toString()}`);
  },

  getNote: (id: number) => request<Note>(`/api/notes/${id}`),

  createNote: (folderId: number | null) =>
    request<Note>('/api/notes', jsonInit('POST', { folder_id: folderId })),

  saveNote: (id: number, payload: SaveNotePayload) =>
    request<Note>(`/api/notes/${id}`, jsonInit('PUT', payload)),

  setStarred: (id: number, value: boolean) =>
    request<Note>(`/api/notes/${id}/star`, jsonInit('POST', { value })),

  setTrashed: (id: number, value: boolean) =>
    request<Note>(`/api/notes/${id}/trash`, jsonInit('POST', { value })),

  moveNote: (id: number, folderId: number | null) =>
    request<Note>(`/api/notes/${id}/move`, jsonInit('POST', { folder_id: folderId })),

  deleteNote: (id: number) =>
    request<{ ok: boolean }>(`/api/notes/${id}`, { method: 'DELETE' }),

  emptyTrash: () =>
    request<{ ok: boolean; deleted: number }>('/api/trash', { method: 'DELETE' }),

  search: (query: string, folderId?: number) => {
    const params = new URLSearchParams({ q: query });
    if (folderId != null) params.set('folder_id', String(folderId));
    return request<{ notes: SearchHit[] }>(`/api/search?${params.toString()}`);
  },

  uploadImage: (file: File) => {
    const form = new FormData();
    form.append('file', file, file.name || 'image.png');
    return request<UploadResult>('/api/attachments', { method: 'POST', body: form });
  },
};

export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}

export function toSummary(note: Note): NoteSummary {
  return {
    id: note.id,
    folder_id: note.folder_id,
    folder_name: note.folder_name,
    title: note.title,
    preview: localPreview(note.content_text),
    is_starred: note.is_starred,
    is_trashed: note.is_trashed,
    created_at: note.created_at,
    updated_at: note.updated_at,
  };
}

export function localPreview(text: string, maxChars = 120): string {
  const collapsed = text.replace(/\s+/g, ' ').trim();
  const chars = Array.from(collapsed);
  return chars.length > maxChars ? `${chars.slice(0, maxChars).join('')}…` : collapsed;
}
