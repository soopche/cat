import React, { useState, useMemo, useEffect, useRef } from 'react';
import { BookOpen, AlertTriangle } from 'lucide-react';
import { CatAction, CatLevel } from '../../types';
import { ReadingLanguage } from '../../data/readingData';
import { isSpeechRecognitionSupported, cancelReadingSpeech } from '../../utils/readingEngine';
import {
  CoopPlayerState,
  CoopGameConfig,
  RoomParticipantRole,
} from '../../utils/mqttCoopRoom';
import { CatAvatar } from '../CatAvatar';
import { WordReadingGame } from './WordReadingGame';
import { KaraokeReadingGame } from './KaraokeReadingGame';

export type ReadingSubModeId = 'words' | 'karaoke';
export type ReadingMicMode = 'click' | 'ptt';

const READING_MIC_MODE_KEY = 'typecat_reading_mic_mode_v1';

function loadInitialReadingMicMode(): ReadingMicMode {
  if (typeof window === 'undefined') return 'click';
  try {
    const raw = localStorage.getItem(READING_MIC_MODE_KEY);
    return raw === 'ptt' ? 'ptt' : 'click';
  } catch {
    return 'click';
  }
}

export interface ReadingHubModeProps {
  catLevel: CatLevel;
  soundEnabled: boolean;
  onAddXp: (amount: number) => void;
  onWordCompleted: (
    wordsCount?: number,
    charLength?: number,
    meta?: { category?: string; activityType?: string; completedWord?: string }
  ) => void;
  onReadingTextCompleted?: () => void;
  isRewardMode?: boolean;
  isStudyRoomActive?: boolean;
  // Co-op props
  isCoopRoomActive?: boolean;
  isCoopHost?: boolean;
  coopPartner?: CoopPlayerState | null;
  coopSharedConfig?: CoopGameConfig | null;
  coopRoundTrigger?: number;
  onPublishCoopConfig?: (config: Partial<CoopGameConfig>, startRound?: boolean) => void;
  onUpdateCoopSelfProgress?: (patch: Partial<CoopPlayerState>) => void;
  roomRole?: RoomParticipantRole;
}

const READING_SUBMODES: Array<{
  id: ReadingSubModeId;
  label: string;
  description: string;
}> = [
  {
    id: 'words',
    label: '🗣️ Слова и слоги',
    description: 'Читай карточки слов вслух по слогам или целиком',
  },
  {
    id: 'karaoke',
    label: '🎤 Караоке-чтение',
    description: 'Читай короткие истории вслух с живой подсветкой слов',
  },
];

export const ReadingHubMode: React.FC<ReadingHubModeProps> = ({
  catLevel,
  soundEnabled,
  onAddXp,
  onWordCompleted,
  onReadingTextCompleted,
  isStudyRoomActive = false,
  isCoopRoomActive = false,
  isCoopHost = false,
  coopPartner = null,
  coopSharedConfig = null,
  coopRoundTrigger = 0,
  onPublishCoopConfig,
  onUpdateCoopSelfProgress,
  roomRole = 'player',
}) => {
  const [lang, setLang] = useState<ReadingLanguage>('ru');
  const [subMode, setSubMode] = useState<ReadingSubModeId>('words');
  const [catAction, setCatAction] = useState<CatAction>('idle');
  const [micMode, setMicMode] = useState<ReadingMicMode>(() => loadInitialReadingMicMode());

  const lastSyncedHubConfigIdRef = useRef<string>('');

  const handleSelectMicMode = (nextMode: ReadingMicMode) => {
    setMicMode(nextMode);
    try {
      localStorage.setItem(READING_MIC_MODE_KEY, nextMode);
    } catch {
      // ignore storage errors
    }
  };

  // When Guest receives coopSharedConfig with mode === 'reading', sync subMode and lang from Host
  useEffect(() => {
    if (!isCoopRoomActive || isCoopHost || !coopSharedConfig || coopSharedConfig.mode !== 'reading') {
      return;
    }
    if (coopSharedConfig.configId && coopSharedConfig.configId !== lastSyncedHubConfigIdRef.current) {
      lastSyncedHubConfigIdRef.current = coopSharedConfig.configId;
      if (
        coopSharedConfig.readingSubMode &&
        (coopSharedConfig.readingSubMode === 'words' || coopSharedConfig.readingSubMode === 'karaoke')
      ) {
        setSubMode(coopSharedConfig.readingSubMode);
      }
      if (
        coopSharedConfig.readingLang &&
        (coopSharedConfig.readingLang === 'ru' || coopSharedConfig.readingLang === 'en')
      ) {
        setLang(coopSharedConfig.readingLang);
      }
    }
  }, [isCoopRoomActive, isCoopHost, coopSharedConfig]);

  // Cancel any active speech synthesis when leaving ReadingHubMode
  useEffect(() => {
    return () => {
      cancelReadingSpeech();
    };
  }, []);

  const handleSelectSubMode = (nextSubMode: ReadingSubModeId) => {
    cancelReadingSpeech();
    setSubMode(nextSubMode);
    if (isCoopRoomActive && isCoopHost) {
      onPublishCoopConfig?.(
        {
          mode: 'reading',
          readingSubMode: nextSubMode,
          readingLang: lang,
        },
        false
      );
    }
  };

  const handleSelectLang = (nextLang: ReadingLanguage) => {
    cancelReadingSpeech();
    setLang(nextLang);
    if (isCoopRoomActive && isCoopHost) {
      onPublishCoopConfig?.(
        {
          mode: 'reading',
          readingSubMode: subMode,
          readingLang: nextLang,
        },
        false
      );
    }
  };

  const speechSupported = useMemo(() => isSpeechRecognitionSupported(), []);

  return (
    <div
      data-testid="reading-hub-container"
      className="w-full max-w-5xl flex flex-col gap-4 animate-fade-in"
    >
      {/* Top Compact Reading Hub Bar */}
      <div className="bg-white/95 backdrop-blur-md rounded-2xl shadow-2xs border border-slate-200/90 p-3 sm:p-4 flex items-center justify-between gap-3 flex-wrap">
        {/* Left: Title + Compact Live CatAvatar */}
        <div className="flex items-center gap-3">
          <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-teal-50 border border-teal-200 flex items-center justify-center overflow-hidden shrink-0">
            <CatAvatar
              action={catAction}
              stage={catLevel}
              scaleOverride={0.34}
            />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-teal-600 shrink-0" />
              <h1 className="text-lg sm:text-xl font-black text-slate-800 tracking-tight">
                Тренажёр чтения вслух
              </h1>
            </div>
            <p
              data-testid="reading-hotkeys-hint"
              className="text-xs font-bold text-slate-500 mt-0.5"
            >
              {catAction === 'smart'
                ? 'Котик внимательно слушает твой голос...'
                : catAction === 'love' || catAction === 'dance'
                ? 'Мур-мяу! Ты отлично читаешь вслух!'
                : catAction === 'shake'
                ? 'Ничего страшного, прочитай не спеша по слогам!'
                : '1 — слово · 2 — отзыв котика · 3 — микрофон · 4 — заново'}
            </p>
          </div>
        </div>

        {/* Center: Submode Switcher Tabs */}
        <div className="flex items-center gap-1.5 bg-slate-100 p-1.5 rounded-xl">
          {READING_SUBMODES.map((tab) => (
            <button
              key={tab.id}
              type="button"
              data-testid={`reading-submode-${tab.id}`}
              onClick={() => handleSelectSubMode(tab.id)}
              title={tab.description}
              className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-black transition cursor-pointer whitespace-nowrap ${
                subMode === tab.id
                  ? 'bg-white text-teal-800 shadow-2xs border border-teal-200'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Microphone Mode Switcher: Click vs Walkie-Talkie (Push-to-Talk) */}
        <div
          data-testid="reading-mic-mode-switcher"
          className="flex items-center gap-1.5 bg-slate-100 p-1.5 rounded-xl"
        >
          <button
            type="button"
            data-testid="reading-mic-mode-click"
            onClick={() => handleSelectMicMode('click')}
            title="Нажми 3 (или кнопку микрофона) — микрофон слушает, нажми ещё раз — выключается"
            className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-black transition cursor-pointer whitespace-nowrap ${
              micMode === 'click'
                ? 'bg-white text-teal-800 shadow-2xs border border-teal-200'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
            }`}
          >
            🎙️ Клик (нажми 3)
          </button>
          <button
            type="button"
            data-testid="reading-mic-mode-ptt"
            onClick={() => handleSelectMicMode('ptt')}
            title="Режим рации: пока держишь клавишу 3 (или кнопку микрофона) — котик слушает, отпускаешь — проверяет"
            className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-black transition cursor-pointer whitespace-nowrap ${
              micMode === 'ptt'
                ? 'bg-amber-100 text-amber-950 shadow-2xs border border-amber-400'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
            }`}
          >
            📻 Рация (держи 3)
          </button>
        </div>

        {/* Right: Language Switcher (RU / EN) */}
        <div className="flex items-center gap-1.5 bg-slate-100 p-1.5 rounded-xl">
          <button
            type="button"
            data-testid="reading-lang-ru"
            onClick={() => handleSelectLang('ru')}
            className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-black transition cursor-pointer whitespace-nowrap ${
              lang === 'ru'
                ? 'bg-white text-slate-900 shadow-2xs border border-slate-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            🇷🇺 Русский
          </button>
          <button
            type="button"
            data-testid="reading-lang-en"
            onClick={() => handleSelectLang('en')}
            className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-black transition cursor-pointer whitespace-nowrap ${
              lang === 'en'
                ? 'bg-white text-indigo-800 shadow-2xs border border-indigo-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            🇬🇧 English
          </button>
        </div>
      </div>

      {/* Non-blocking Yellow Banner if Web Speech API is not supported */}
      {!speechSupported && (
        <div
          data-testid="speech-unsupported-banner"
          className="bg-amber-50 border border-amber-300 text-amber-950 rounded-2xl px-4 py-3 text-xs sm:text-sm font-bold flex items-center gap-3"
        >
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
          <span>
            Автоматическое распознавание голоса (Web Speech API) лучше всего работает в браузерах{' '}
            <b>Google Chrome, Microsoft Edge или Safari</b>. Вы всё равно можете полноценно заниматься:
            используйте кнопку <b>«Прочитал(а) вслух (проверка с родителем)»</b>!
          </span>
        </div>
      )}

      {/* Active Reading Submode Content */}
      {subMode === 'words' ? (
        <WordReadingGame
          lang={lang}
          micMode={micMode}
          soundEnabled={soundEnabled}
          speechSupported={speechSupported}
          isStudyRoomActive={isStudyRoomActive}
          isCoopRoomActive={isCoopRoomActive}
          isCoopHost={isCoopHost}
          coopPartner={coopPartner}
          coopSharedConfig={coopSharedConfig}
          coopRoundTrigger={coopRoundTrigger}
          onPublishCoopConfig={onPublishCoopConfig}
          onUpdateCoopSelfProgress={onUpdateCoopSelfProgress}
          roomRole={roomRole}
          onAddXp={onAddXp}
          onWordCompleted={onWordCompleted}
          onCatActionChange={setCatAction}
        />
      ) : (
        <KaraokeReadingGame
          lang={lang}
          micMode={micMode}
          soundEnabled={soundEnabled}
          speechSupported={speechSupported}
          isStudyRoomActive={isStudyRoomActive}
          isCoopRoomActive={isCoopRoomActive}
          isCoopHost={isCoopHost}
          coopPartner={coopPartner}
          coopSharedConfig={coopSharedConfig}
          coopRoundTrigger={coopRoundTrigger}
          onPublishCoopConfig={onPublishCoopConfig}
          onUpdateCoopSelfProgress={onUpdateCoopSelfProgress}
          roomRole={roomRole}
          onAddXp={onAddXp}
          onWordCompleted={onWordCompleted}
          onReadingTextCompleted={onReadingTextCompleted}
          onCatActionChange={setCatAction}
        />
      )}
    </div>
  );
};

export default ReadingHubMode;
