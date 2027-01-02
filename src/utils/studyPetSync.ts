import type { CatLevel } from '../types';
import type {
  CoopPlayerState,
  PetActivityType,
  PetDictationFormat,
  RoomParticipantRole,
} from './mqttCoopRoom';

export interface StudyCatStageOption {
  id: CatLevel;
  emoji: string;
  shortLabel: string;
  fullLabel: string;
}

export const STUDY_CAT_STAGES: readonly StudyCatStageOption[] = [
  { id: 'baby', emoji: '🍼', shortLabel: 'Малыш', fullLabel: 'Малыш (до 3 букв)' },
  { id: 'kitten', emoji: '🐱', shortLabel: 'Котёнок', fullLabel: 'Котёнок (4–5 букв)' },
  { id: 'teen', emoji: '🛹', shortLabel: 'Подросток', fullLabel: 'Подросток (5–7 букв)' },
  { id: 'adult', emoji: '🧭', shortLabel: 'Путешеств.', fullLabel: 'Кот-путешественник (6–8 букв)' },
  { id: 'grown', emoji: '🦁', shortLabel: 'Взрослый', fullLabel: 'Взрослый кот (8–12 букв)' },
  { id: 'smart', emoji: '🎓', shortLabel: 'Учёный', fullLabel: 'Учёный профессор (1–2 слова)' },
  { id: 'master', emoji: '👑', shortLabel: 'Магистр', fullLabel: 'Великий Магистр (2 слова)' },
  { id: 'cosmic', emoji: '🌌', shortLabel: 'Император', fullLabel: 'Космический Император (3 слова)' },
] as const;

const VALID_CAT_LEVELS = new Set<string>(STUDY_CAT_STAGES.map((s) => s.id));

export function isValidCatLevel(val: unknown): val is CatLevel {
  return typeof val === 'string' && VALID_CAT_LEVELS.has(val);
}

export function resolveEffectiveStudyCatLevel(params: {
  isStudyRoomActive: boolean;
  roomRole: RoomParticipantRole;
  ownDisplayLevel: CatLevel;
  teacherAssignedCatLevel: CatLevel | null;
  partnerCatDisplayLevel?: string;
  partnerCatLevel?: string;
}): CatLevel {
  const {
    isStudyRoomActive,
    roomRole,
    ownDisplayLevel,
    teacherAssignedCatLevel,
    partnerCatDisplayLevel,
    partnerCatLevel,
  } = params;

  if (!isStudyRoomActive) {
    return ownDisplayLevel;
  }

  if (roomRole === 'teacher') {
    if (teacherAssignedCatLevel) {
      return teacherAssignedCatLevel;
    }
    if (isValidCatLevel(partnerCatDisplayLevel)) {
      return partnerCatDisplayLevel;
    }
    if (isValidCatLevel(partnerCatLevel)) {
      return partnerCatLevel;
    }
    return ownDisplayLevel;
  }

  if (roomRole === 'student') {
    return teacherAssignedCatLevel ?? ownDisplayLevel;
  }

  return ownDisplayLevel;
}

export function getStudyModeTitle(
  mode?: string,
  readingSubMode?: 'words' | 'karaoke',
  petDictationFormat?: PetDictationFormat,
  petActivityType?: PetActivityType,
  typingDictationFormat?: PetDictationFormat,
  speedDictationChunkMode?: 'sentence' | 'two_words' | 'one_word'
): string {
  const dictSuffix =
    typingDictationFormat === 'guided'
      ? ' • 🎧 Диктант'
      : typingDictationFormat === 'free'
      ? ' • 📝 Своб. диктант'
      : '';
  const chunkSuffix =
    mode === 'speed_text' && dictSuffix && speedDictationChunkMode
      ? speedDictationChunkMode === 'one_word'
        ? ' (1 сл.)'
        : speedDictationChunkMode === 'two_words'
        ? ' (2 сл.)'
        : ' (предл.)'
      : '';

  switch (mode) {
    case 'classic_pet':
      if (petActivityType === 'dictation_guided' || petDictationFormat === 'guided') {
        return '🎧 Диктант (звёздочки)';
      }
      if (petActivityType === 'dictation_free' || petDictationFormat === 'free') {
        return '📝 Свободный диктант';
      }
      return '🐱 Питомец-Котик';
    case 'speed_text':
      return `⚡ Скорость текста${dictSuffix}${chunkSuffix}`;
    case 'word_goal':
      return `🎯 Марафон слов${dictSuffix}`;
    case 'letter_sprint':
      return `🔤 Буквенный спринт${dictSuffix}`;
    case 'cat_chat':
      return '💬 Диалог';
    case 'reading':
      return readingSubMode === 'karaoke' ? '🎤 Чтение: караоке' : '🗣️ Чтение: слова';
    default:
      return '🐱 Тренажёр';
  }
}

export function createPetSyncNonce(prefix: string = 'pet'): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function shouldApplyPartnerPetMirror(params: {
  isStudyTeacher: boolean;
  partner: CoopPlayerState | null | undefined;
  lastTeacherCommandAt: number;
  now: number;
  graceWindowMs?: number;
}): boolean {
  const { isStudyTeacher, partner, lastTeacherCommandAt, now, graceWindowMs = 1200 } = params;
  if (!isStudyTeacher || !partner || partner.mode !== 'classic_pet') {
    return false;
  }
  if (lastTeacherCommandAt > 0 && now - lastTeacherCommandAt < graceWindowMs) {
    return false;
  }
  return true;
}
