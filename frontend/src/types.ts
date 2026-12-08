export interface Folder {
  id: number;
  name: string;
  parent_id: number | null;
  sort_order: number;
  note_count: number;
  created_at: string;
  updated_at: string;
}

export interface Stats {
  total: number;
  starred: number;
  trash: number;
}

export interface FoldersResponse {
  folders: Folder[];
  stats: Stats;
}

export interface NoteSummary {
  id: number;
  folder_id: number | null;
  folder_name: string | null;
  title: string;
  preview: string;
  is_starred: boolean;
  is_trashed: boolean;
  created_at: string;
  updated_at: string;
}

export interface Note extends NoteSummary {
  content: string;
  content_text: string;
}

export interface SearchHit {
  id: number;
  folder_id: number | null;
  folder_name: string | null;
  title: string;
  snippet: string;
  is_starred: boolean;
  updated_at: string;
}

export type ViewKind = 'all' | 'starred' | 'trash' | 'folder';

export interface View {
  kind: ViewKind;
  folderId?: number;
}

export interface NotesResponse {
  notes: NoteSummary[];
  total: number;
}

export interface SaveNotePayload {
  title: string;
  content: string;
  content_text: string;
  folder_id: number | null;
}

export type SaveStatus = 'saved' | 'dirty' | 'saving' | 'error';

export interface FolderOption {
  id: number;
  name: string;
  depth: number;
}
