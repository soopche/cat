export interface SavedSpeedText {
  id: string;
  title: string;
  text: string;
  createdAt: string;
}

export const SAVED_SPEED_TEXTS_STORAGE_KEY = 'typecat_saved_speed_texts_v1';
export const MAX_SAVED_SPEED_TEXTS = 50;
export const MAX_SAVED_TITLE_LENGTH = 60;
export const MAX_SAVED_TEXT_LENGTH = 1500;

export function sanitizeSavedSpeedTextBody(raw: string): string {
  return raw
    .replace(/\r\n/g, ' ')
    .replace(/\n/g, ' ')
    .replace(/[—–−]/g, '-')
    .replace(/[«»„“”"]/g, '"')
    .replace(/\u00A0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_SAVED_TEXT_LENGTH);
}

export function normalizeSavedSpeedTextTitle(rawTitle: string, sanitizedText: string): string {
  const cleanTitle = rawTitle.replace(/\s+/g, ' ').trim().slice(0, MAX_SAVED_TITLE_LENGTH);
  if (cleanTitle.length > 0) return cleanTitle;

  const words = sanitizedText.split(/\s+/).filter(Boolean).slice(0, 4).join(' ');
  const derived = words.replace(/[.,!?:;]+$/, '').trim().slice(0, MAX_SAVED_TITLE_LENGTH);
  return derived || 'Мой текст';
}

export function createSavedSpeedText(
  rawTitle: string,
  rawText: string,
  nowMs: number = Date.now()
): SavedSpeedText | null {
  const text = sanitizeSavedSpeedTextBody(rawText);
  if (!text) return null;
  const title = normalizeSavedSpeedTextTitle(rawTitle, text);
  const rand = Math.random().toString(36).slice(2, 7);
  return {
    id: `saved_${nowMs}_${rand}`,
    title,
    text,
    createdAt: new Date(nowMs).toISOString(),
  };
}

export function sanitizeSavedSpeedTextList(rawList: unknown): SavedSpeedText[] {
  if (!Array.isArray(rawList)) return [];
  const seen = new Set<string>();
  const result: SavedSpeedText[] = [];

  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim().slice(0, 80) : '';
    const text = typeof obj.text === 'string' ? sanitizeSavedSpeedTextBody(obj.text) : '';
    if (!id || !text || seen.has(id)) continue;
    seen.add(id);
    const title = normalizeSavedSpeedTextTitle(typeof obj.title === 'string' ? obj.title : '', text);
    const createdAt =
      typeof obj.createdAt === 'string' && obj.createdAt.trim()
        ? obj.createdAt
        : new Date().toISOString();
    result.push({ id, title, text, createdAt });
    if (result.length >= MAX_SAVED_SPEED_TEXTS) break;
  }

  return result;
}

export function mergeSavedSpeedTexts(
  localItems: SavedSpeedText[],
  cloudItems: SavedSpeedText[]
): SavedSpeedText[] {
  const byId = new Map<string, SavedSpeedText>();
  for (const item of [...localItems, ...cloudItems]) {
    if (!item.id || !item.text) continue;
    if (!byId.has(item.id)) {
      byId.set(item.id, item);
    }
  }
  return Array.from(byId.values())
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, MAX_SAVED_SPEED_TEXTS);
}

export function loadLocalSavedSpeedTexts(): SavedSpeedText[] {
  try {
    const raw = localStorage.getItem(SAVED_SPEED_TEXTS_STORAGE_KEY);
    if (!raw) return [];
    return sanitizeSavedSpeedTextList(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function saveLocalSavedSpeedTexts(items: SavedSpeedText[]): void {
  try {
    const safe = sanitizeSavedSpeedTextList(items);
    localStorage.setItem(SAVED_SPEED_TEXTS_STORAGE_KEY, JSON.stringify(safe));
  } catch {
    // Ignore storage quota errors
  }
}
