import type { Folder, FolderOption } from './types';

export interface FolderNode {
  folder: Folder;
  children: FolderNode[];
}

export function buildFolderTree(folders: Folder[]): FolderNode[] {
  const map = new Map<number, FolderNode>();
  folders.forEach((folder) => map.set(folder.id, { folder, children: [] }));
  const roots: FolderNode[] = [];
  folders.forEach((folder) => {
    const node = map.get(folder.id);
    if (!node) return;
    const parent = folder.parent_id != null ? map.get(folder.parent_id) : undefined;
    if (parent) parent.children.push(node);
    else roots.push(node);
  });
  return roots;
}

export function flattenFolders(folders: Folder[]): FolderOption[] {
  const result: FolderOption[] = [];
  const walk = (nodes: FolderNode[], depth: number) => {
    nodes.forEach((node) => {
      result.push({ id: node.folder.id, name: node.folder.name, depth });
      walk(node.children, depth + 1);
    });
  };
  walk(buildFolderTree(folders), 0);
  return result;
}

export function collectFolderIds(folders: Folder[], rootId: number): Set<number> {
  const result = new Set<number>();
  const byParent = new Map<number | null, Folder[]>();
  folders.forEach((folder) => {
    const key = folder.parent_id;
    const list = byParent.get(key) ?? [];
    list.push(folder);
    byParent.set(key, list);
  });
  const walk = (id: number) => {
    result.add(id);
    (byParent.get(id) ?? []).forEach((child) => walk(child.id));
  };
  walk(rootId);
  return result;
}

export function countChars(text: string): number {
  return Array.from(text.replace(/\s+/g, '')).length;
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

export function formatClock(date: Date): string {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function formatUpdated(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const now = new Date();
  if (date.toDateString() === now.toDateString()) {
    return `今天 ${formatClock(date)}`;
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) {
    return `昨天 ${formatClock(date)}`;
  }
  if (date.getFullYear() === now.getFullYear()) {
    return `${date.getMonth() + 1}月${date.getDate()}日`;
  }
  return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`;
}

export function formatFullTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日 ${formatClock(date)}`;
}

export function normalizeUrl(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  if (/^(https?:\/\/|mailto:)/i.test(value)) return value;
  if (/^[\w.-]+\.[a-z]{2,}([/?#].*)?$/i.test(value)) return `https://${value}`;
  return null;
}

export function noteDisplayTitle(title: string): string {
  const trimmed = title.trim();
  return trimmed.length > 0 ? trimmed : '无标题笔记';
}

export function folderDisplayName(name: string | null | undefined): string {
  return name && name.trim() ? name : '未分类';
}

/** 把后端返回的 \u0001命中\u0002 摘要切分为可渲染片段。 */
export function splitHighlighted(text: string): Array<{ text: string; highlight: boolean }> {
  const parts = text.split(/(\u0001[^\u0002]*\u0002)/g);
  return parts
    .filter((part) => part.length > 0)
    .map((part) =>
      part.startsWith('\u0001') && part.endsWith('\u0002')
        ? { text: part.slice(1, -1), highlight: true }
        : { text: part, highlight: false },
    );
}
