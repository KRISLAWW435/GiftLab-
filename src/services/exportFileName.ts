import {
  AUTHOR_NAME_STORAGE_KEY,
  type ConstellationProject,
} from '../types/project';

export function readSavedAuthorName(): string {
  if (typeof window === 'undefined') return '';
  try {
    return (window.localStorage.getItem(AUTHOR_NAME_STORAGE_KEY) ?? '').trim();
  } catch {
    return '';
  }
}

export function saveAuthorName(name: string): void {
  if (typeof window === 'undefined') return;
  try {
    const trimmed = name.trim();
    if (trimmed) {
      window.localStorage.setItem(AUTHOR_NAME_STORAGE_KEY, trimmed);
    } else {
      window.localStorage.removeItem(AUTHOR_NAME_STORAGE_KEY);
    }
  } catch {
    // ignore storage access issues
  }
}

export function resolveExportAuthorName(
  project: Pick<ConstellationProject, 'authorName'>,
  explicitAuthorName?: string,
): string {
  return (
    explicitAuthorName?.trim() ||
    readSavedAuthorName() ||
    project.authorName?.trim() ||
    ''
  );
}

function sanitizeZipPart(name: string): string {
  return name
    .trim()
    .replace(/[\\/:*?"<>|]+/g, '')
    .replace(/\s+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function sanitizeFileSlugPart(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-zа-яё0-9]+/gi, '-')
    .replace(/^-+|-+$/g, '');
}

export function buildZipFileName(
  project: Pick<ConstellationProject, 'title' | 'authorName'>,
  explicitAuthorName?: string,
): string {
  const authorPart = sanitizeZipPart(
    resolveExportAuthorName(project, explicitAuthorName),
  );
  const titlePart = sanitizeZipPart(project.title) || 'Моё_созвездие';
  return authorPart ? `${authorPart}_${titlePart}.zip` : `${titlePart}.zip`;
}

export function buildVideoFileName(
  project: Pick<ConstellationProject, 'title' | 'recipientName' | 'authorName'>,
  explicitAuthorName?: string,
): string {
  const authorSlug = sanitizeFileSlugPart(
    resolveExportAuthorName(project, explicitAuthorName),
  );
  const titleSlug =
    sanitizeFileSlugPart(project.title || project.recipientName || 'gift') ||
    'constellation-gift';
  return authorSlug
    ? `${authorSlug}-${titleSlug}-phone-720p.mp4`
    : `${titleSlug}-phone-720p.mp4`;
}
