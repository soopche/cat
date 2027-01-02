import type { PetDictationFormat } from './mqttCoopRoom';

export type SpeedTextChunkMode = 'sentence' | 'two_words' | 'one_word';

export interface TextDictationChunk {
  text: string;
  startIndex: number;
  endIndex: number;
}

export const SPEED_CHUNK_OPTIONS: readonly {
  id: SpeedTextChunkMode;
  label: string;
  shortLabel: string;
  description: string;
}[] = [
  {
    id: 'sentence',
    label: 'Предложение',
    shortLabel: 'Предл.',
    description: 'Диктор озвучивает по одному предложению',
  },
  {
    id: 'two_words',
    label: '2 слова',
    shortLabel: '2 слова',
    description: 'Диктор озвучивает по два слова за раз',
  },
  {
    id: 'one_word',
    label: '1 слово',
    shortLabel: '1 слово',
    description: 'Диктор озвучивает по одному слову',
  },
] as const;

export function isValidSpeedChunkMode(val: unknown): val is SpeedTextChunkMode {
  return val === 'sentence' || val === 'two_words' || val === 'one_word';
}

export function getSpeedChunkLabel(mode: SpeedTextChunkMode): string {
  return SPEED_CHUNK_OPTIONS.find((o) => o.id === mode)?.label ?? 'Предложение';
}

/**
 * Splits a sanitized typing text into contiguous non-empty dictation chunks
 * with exact [startIndex, endIndex) offsets referencing the original string.
 */
export function splitTextIntoDictationChunks(
  text: string,
  chunkMode: SpeedTextChunkMode
): TextDictationChunk[] {
  const clean = text.trim();
  if (!clean) return [];

  if (chunkMode === 'sentence') {
    const chunks: TextDictationChunk[] = [];
    const regex = /[^.!?]+[.!?…]*/g;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(text)) !== null) {
      const raw = match[0];
      const leadingSpaces = raw.length - raw.trimStart().length;
      const trimmed = raw.trim();
      if (!trimmed) continue;
      const startIndex = match.index + leadingSpaces;
      const endIndex = startIndex + trimmed.length;
      chunks.push({ text: trimmed, startIndex, endIndex });
    }
    if (chunks.length > 0) return chunks;
    const startIndex = text.indexOf(clean);
    return [{ text: clean, startIndex: Math.max(0, startIndex), endIndex: Math.max(0, startIndex) + clean.length }];
  }

  // Extract individual word tokens with exact offsets
  const wordTokens: { text: string; startIndex: number; endIndex: number }[] = [];
  const wordRegex = /\S+/g;
  let m: RegExpExecArray | null;
  while ((m = wordRegex.exec(text)) !== null) {
    wordTokens.push({
      text: m[0],
      startIndex: m.index,
      endIndex: m.index + m[0].length,
    });
  }

  if (wordTokens.length === 0) return [];

  const groupSize = chunkMode === 'two_words' ? 2 : 1;
  const chunks: TextDictationChunk[] = [];
  for (let i = 0; i < wordTokens.length; i += groupSize) {
    const first = wordTokens[i];
    const last = wordTokens[Math.min(wordTokens.length - 1, i + groupSize - 1)];
    chunks.push({
      text: text.slice(first.startIndex, last.endIndex),
      startIndex: first.startIndex,
      endIndex: last.endIndex,
    });
  }
  return chunks;
}

/**
 * Finds the active chunk index for a given typed character cursor offset.
 * If the cursor sits on a space right between chunks, advances cleanly to the next chunk.
 */
export function findChunkIndexForOffset(
  chunks: TextDictationChunk[],
  charOffset: number
): number {
  if (chunks.length === 0) return 0;
  for (let i = 0; i < chunks.length; i++) {
    if (charOffset < chunks[i].endIndex) {
      return i;
    }
  }
  return chunks.length - 1;
}

export function getDictationBadgeLabel(
  format?: PetDictationFormat,
  chunkMode?: SpeedTextChunkMode
): string | null {
  if (!format || format === 'off') return null;
  const base = format === 'guided' ? '🎧 Диктант' : '📝 Своб. диктант';
  if (chunkMode) {
    return `${base} (${getSpeedChunkLabel(chunkMode)})`;
  }
  return base;
}

const RUSSIAN_SEPARATED_PREPOSITIONS = new Set([
  // 1-letter prepositions
  'в', 'к', 'о', 'с', 'у',
  // 2-letter prepositions
  'во', 'до', 'за', 'из', 'ко', 'на', 'об', 'от', 'по', 'со',
  // 3-letter prepositions
  'без', 'для', 'изо', 'над', 'обо', 'под', 'при', 'про',
]);

interface SpeechToken {
  type: 'word' | 'punct';
  text: string;
  isPreposition?: boolean;
  isSentenceEnd?: boolean;
}

/**
 * Formats a Speed Text dictation chunk for the existing Russian TTS narrator:
 * - Verbalizes punctuation marks (точка, запятая, восклицательный знак, вопросительный знак, etc.)
 *   so children know exactly when to type them.
 * - Inserts clear silent TTS pauses around short Russian prepositions (в, у, на, к, с, по, ...)
 *   so the narrator never blends them into adjacent words.
 */
export function formatSpeedDictationSpeech(chunkText: string): string {
  const trimmed = chunkText.trim();
  if (!trimmed) return '';

  const tokens: SpeechToken[] = [];
  const tokenRegex = /(\.{3}|…|\s+[—–-]\s+|[.,!?:;"«»]|[А-Яа-яЁёA-Za-z0-9]+(?:-[А-Яа-яЁёA-Za-z0-9]+)*)/g;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(trimmed)) !== null) {
    const raw = match[0];

    if (raw === '...' || raw === '…') {
      tokens.push({ type: 'punct', text: 'многоточие', isSentenceEnd: true });
    } else if (/^\s+[—–-]\s+$/.test(raw)) {
      tokens.push({ type: 'punct', text: 'тире', isSentenceEnd: false });
    } else if (raw === ',') {
      tokens.push({ type: 'punct', text: 'запятая', isSentenceEnd: false });
    } else if (raw === '.') {
      tokens.push({ type: 'punct', text: 'точка', isSentenceEnd: true });
    } else if (raw === '!') {
      tokens.push({ type: 'punct', text: 'восклицательный знак', isSentenceEnd: true });
    } else if (raw === '?') {
      tokens.push({ type: 'punct', text: 'вопросительный знак', isSentenceEnd: true });
    } else if (raw === ':') {
      tokens.push({ type: 'punct', text: 'двоеточие', isSentenceEnd: false });
    } else if (raw === ';') {
      tokens.push({ type: 'punct', text: 'точка с запятой', isSentenceEnd: false });
    } else if (raw === '"' || raw === '«' || raw === '»') {
      tokens.push({ type: 'punct', text: 'кавычки', isSentenceEnd: false });
    } else {
      const spokenWord = raw.includes('-')
        ? raw.split('-').join(', дефис, ')
        : raw;
      const isPrep = !raw.includes('-') && RUSSIAN_SEPARATED_PREPOSITIONS.has(raw.toLowerCase());
      tokens.push({ type: 'word', text: spokenWord, isPreposition: isPrep });
    }
  }

  if (tokens.length === 0) return trimmed;

  let out = '';
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    const next = i + 1 < tokens.length ? tokens[i + 1] : null;

    if (tok.type === 'punct') {
      if (out.length === 0) {
        out += tok.text;
      } else {
        out += `, ${tok.text}`;
      }
      if (next && next.type === 'word') {
        out += tok.isSentenceEnd ? '. ' : ', ';
      }
    } else {
      if (out.length > 0 && !out.endsWith(', ') && !out.endsWith('. ') && !out.endsWith('; ')) {
        if (tok.isPreposition) {
          out += ', ';
        } else {
          out += ' ';
        }
      }
      out += tok.text;
      if (tok.isPreposition && next && next.type === 'word') {
        out += '; ';
      }
    }
  }

  return out.replace(/\s{2,}/g, ' ').trim();
}

