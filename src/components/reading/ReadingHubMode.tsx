import React, { useState, useMemo, useEffect, useRef } from 'react';
import { BookOpen, AlertTriangle, GraduationCap } from 'lucide-react';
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
  stats?: {
    hunger: number;
    sleep: number;
    clean: number;
    happiness: number;
    intelligence: number;
  };
  onUpdateStats?: (
    updater: (prev: {
      hunger: number;
      sleep: number;
      clean: number;
      happiness: number;
      intelligence: number;
    }) => {
      hunger: number;
      sleep: number;
      clean: number;
      happiness: number;
      intelligence: number;
    }
  ) => void;
  xp?: number;
  level?: CatLevel;
  soundEnabled: boolean;
  onAddXp: (amount: number) => void;
  onWordCompleted: (
    wordsCount?: number,
    charLength?: number,
    meta?: { category?: string; activityType?: string; completedWord?: string }
  ) => void;
  onReadingTextCompleted?: () => void;
  isRewardMode?: boolean;
  onAddRewardSeconds?: (sec: number) => void;
  questAnnounceMessage?: string | null;
  onClearQuestAnnounce?: () => void;
  onUnlockAchievement?: (id: string) => void;
  isStudyRoomActive?: boolean;
  // Submode and Focus mode synchronization with AppSidebar / StudyBar / TopFocusBar
  requestedSubMode?: ReadingSubModeId;
  onSubModeChange?: (subMode: ReadingSubModeId) => void;
  isFocusMode?: boolean;
  onRequestFocusMode?: (active: boolean) => void;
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
  stats,
  onUpdateStats,
  xp = 0,
  level = 'kitten',
  soundEnabled,
  onAddXp,
  onWordCompleted,
  onReadingTextCompleted,
  isRewardMode = false,
  onAddRewardSeconds,
  questAnnounceMessage,
  onClearQuestAnnounce,
  onUnlockAchievement,
  isStudyRoomActive = false,
  requestedSubMode,
  onSubModeChange,
  isFocusMode = false,
  onRequestFocusMode,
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
  const [subMode, setSubMode] = useState<ReadingSubModeId>(requestedSubMode || 'words');
  const [catAction, setCatAction] = useState<CatAction>('idle');
  const [micMode, setMicMode] = useState<ReadingMicMode>(() => loadInitialReadingMicMode());

  const lastSyncedHubConfigIdRef = useRef<string>('');

  // Sync when requestedSubMode prop changes from AppSidebar or Teacher remote switch
  useEffect(() => {
    if (requestedSubMode && requestedSubMode !== subMode) {
      cancelReadingSpeech();
      setSubMode(requestedSubMode);
    }
  }, [requestedSubMode]);

  const handleSelectMicMode = (nextMode: ReadingMicMode) => {
    setMicMode(nextMode);
    try {
      localStorage.setItem(READING_MIC_MODE_KEY, nextMode);
    } catch {
      // ignore storage errors
    }
  };

  // When Guest/Student receives coopSharedConfig with mode === 'reading', sync subMode and lang from Host/Teacher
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
        onSubModeChange?.(coopSharedConfig.readingSubMode);
      }
      if (
        coopSharedConfig.readingLang &&
        (coopSharedConfig.readingLang === 'ru' || coopSharedConfig.readingLang === 'en')
      ) {
        setLang(coopSharedConfig.readingLang);
      }
    }
  }, [isCoopRoomActive, isCoopHost, coopSharedConfig, onSubModeChange]);

  // Cancel any active speech synthesis when leaving ReadingHubMode
  useEffect(() => {
    return () => {
      cancelReadingSpeech();
    };
  }, []);

  const handleSelectSubMode = (nextSubMode: ReadingSubModeId) => {
    cancelReadingSpeech();
    setSubMode(nextSubMode);
    onSubModeChange?.(nextSubMode);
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
      className={
        subMode === 'words'
          ? 'w-full flex flex-col items-center gap-2 animate-fade-in'
          : 'w-full max-w-5xl flex flex-col gap-3 animate-fade-in'
      }
    >
      {/* Compact Reading Control Row for Karaoke mode (hidden in Focus Mode and in Pet Words mode where controls live in the Pet Reading Arena) */}
      {!isFocusMode && subMode === 'karaoke' && (
        <div
          data-testid="reading-hub-top-bar"
          className="bg-white/95 backdrop-blur-md rounded-2xl shadow-2xs border border-slate-200/90 px-3 py-2 flex items-center justify-between gap-2 flex-wrap"
        >
          {/* Left: Compact Live CatAvatar + Title & Hotkeys */}
          <div className="flex items-center gap-2.5">
            <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center overflow-hidden shrink-0">
              <CatAvatar
                action={catAction}
                stage={catLevel}
                scaleOverride={0.22}
              />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <BookOpen className="w-4 h-4 text-teal-600 shrink-0" />
                <h1 className="text-sm sm:text-base font-black text-slate-800 tracking-tight">
                  Тренажёр чтения вслух
                </h1>
              </div>
              <p
                data-testid="reading-hotkeys-hint"
                className="text-[11px] font-bold text-slate-500 leading-tight"
              >
                {catAction === 'smart'
                  ? 'Котик внимательно слушает твой голос...'
                  : catAction === 'love' || catAction === 'dance'
                  ? 'Мур-мяу! Ты отлично читаешь вслух!'
                  : catAction === 'shake'
                  ? 'Прочитай не спеша по слогам!'
                  : '1 — слово · 2 — отзыв · 3 — микрофон · 4 — повтор · 5 / Enter — дальше'}
              </p>
            </div>
          </div>

          {/* Right Controls Group: Submode + Mic Mode + RU/EN in one compact line */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {/* Submode Switcher Tabs */}
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
              {READING_SUBMODES.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  data-testid={`reading-submode-${tab.id}`}
                  onClick={() => handleSelectSubMode(tab.id)}
                  title={tab.description}
                  className={`px-2.5 py-1 rounded-lg text-xs font-black transition cursor-pointer whitespace-nowrap ${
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
              className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl"
            >
              <button
                type="button"
                data-testid="reading-mic-mode-click"
                onClick={() => handleSelectMicMode('click')}
                title="Нажми 3 (или кнопку микрофона) — микрофон слушает, нажми ещё раз — выключается"
                className={`px-2.5 py-1 rounded-lg text-xs font-black transition cursor-pointer whitespace-nowrap ${
                  micMode === 'click'
                    ? 'bg-white text-teal-800 shadow-2xs border border-teal-200'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                }`}
              >
                🎙️ Клик (3)
              </button>
              <button
                type="button"
                data-testid="reading-mic-mode-ptt"
                onClick={() => handleSelectMicMode('ptt')}
                title="Режим рации: пока держишь клавишу 3 (или кнопку микрофона) — котик слушает, отпускаешь — проверяет"
                className={`px-2.5 py-1 rounded-lg text-xs font-black transition cursor-pointer whitespace-nowrap ${
                  micMode === 'ptt'
                    ? 'bg-amber-100 text-amber-950 shadow-2xs border border-amber-400'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                }`}
              >
                📻 Рация (держи 3)
              </button>
            </div>

            {/* Language Switcher (RU / EN) */}
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
              <button
                type="button"
                data-testid="reading-lang-ru"
                onClick={() => handleSelectLang('ru')}
                className={`px-2.5 py-1 rounded-lg text-xs font-black transition cursor-pointer whitespace-nowrap ${
                  lang === 'ru'
                    ? 'bg-white text-slate-900 shadow-2xs border border-slate-200'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                🇷🇺 RU
              </button>
              <button
                type="button"
                data-testid="reading-lang-en"
                onClick={() => handleSelectLang('en')}
                className={`px-2.5 py-1 rounded-lg text-xs font-black transition cursor-pointer whitespace-nowrap ${
                  lang === 'en'
                    ? 'bg-white text-indigo-800 shadow-2xs border border-indigo-200'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                🇬🇧 EN
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Teacher Study Mode Sync Hint */}
      {isStudyRoomActive && roomRole === 'teacher' && (
        <div
          data-testid="reading-teacher-sync-hint"
          className="w-full max-w-5xl bg-emerald-50 border border-emerald-300 text-emerald-950 rounded-2xl px-3.5 py-2 text-xs font-bold flex items-center justify-between gap-2 flex-wrap"
        >
          <span className="flex items-center gap-2">
            <GraduationCap className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>
              👩‍🏫 <b>Режим Учителя:</b> выбранный язык, категория, история или загруженный «📝 Свой текст» автоматически открываются на экране у ученика!
            </span>
          </span>
        </div>
      )}

      {/* Non-blocking Yellow Banner if Web Speech API is not supported */}
      {!speechSupported && (
        <div
          data-testid="speech-unsupported-banner"
          className="w-full max-w-5xl bg-amber-50 border border-amber-300 text-amber-950 rounded-2xl px-3.5 py-2.5 text-xs font-bold flex items-center gap-2.5"
        >
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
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
          displayLevel={catLevel}
          level={level}
          xp={xp}
          stats={stats}
          onUpdateStats={onUpdateStats}
          isRewardMode={isRewardMode}
          onAddRewardSeconds={onAddRewardSeconds}
          questAnnounceMessage={questAnnounceMessage}
          onClearQuestAnnounce={onClearQuestAnnounce}
          onUnlockAchievement={onUnlockAchievement}
          lang={lang}
          onChangeLang={handleSelectLang}
          micMode={micMode}
          onChangeMicMode={handleSelectMicMode}
          soundEnabled={soundEnabled}
          speechSupported={speechSupported}
          isStudyRoomActive={isStudyRoomActive}
          isFocusMode={isFocusMode}
          onRequestFocusMode={onRequestFocusMode}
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
          isFocusMode={isFocusMode}
          onRequestFocusMode={onRequestFocusMode}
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
