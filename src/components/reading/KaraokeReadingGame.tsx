import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  Mic,
  MicOff,
  Volume2,
  SkipForward,
  RotateCcw,
  CheckCircle2,
  Trophy,
  Eye,
  EyeOff,
  FileText,
  Upload,
  Trash2,
  Edit3,
  Rocket,
  ChevronDown,
  ChevronUp,
  BookOpen,
} from 'lucide-react';
import {
  READING_TEXTS,
  ReadingLanguage,
  ReadingStoryItem,
  getEnglishWordTranslation,
} from '../../data/readingData';
import {
  createSpeechRecognitionSession,
  SpeechRecognitionController,
  matchKaraokeProgress,
  tokenizeStoryWords,
  sanitizeCustomReadingText,
  speakReadingText,
  cancelReadingSpeech,
  StoryToken,
} from '../../utils/readingEngine';
import {
  playCorrectBeep,
  playSuccessFanfare,
  launchConfetti,
} from '../../utils/soundAndEffects';
import {
  CoopPlayerState,
  CoopGameConfig,
  RoomParticipantRole,
} from '../../utils/mqttCoopRoom';
import { CatAction } from '../../types';
import { ReadingCoopRaceBanner } from './ReadingCoopRaceBanner';

const MAX_COOP_CUSTOM_TEXT_LENGTH = 4000;

interface KaraokeReadingGameProps {
  lang: ReadingLanguage;
  micMode?: 'click' | 'ptt';
  soundEnabled: boolean;
  speechSupported: boolean;
  isStudyRoomActive?: boolean;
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
  onAddXp: (amount: number) => void;
  onWordCompleted: (
    wordsCount?: number,
    charLength?: number,
    meta?: { category?: string; activityType?: string; completedWord?: string }
  ) => void;
  onReadingTextCompleted?: () => void;
  onCatActionChange: (action: CatAction) => void;
}

interface StoredCustomStory {
  title: string;
  text: string;
}

function getCustomStoryStorageKey(lang: ReadingLanguage): string {
  return `typecat_reading_custom_${lang}_v1`;
}

function loadStoredCustomStory(lang: ReadingLanguage): StoredCustomStory | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(getCustomStoryStorageKey(lang));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const cleanText = sanitizeCustomReadingText(parsed?.text || '');
    if (!cleanText) return null;
    const defaultTitle = lang === 'en' ? 'My Custom Text' : 'Мой свой текст';
    return {
      title: (parsed?.title || '').trim() || defaultTitle,
      text: cleanText,
    };
  } catch {
    return null;
  }
}

function saveStoredCustomStory(lang: ReadingLanguage, story: StoredCustomStory | null): void {
  if (typeof window === 'undefined') return;
  try {
    const key = getCustomStoryStorageKey(lang);
    if (!story || !story.text.trim()) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, JSON.stringify(story));
    }
  } catch {
    // ignore storage errors
  }
}

export const KaraokeReadingGame: React.FC<KaraokeReadingGameProps> = ({
  lang,
  micMode = 'click',
  soundEnabled,
  speechSupported,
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
  onAddXp,
  onWordCompleted,
  onReadingTextCompleted,
  onCatActionChange,
}) => {
  const stories: ReadingStoryItem[] = useMemo(() => READING_TEXTS[lang], [lang]);
  const [selectedStoryId, setSelectedStoryId] = useState<string>(stories[0]?.id || '');
  const [showStoryTranslation, setShowStoryTranslation] = useState<boolean>(true);
  const [isStoryPickerOpen, setIsStoryPickerOpen] = useState<boolean>(false);

  // Custom story state persisted per language ('ru' / 'en')
  const [customStory, setCustomStory] = useState<StoredCustomStory | null>(() =>
    loadStoredCustomStory(lang)
  );
  const [isCustomEditorOpen, setIsCustomEditorOpen] = useState<boolean>(false);
  const [customTitleDraft, setCustomTitleDraft] = useState<string>('');
  const [customTextDraft, setCustomTextDraft] = useState<string>('');
  const [customTextError, setCustomTextError] = useState<string | null>(null);
  const [customTextWarning, setCustomTextWarning] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const isCoopPlayerRace = isCoopRoomActive && roomRole === 'player';

  const currentStory: ReadingStoryItem = useMemo(() => {
    if (selectedStoryId === 'custom' && customStory && customStory.text) {
      return {
        id: 'custom',
        title: customStory.title,
        difficulty: 'easy',
        emoji: '📝',
        text: customStory.text,
      };
    }
    return stories.find((s) => s.id === selectedStoryId) || stories[0];
  }, [stories, selectedStoryId, customStory]);

  const tokens: StoryToken[] = useMemo(() => {
    return tokenizeStoryWords(currentStory?.text || '');
  }, [currentStory]);

  const expectedCleanWords: string[] = useMemo(() => {
    return tokens.map((t) => t.clean);
  }, [tokens]);

  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [wordStatuses, setWordStatuses] = useState<Record<number, 'matched' | 'skipped'>>({});
  const [isListening, setIsListening] = useState<boolean>(false);
  const [isPttHolding, setIsPttHolding] = useState<boolean>(false);
  const [heardWordsPreview, setHeardWordsPreview] = useState<string[]>([]);
  const [micError, setMicError] = useState<string | null>(null);
  const [isFinished, setIsFinished] = useState<boolean>(false);
  const [finishedAtTime, setFinishedAtTime] = useState<number | undefined>(undefined);
  const [raceStartTime, setRaceStartTime] = useState<number | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);

  const currentIndexRef = useRef<number>(currentIndex);
  currentIndexRef.current = currentIndex;
  const expectedWordsRef = useRef<string[]>(expectedCleanWords);
  expectedWordsRef.current = expectedCleanWords;
  const tokensRef = useRef<StoryToken[]>(tokens);
  tokensRef.current = tokens;
  const langRef = useRef<ReadingLanguage>(lang);
  langRef.current = lang;
  const micModeRef = useRef<'click' | 'ptt'>(micMode);
  micModeRef.current = micMode;
  const soundEnabledRef = useRef<boolean>(soundEnabled);
  soundEnabledRef.current = soundEnabled;
  const isListeningRef = useRef<boolean>(isListening);
  isListeningRef.current = isListening;
  const isPttHoldingRef = useRef<boolean>(false);
  const isFinishedRef = useRef<boolean>(isFinished);
  isFinishedRef.current = isFinished;
  const raceStartTimeRef = useRef<number | null>(raceStartTime);
  raceStartTimeRef.current = raceStartTime;
  const elapsedSecondsRef = useRef<number>(elapsedSeconds);
  elapsedSecondsRef.current = elapsedSeconds;
  const wordStatusesRef = useRef<Record<number, 'matched' | 'skipped'>>(wordStatuses);
  wordStatusesRef.current = wordStatuses;
  const currentStoryRef = useRef<ReadingStoryItem>(currentStory);
  currentStoryRef.current = currentStory;
  const recognitionRef = useRef<SpeechRecognitionController | null>(null);
  const keepListeningRef = useRef<boolean>(false);
  const rewardedWordIndicesRef = useRef<Set<number>>(new Set());
  const storyFinishedRewardGivenRef = useRef<boolean>(false);
  const appliedConfigIdRef = useRef<string>('');
  const appliedRoundIdRef = useRef<string>('');
  const prevRoundTriggerRef = useRef<number>(coopRoundTrigger);

  const totalWords = tokens.length;
  const completedCount = Math.min(currentIndex, totalWords);
  const progressPercent = totalWords > 0 ? Math.round((completedCount / totalWords) * 100) : 0;

  const matchedCount = useMemo(() => {
    return Object.values(wordStatuses).filter((s) => s === 'matched').length;
  }, [wordStatuses]);

  const skippedCount = useMemo(() => {
    return Object.values(wordStatuses).filter((s) => s === 'skipped').length;
  }, [wordStatuses]);

  const accuracyPercent = useMemo(() => {
    if (completedCount === 0) return 100;
    return Math.round((matchedCount / completedCount) * 100);
  }, [matchedCount, completedCount]);

  const publishSelfKaraokeState = useCallback(
    (patch?: Partial<CoopPlayerState>) => {
      if (!isCoopRoomActive) return;
      const tot = tokensRef.current.length;
      const done = Math.min(currentIndexRef.current, tot);
      const pct = isFinishedRef.current
        ? 100
        : tot > 0
        ? Math.round((done / tot) * 100)
        : 0;
      const statuses = Object.values(wordStatusesRef.current);
      const matched = statuses.filter((s) => s === 'matched').length;
      const skipped = statuses.filter((s) => s === 'skipped').length;
      const acc = done > 0 ? Math.round((matched / done) * 100) : 100;
      const expectedToken = tokensRef.current[currentIndexRef.current];

      onUpdateCoopSelfProgress?.({
        mode: 'reading',
        progressPercent: pct,
        wordsCompleted: done,
        accuracy: acc,
        elapsedSeconds: elapsedSecondsRef.current,
        isFinished: isFinishedRef.current,
        readingSubMode: 'karaoke',
        readingLang: langRef.current,
        readingTitle: currentStoryRef.current?.title || 'Караоке-чтение',
        readingExpectedWord: expectedToken?.clean || '',
        readingWordsRead: done,
        readingWordsTotal: tot,
        readingErrorsCount: skipped,
        readingIsMicListening: isListeningRef.current,
        ...patch,
      });
    },
    [isCoopRoomActive, onUpdateCoopSelfProgress]
  );

  const stopKaraokeMic = useCallback(() => {
    keepListeningRef.current = false;
    isPttHoldingRef.current = false;
    setIsPttHolding(false);
    if (recognitionRef.current) {
      recognitionRef.current.abort();
      recognitionRef.current = null;
    }
    setIsListening(false);
    isListeningRef.current = false;
  }, []);

  /**
   * Soft stop for Walkie-Talkie (Push-to-Talk) release:
   * turns off auto-restart and calls recognition.stop() instead of abort()
   * so the browser delivers the final spoken word tokens upon releasing key 3.
   */
  const stopKaraokeMicSoft = useCallback(() => {
    keepListeningRef.current = false;
    isPttHoldingRef.current = false;
    setIsPttHolding(false);
    if (recognitionRef.current) {
      recognitionRef.current.stop();
    } else {
      setIsListening(false);
      isListeningRef.current = false;
    }
  }, []);

  // Stop mic when micMode changes
  useEffect(() => {
    stopKaraokeMic();
  }, [micMode, stopKaraokeMic]);

  // Live Race Timer in Co-op Karaoke
  useEffect(() => {
    if (!isCoopRoomActive || !raceStartTime || isFinished) return;
    const interval = setInterval(() => {
      const sec = Math.max(1, Math.floor((Date.now() - raceStartTime) / 1000));
      setElapsedSeconds(sec);
      elapsedSecondsRef.current = sec;
      publishSelfKaraokeState({ elapsedSeconds: sec });
    }, 500);
    return () => clearInterval(interval);
  }, [isCoopRoomActive, raceStartTime, isFinished, publishSelfKaraokeState]);

  const resetStoryProgress = useCallback(
    (startClockNow: boolean = false) => {
      stopKaraokeMic();
      cancelReadingSpeech();
      setCurrentIndex(0);
      currentIndexRef.current = 0;
      setWordStatuses({});
      wordStatusesRef.current = {};
      setHeardWordsPreview([]);
      setMicError(null);
      setIsFinished(false);
      isFinishedRef.current = false;
      setFinishedAtTime(undefined);
      setElapsedSeconds(0);
      elapsedSecondsRef.current = 0;
      const now = startClockNow ? Date.now() : null;
      setRaceStartTime(now);
      raceStartTimeRef.current = now;
      rewardedWordIndicesRef.current.clear();
      storyFinishedRewardGivenRef.current = false;
      onCatActionChange('idle');

      if (isCoopRoomActive) {
        const firstToken = tokensRef.current[0];
        onUpdateCoopSelfProgress?.({
          mode: 'reading',
          progressPercent: 0,
          wordsCompleted: 0,
          accuracy: 100,
          elapsedSeconds: 0,
          isFinished: false,
          finishedAt: undefined,
          readingSubMode: 'karaoke',
          readingLang: langRef.current,
          readingTitle: currentStoryRef.current?.title || 'Караоке-чтение',
          readingExpectedWord: firstToken?.clean || '',
          readingHeardText: '',
          readingWordsRead: 0,
          readingWordsTotal: tokensRef.current.length,
          readingErrorsCount: 0,
          readingIsMicListening: false,
        });
      }
    },
    [stopKaraokeMic, onCatActionChange, isCoopRoomActive, onUpdateCoopSelfProgress]
  );

  const publishHostKaraokeConfig = useCallback(
    (
      storyId: string,
      customObj: StoredCustomStory | null,
      startRound: boolean
    ) => {
      if (!isCoopRoomActive || !isCoopHost) return;
      const roundId = startRound
        ? `kround_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
        : undefined;
      if (roundId) {
        appliedRoundIdRef.current = roundId;
      }
      onPublishCoopConfig?.(
        {
          mode: 'reading',
          readingSubMode: 'karaoke',
          readingLang: langRef.current,
          readingTextId: storyId,
          readingCustomTitle:
            storyId === 'custom' && customObj ? customObj.title.slice(0, 80) : undefined,
          readingCustomText:
            storyId === 'custom' && customObj
              ? customObj.text.slice(0, MAX_COOP_CUSTOM_TEXT_LENGTH)
              : undefined,
          readingRoundId: roundId,
        },
        startRound
      );
    },
    [isCoopRoomActive, isCoopHost, onPublishCoopConfig]
  );

  const handleHostStartKaraokeRace = useCallback(() => {
    setIsStoryPickerOpen(false);
    onRequestFocusMode?.(true);
    resetStoryProgress(true);
    publishHostKaraokeConfig(selectedStoryId, customStory, true);
    if (soundEnabledRef.current) {
      playCorrectBeep();
    }
  }, [resetStoryProgress, publishHostKaraokeConfig, selectedStoryId, customStory, onRequestFocusMode]);

  // Collapse story picker when Focus Mode is enabled
  useEffect(() => {
    if (isFocusMode) {
      setIsStoryPickerOpen(false);
    }
  }, [isFocusMode]);

  // Reload custom story and reset when language changes
  useEffect(() => {
    const saved = loadStoredCustomStory(lang);
    setCustomStory(saved);
    setCustomTitleDraft(saved?.title || '');
    setCustomTextDraft(saved?.text || '');
    setIsCustomEditorOpen(false);
    setCustomTextError(null);
    setCustomTextWarning(null);
    const defaultId = READING_TEXTS[lang][0]?.id || '';
    setSelectedStoryId(defaultId);
    if (isCoopRoomActive && isCoopHost) {
      publishHostKaraokeConfig(defaultId, saved, false);
    }
  }, [lang]);

  // Publish initial Host config on mount when in an active Co-op room
  useEffect(() => {
    if (isCoopRoomActive && isCoopHost) {
      publishHostKaraokeConfig(selectedStoryId, customStory, false);
    }
  }, [isCoopRoomActive, isCoopHost]);

  // Sync Guest when Host selects a story, uploads custom text, or starts a Karaoke race
  useEffect(() => {
    if (
      !isCoopRoomActive ||
      isCoopHost ||
      !coopSharedConfig ||
      coopSharedConfig.mode !== 'reading' ||
      coopSharedConfig.readingSubMode !== 'karaoke'
    ) {
      return;
    }

    if (coopSharedConfig.configId && coopSharedConfig.configId !== appliedConfigIdRef.current) {
      appliedConfigIdRef.current = coopSharedConfig.configId;

      if (coopSharedConfig.readingTextId === 'custom' && coopSharedConfig.readingCustomText) {
        const sanitized = sanitizeCustomReadingText(
          coopSharedConfig.readingCustomText.slice(0, MAX_COOP_CUSTOM_TEXT_LENGTH)
        );
        if (sanitized) {
          const syncedCustom: StoredCustomStory = {
            title: (coopSharedConfig.readingCustomTitle || '').trim() || 'Текст хоста',
            text: sanitized,
          };
          setCustomStory(syncedCustom);
          setSelectedStoryId('custom');
        }
      } else if (coopSharedConfig.readingTextId) {
        setSelectedStoryId(coopSharedConfig.readingTextId);
      }

      if (
        coopSharedConfig.readingRoundId &&
        coopSharedConfig.readingRoundId !== appliedRoundIdRef.current
      ) {
        appliedRoundIdRef.current = coopSharedConfig.readingRoundId;
        setIsStoryPickerOpen(false);
        resetStoryProgress(true);
        if (soundEnabledRef.current) {
          playCorrectBeep();
        }
      } else {
        resetStoryProgress(false);
      }
    }
  }, [isCoopRoomActive, isCoopHost, coopSharedConfig, resetStoryProgress]);

  // React to CoopBar "Начать игру" button trigger
  useEffect(() => {
    if (
      coopRoundTrigger > 0 &&
      coopRoundTrigger !== prevRoundTriggerRef.current &&
      isCoopRoomActive
    ) {
      prevRoundTriggerRef.current = coopRoundTrigger;
      if (isCoopHost) {
        handleHostStartKaraokeRace();
      }
    }
  }, [coopRoundTrigger, isCoopRoomActive, isCoopHost, handleHostStartKaraokeRace]);

  useEffect(() => {
    resetStoryProgress(Boolean(raceStartTimeRef.current));
    return () => {
      stopKaraokeMic();
      cancelReadingSpeech();
    };
  }, [selectedStoryId, customStory?.text, lang]);

  const completeStoryIfDone = useCallback(
    (nextIdx: number, nextStatuses?: Record<number, 'matched' | 'skipped'>) => {
      const total = expectedWordsRef.current.length;
      if (total > 0 && nextIdx >= total) {
        const finishNow = Date.now();
        const duration = raceStartTimeRef.current
          ? Math.max(1, Math.round((finishNow - raceStartTimeRef.current) / 1000))
          : Math.max(1, elapsedSecondsRef.current || 1);
        stopKaraokeMic();
        setElapsedSeconds(duration);
        elapsedSecondsRef.current = duration;
        setIsFinished(true);
        isFinishedRef.current = true;
        setFinishedAtTime(finishNow);
        onCatActionChange('dance');
        launchConfetti();
        if (soundEnabledRef.current) {
          playSuccessFanfare();
        }
        if (!storyFinishedRewardGivenRef.current) {
          storyFinishedRewardGivenRef.current = true;
          onAddXp(25);
          onReadingTextCompleted?.();
        }

        const statusesObj = nextStatuses || wordStatusesRef.current;
        const matched = Object.values(statusesObj).filter((s) => s === 'matched').length;
        const skipped = Object.values(statusesObj).filter((s) => s === 'skipped').length;
        const finalAcc = total > 0 ? Math.round((matched / total) * 100) : 100;

        onUpdateCoopSelfProgress?.({
          mode: 'reading',
          progressPercent: 100,
          wordsCompleted: total,
          accuracy: finalAcc,
          elapsedSeconds: duration,
          isFinished: true,
          finishedAt: finishNow,
          readingSubMode: 'karaoke',
          readingLang: langRef.current,
          readingTitle: currentStoryRef.current?.title || 'Караоке-чтение',
          readingExpectedWord: '',
          readingWordsRead: total,
          readingWordsTotal: total,
          readingErrorsCount: skipped,
          readingIsMicListening: false,
        });
      }
    },
    [stopKaraokeMic, onCatActionChange, onAddXp, onReadingTextCompleted, onUpdateCoopSelfProgress]
  );

  const rewardMatchedWord = useCallback(
    (idx: number) => {
      if (rewardedWordIndicesRef.current.has(idx)) return;
      rewardedWordIndicesRef.current.add(idx);
      const tokenObj = tokensRef.current[idx];
      if (!tokenObj) return;
      onAddXp(3);
      onWordCompleted(1, tokenObj.clean.length, {
        category: 'READING',
        activityType: 'reading',
        completedWord: tokenObj.clean.toUpperCase(),
      });
    },
    [onAddXp, onWordCompleted]
  );

  /**
   * Processes only the newly arrived unconsumed tokens from SpeechRecognition.
   * Returns 'all' whenever currentIndex advances so the current transcript prefix
   * can never re-trigger against future words.
   */
  const handleUnconsumedKaraokeTokens = useCallback(
    (unconsumedTokens: string[]): number | 'all' => {
      if (!unconsumedTokens || unconsumedTokens.length === 0) return 0;

      if (!raceStartTimeRef.current && !isFinishedRef.current) {
        const now = Date.now();
        setRaceStartTime(now);
        raceStartTimeRef.current = now;
      }

      const match = matchKaraokeProgress(
        expectedWordsRef.current,
        currentIndexRef.current,
        unconsumedTokens,
        langRef.current
      );

      if (match.lastHeardWords.length > 0) {
        setHeardWordsPreview((prev) => [...prev, ...match.lastHeardWords].slice(-5));
      }

      if (match.steps.length > 0 && match.nextIndex > currentIndexRef.current) {
        currentIndexRef.current = match.nextIndex;
        setCurrentIndex(match.nextIndex);

        const nextStatuses = { ...wordStatusesRef.current };
        for (const step of match.steps) {
          nextStatuses[step.index] = step.status;
        }
        wordStatusesRef.current = nextStatuses;
        setWordStatuses(nextStatuses);

        for (const step of match.steps) {
          if (step.status === 'matched') {
            rewardMatchedWord(step.index);
          }
        }

        if (soundEnabledRef.current) {
          playCorrectBeep();
        }
        onCatActionChange('love');
        completeStoryIfDone(match.nextIndex, nextStatuses);

        if (match.nextIndex < expectedWordsRef.current.length) {
          publishSelfKaraokeState({
            readingHeardText: match.lastHeardWords.join(' '),
          });
        }

        // Consume all tokens up to the matched position (and flush any old noise before it)
        return match.consumedTokenCount > 0 ? match.consumedTokenCount : 'all';
      }

      return 0;
    },
    [rewardMatchedWord, onCatActionChange, completeStoryIfDone, publishSelfKaraokeState]
  );

  const startKaraokeMic = useCallback(() => {
    if (!speechSupported) {
      setMicError(
        'Ваш браузер не поддерживает микрофон Web Speech API. Используйте кнопку «Прочитал(а) слово вслух» для чтения по шагам!'
      );
      return;
    }

    if (currentIndexRef.current >= expectedWordsRef.current.length) {
      resetStoryProgress(true);
    } else if (!raceStartTimeRef.current) {
      const now = Date.now();
      setRaceStartTime(now);
      raceStartTimeRef.current = now;
    }

    stopKaraokeMic();
    cancelReadingSpeech();
    setMicError(null);
    setIsStoryPickerOpen(false);
    keepListeningRef.current = true;
    onCatActionChange('smart');

    const launchSession = () => {
      const controller = createSpeechRecognitionSession({
        lang: langRef.current,
        continuous: true,
        onStart: () => {
          setIsListening(true);
          isListeningRef.current = true;
          publishSelfKaraokeState({ readingIsMicListening: true });
        },
        onKaraokeTokens: (unconsumedTokens) => {
          return handleUnconsumedKaraokeTokens(unconsumedTokens);
        },
        onError: (friendlyMessage, rawCode) => {
          if (rawCode === 'no-speech' && keepListeningRef.current) {
            return;
          }
          keepListeningRef.current = false;
          isPttHoldingRef.current = false;
          setIsPttHolding(false);
          setIsListening(false);
          isListeningRef.current = false;
          setMicError(friendlyMessage);
          onCatActionChange('idle');
          publishSelfKaraokeState({ readingIsMicListening: false });
        },
        onEnd: () => {
          if (
            keepListeningRef.current &&
            currentIndexRef.current < expectedWordsRef.current.length
          ) {
            try {
              setTimeout(() => {
                if (keepListeningRef.current) {
                  launchSession();
                }
              }, 180);
              return;
            } catch {
              // ignore
            }
          }
          isPttHoldingRef.current = false;
          setIsPttHolding(false);
          setIsListening(false);
          isListeningRef.current = false;
          publishSelfKaraokeState({ readingIsMicListening: false });
        },
      });

      recognitionRef.current = controller;
      controller.start();
    };

    launchSession();
  }, [
    speechSupported,
    resetStoryProgress,
    stopKaraokeMic,
    onCatActionChange,
    handleUnconsumedKaraokeTokens,
    publishSelfKaraokeState,
  ]);

  const handleToggleMic = useCallback(() => {
    if (isListeningRef.current) {
      stopKaraokeMic();
      onCatActionChange('idle');
      publishSelfKaraokeState({ readingIsMicListening: false });
    } else {
      startKaraokeMic();
    }
  }, [stopKaraokeMic, onCatActionChange, startKaraokeMic, publishSelfKaraokeState]);

  const handlePttStart = useCallback(() => {
    if (isFinishedRef.current || isPttHoldingRef.current || isListeningRef.current) return;
    isPttHoldingRef.current = true;
    setIsPttHolding(true);
    startKaraokeMic();
  }, [startKaraokeMic]);

  const handlePttEnd = useCallback(() => {
    if (!isPttHoldingRef.current && !isListeningRef.current) return;
    stopKaraokeMicSoft();
  }, [stopKaraokeMicSoft]);

  const handleSpeakCurrentWord = useCallback(() => {
    const activeToken = tokensRef.current[currentIndexRef.current];
    if (!activeToken) return;
    if (isListeningRef.current) {
      stopKaraokeMic();
      onCatActionChange('idle');
      publishSelfKaraokeState({ readingIsMicListening: false });
    }
    speakReadingText(activeToken.clean, langRef.current);
  }, [stopKaraokeMic, onCatActionChange, publishSelfKaraokeState]);

  const handleSpeakCatFeedback = useCallback(() => {
    if (isListeningRef.current) {
      stopKaraokeMic();
      onCatActionChange('idle');
      publishSelfKaraokeState({ readingIsMicListening: false });
    }
    if (isFinishedRef.current) {
      speakReadingText(
        `История прочитана до конца! Молодец! Прочитано слов: ${matchedCount} из ${totalWords}. Точность: ${accuracyPercent} процентов.`,
        'ru'
      );
      return;
    }
    const activeToken = tokensRef.current[currentIndexRef.current];
    if (activeToken) {
      speakReadingText(
        `Сейчас читаем слово: ${activeToken.clean}. Прочитано ${completedCount} из ${totalWords} слов.`,
        'ru'
      );
    }
  }, [
    stopKaraokeMic,
    onCatActionChange,
    publishSelfKaraokeState,
    matchedCount,
    totalWords,
    accuracyPercent,
    completedCount,
  ]);

  // Global Hotkeys (without Alt):
  // 1 — Speak current word, 2 — Speak cat feedback, 3 — Mic (click or walkie-talkie PTT), 4 — Restart story
  useEffect(() => {
    const isInputFocused = () => {
      const activeEl = document.activeElement;
      return (
        activeEl instanceof HTMLElement &&
        (activeEl.tagName === 'INPUT' ||
          activeEl.tagName === 'TEXTAREA' ||
          activeEl.isContentEditable)
      );
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (isCustomEditorOpen) return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (isInputFocused()) return;

      const isKey1 = e.code === 'Digit1' || e.code === 'Numpad1' || e.key === '1';
      const isKey2 = e.code === 'Digit2' || e.code === 'Numpad2' || e.key === '2';
      const isKey3 = e.code === 'Digit3' || e.code === 'Numpad3' || e.key === '3';
      const isKey4 = e.code === 'Digit4' || e.code === 'Numpad4' || e.key === '4';

      if (isKey1) {
        if (e.repeat) return;
        e.preventDefault();
        handleSpeakCurrentWord();
      } else if (isKey2) {
        if (e.repeat) return;
        e.preventDefault();
        handleSpeakCatFeedback();
      } else if (isKey3) {
        if (e.repeat) return;
        e.preventDefault();
        if (!isFinishedRef.current) {
          if (micModeRef.current === 'ptt') {
            handlePttStart();
          } else {
            handleToggleMic();
          }
        }
      } else if (isKey4) {
        if (e.repeat) return;
        e.preventDefault();
        resetStoryProgress(false);
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const isKey3 = e.code === 'Digit3' || e.code === 'Numpad3' || e.key === '3';
      if (isKey3 && micModeRef.current === 'ptt') {
        e.preventDefault();
        handlePttEnd();
      }
    };

    const handleWindowBlur = () => {
      if (micModeRef.current === 'ptt' && (isPttHoldingRef.current || isListeningRef.current)) {
        stopKaraokeMicSoft();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleWindowBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleWindowBlur);
    };
  }, [
    isCustomEditorOpen,
    handleSpeakCurrentWord,
    handleSpeakCatFeedback,
    handleToggleMic,
    handlePttStart,
    handlePttEnd,
    resetStoryProgress,
    stopKaraokeMicSoft,
  ]);

  const handleSkipCurrentWord = () => {
    if (currentIndex >= tokens.length) return;
    if (!raceStartTimeRef.current) {
      const now = Date.now();
      setRaceStartTime(now);
      raceStartTimeRef.current = now;
    }
    recognitionRef.current?.consumeCurrentTranscriptTail();
    const idx = currentIndex;
    const nextIdx = idx + 1;
    const nextStatuses: Record<number, 'matched' | 'skipped'> = {
      ...wordStatusesRef.current,
      [idx]: 'skipped',
    };
    wordStatusesRef.current = nextStatuses;
    setWordStatuses(nextStatuses);
    currentIndexRef.current = nextIdx;
    setCurrentIndex(nextIdx);
    completeStoryIfDone(nextIdx, nextStatuses);
    if (nextIdx < tokens.length) {
      publishSelfKaraokeState();
    }
  };

  const handleParentConfirmStep = () => {
    if (currentIndex >= tokens.length) return;
    if (!raceStartTimeRef.current) {
      const now = Date.now();
      setRaceStartTime(now);
      raceStartTimeRef.current = now;
    }
    recognitionRef.current?.consumeCurrentTranscriptTail();
    const idx = currentIndex;
    const tokenObj = tokens[idx];
    const nextIdx = idx + 1;

    const nextStatuses: Record<number, 'matched' | 'skipped'> = {
      ...wordStatusesRef.current,
      [idx]: 'matched',
    };
    wordStatusesRef.current = nextStatuses;
    setWordStatuses(nextStatuses);
    setHeardWordsPreview((prev) => [...prev.slice(-4), tokenObj.clean]);
    rewardMatchedWord(idx);
    if (soundEnabled) {
      playCorrectBeep();
    }
    currentIndexRef.current = nextIdx;
    setCurrentIndex(nextIdx);
    onCatActionChange('love');
    completeStoryIfDone(nextIdx, nextStatuses);
    if (nextIdx < tokens.length) {
      publishSelfKaraokeState({ readingHeardText: tokenObj.clean });
    }
  };

  const handleSelectStory = (storyId: string) => {
    if (isCoopPlayerRace && !isCoopHost) return;
    setSelectedStoryId(storyId);
    setIsCustomEditorOpen(false);
    setIsStoryPickerOpen(false);
    if (isCoopRoomActive && isCoopHost) {
      publishHostKaraokeConfig(storyId, customStory, false);
    }
  };

  // --- Custom Text Editor Handlers ---
  const handleOpenCustomTextPanel = () => {
    if (isCoopPlayerRace && !isCoopHost) return;
    stopKaraokeMic();
    cancelReadingSpeech();
    setCustomTextError(null);
    setCustomTextWarning(null);
    if (!customTextDraft && customStory) {
      setCustomTitleDraft(customStory.title);
      setCustomTextDraft(customStory.text);
    }
    setIsCustomEditorOpen((prev) => !prev);
  };

  const handleCustomFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = String(event.target?.result || '');
      let sanitized = sanitizeCustomReadingText(content);
      if (sanitized) {
        if (sanitized.length > MAX_COOP_CUSTOM_TEXT_LENGTH) {
          sanitized = sanitized.slice(0, MAX_COOP_CUSTOM_TEXT_LENGTH);
          setCustomTextWarning(
            `Текст был автоматически сокращён до ${MAX_COOP_CUSTOM_TEXT_LENGTH} символов для быстрой синхронизации в кооперативе.`
          );
        } else {
          setCustomTextWarning(null);
        }
        const cleanFileName = file.name.replace(/\.txt$/i, '').trim();
        const nextTitle =
          cleanFileName || (lang === 'en' ? 'My Uploaded Text' : 'Загруженный текст');
        setCustomTitleDraft(nextTitle);
        setCustomTextDraft(sanitized);
        setCustomTextError(null);
      } else {
        setCustomTextError('Файл пуст или не содержит слов для чтения.');
      }
    };
    reader.readAsText(file, 'UTF-8');
    e.target.value = '';
  };

  const handleApplyCustomText = (e: React.FormEvent) => {
    e.preventDefault();
    let sanitized = sanitizeCustomReadingText(customTextDraft);
    if (sanitized.length > MAX_COOP_CUSTOM_TEXT_LENGTH) {
      sanitized = sanitized.slice(0, MAX_COOP_CUSTOM_TEXT_LENGTH);
      setCustomTextWarning(
        `Текст был сокращён до ${MAX_COOP_CUSTOM_TEXT_LENGTH} символов для стабильной синхронизации в кооперативе.`
      );
    } else {
      setCustomTextWarning(null);
    }
    const parsedTokens = tokenizeStoryWords(sanitized);
    if (!sanitized || parsedTokens.length === 0) {
      setCustomTextError('Пожалуйста, введите или загрузите текст хотя бы из одного слова.');
      return;
    }
    const defaultTitle = lang === 'en' ? 'My Custom Text' : 'Мой свой текст';
    const nextStory: StoredCustomStory = {
      title: customTitleDraft.trim() || defaultTitle,
      text: sanitized,
    };
    setCustomStory(nextStory);
    saveStoredCustomStory(lang, nextStory);
    setSelectedStoryId('custom');
    setIsCustomEditorOpen(false);
    setCustomTextError(null);

    if (isCoopRoomActive && isCoopHost) {
      publishHostKaraokeConfig('custom', nextStory, false);
    }
  };

  const handleClearCustomText = () => {
    setCustomTitleDraft('');
    setCustomTextDraft('');
    setCustomTextError(null);
    setCustomTextWarning(null);
    setCustomStory(null);
    saveStoredCustomStory(lang, null);
    const fallbackId = stories[0]?.id || '';
    if (selectedStoryId === 'custom') {
      setSelectedStoryId(fallbackId);
      if (isCoopRoomActive && isCoopHost) {
        publishHostKaraokeConfig(fallbackId, null, false);
      }
    }
  };

  return (
    <div data-testid="karaoke-reading-game-panel" className="w-full flex flex-col gap-4">
      <input
        ref={fileInputRef}
        type="file"
        accept=".txt,text/plain"
        onChange={handleCustomFileUpload}
        className="hidden"
      />

      {/* Live Two-Player Co-op Race Banner */}
      <ReadingCoopRaceBanner
        isCoopRoomActive={isCoopRoomActive}
        roomRole={roomRole}
        isCoopHost={isCoopHost}
        coopPartner={coopPartner}
        subModeLabel={`🎤 Караоке (${currentStory?.title || 'Текст'})`}
        selfProgressPercent={progressPercent}
        selfWordsRead={completedCount}
        selfWordsTotal={totalWords}
        selfAccuracy={accuracyPercent}
        selfElapsedSeconds={elapsedSeconds}
        selfIsFinished={isFinished}
        selfFinishedAt={finishedAtTime}
        selfExpectedWord={tokens[currentIndex]?.clean}
        selfIsListening={isListening}
        isFocusMode={isFocusMode}
        onStartNewRound={handleHostStartKaraokeRace}
      />

      {/* Compact Collapsible Story Selector Bar + Custom Text Trigger + Co-op Start Race Button (hidden in Focus Mode) */}
      {!isFocusMode && (
      <div
        data-testid="karaoke-story-selector-bar"
        className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs px-3 sm:px-4 py-2.5 flex flex-col gap-2.5"
      >
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-black text-slate-800 bg-teal-50 border border-teal-200 px-3 py-1 rounded-xl">
              <span>{currentStory?.emoji}</span>
              <span className="truncate max-w-[240px]">{currentStory?.title}</span>
            </span>

            <button
              type="button"
              data-testid="karaoke-toggle-story-picker-btn"
              onClick={() => setIsStoryPickerOpen((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-black text-xs transition cursor-pointer"
              title="Развернуть или свернуть список историй"
            >
              <BookOpen className="w-3.5 h-3.5 text-teal-600" />
              <span>📚 Выбрать историю</span>
              {isStoryPickerOpen ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {lang === 'en' && currentStory?.hint && (
              <button
                type="button"
                data-testid="karaoke-toggle-translation-btn"
                onClick={() => setShowStoryTranslation((prev) => !prev)}
                className="flex items-center gap-1 text-xs font-bold text-indigo-600 hover:text-indigo-800 bg-indigo-50 px-2.5 py-1.5 rounded-xl transition cursor-pointer"
              >
                {showStoryTranslation ? (
                  <>
                    <EyeOff className="w-3.5 h-3.5" />
                    <span>Скрыть перевод истории</span>
                  </>
                ) : (
                  <>
                    <Eye className="w-3.5 h-3.5" />
                    <span>Показать перевод истории</span>
                  </>
                )}
              </button>
            )}

            {(!isCoopPlayerRace || isCoopHost) && (
              <button
                type="button"
                data-testid="karaoke-custom-text-btn"
                onClick={handleOpenCustomTextPanel}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-black border transition cursor-pointer whitespace-nowrap ${
                  selectedStoryId === 'custom' || isCustomEditorOpen
                    ? 'bg-amber-100 text-amber-950 border-amber-400 shadow-2xs'
                    : 'bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-300'
                }`}
              >
                <FileText className="w-4 h-4 text-amber-700" />
                <span>📝 Свой текст</span>
              </button>
            )}

            {isCoopPlayerRace && isCoopHost && (
              <button
                type="button"
                data-testid="karaoke-start-race-btn"
                onClick={handleHostStartKaraokeRace}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs sm:text-sm shadow-2xs transition active:scale-95 cursor-pointer"
              >
                <Rocket className="w-4 h-4" />
                <span>🚀 Старт гонки чтения</span>
              </button>
            )}
          </div>
        </div>

        {/* Built-in Stories + Saved Custom Story Card (collapsible) */}
        {isStoryPickerOpen && (
          <div data-testid="karaoke-story-picker-drawer" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pt-1 border-t border-slate-100">
            {stories.map((story) => {
              const isSelected = story.id === currentStory?.id && selectedStoryId !== 'custom';
              return (
                <button
                  key={story.id}
                  type="button"
                  data-testid={`karaoke-story-${story.id}`}
                  disabled={isCoopPlayerRace && !isCoopHost}
                  onClick={() => handleSelectStory(story.id)}
                  className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-left text-xs sm:text-sm font-black border transition cursor-pointer disabled:opacity-60 ${
                    isSelected
                      ? 'bg-teal-50 text-teal-900 border-teal-400 shadow-2xs'
                      : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                  }`}
                >
                  <span className="flex items-center gap-2 truncate">
                    <span className="text-lg shrink-0">{story.emoji}</span>
                    <span className="truncate">{story.title}</span>
                  </span>
                  <span className="text-[11px] font-bold text-slate-400 shrink-0">
                    {story.difficulty === 'easy' ? 'Лёгкий' : 'Средний'}
                  </span>
                </button>
              );
            })}

            {customStory && (
              <button
                type="button"
                data-testid="karaoke-story-custom"
                disabled={isCoopPlayerRace && !isCoopHost}
                onClick={() => handleSelectStory('custom')}
                className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-left text-xs sm:text-sm font-black border transition cursor-pointer disabled:opacity-60 ${
                  selectedStoryId === 'custom'
                    ? 'bg-amber-100 text-amber-950 border-amber-400 shadow-2xs'
                    : 'bg-amber-50/70 hover:bg-amber-100/80 text-amber-900 border-amber-200'
                }`}
              >
                <span className="flex items-center gap-2 truncate">
                  <span className="text-lg shrink-0">📝</span>
                  <span className="truncate">{customStory.title}</span>
                </span>
                <span className="text-[11px] font-bold text-amber-700 shrink-0">Свой</span>
              </button>
            )}
          </div>
        )}

        {customTextWarning && (
          <div
            data-testid="karaoke-custom-warning"
            className="text-xs font-bold text-amber-900 bg-amber-50 border border-amber-300 rounded-xl px-3 py-2"
          >
            ⚠️ {customTextWarning}
          </div>
        )}

        {/* Collapsible Custom Text Editor Panel */}
        {isCustomEditorOpen && (!isCoopPlayerRace || isCoopHost) && (
          <form
            data-testid="karaoke-custom-editor-panel"
            onSubmit={handleApplyCustomText}
            className="mt-2 bg-amber-50/70 border border-amber-300 rounded-2xl p-4 flex flex-col gap-3"
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-xs sm:text-sm font-black text-amber-950">
                📝 Добавь свой текст для Караоке-чтения ({lang === 'en' ? 'на английском' : 'на русском'}, до {MAX_COOP_CUSTOM_TEXT_LENGTH} симв.):
              </span>
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  data-testid="karaoke-upload-txt-btn"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-amber-100 text-amber-950 font-black text-xs border border-amber-300 transition cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5 text-amber-700" />
                  <span>Загрузить .txt файл</span>
                </button>

                {(customTextDraft || customStory) && (
                  <button
                    type="button"
                    data-testid="karaoke-clear-custom-text-btn"
                    onClick={handleClearCustomText}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white hover:bg-rose-50 text-rose-700 font-bold text-xs border border-rose-200 transition cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Очистить</span>
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                data-testid="karaoke-custom-title-input"
                value={customTitleDraft}
                onChange={(e) => setCustomTitleDraft(e.target.value)}
                maxLength={60}
                placeholder="Название текста (необязательно)..."
                aria-label="Название своего текста"
                className="sm:w-64 px-3 py-2 rounded-xl bg-white border border-amber-300 text-slate-800 text-xs sm:text-sm font-bold focus:outline-none focus:ring-2 focus:ring-amber-400"
              />
              <span className="text-[11px] font-bold text-amber-800 self-center">
                {isCoopRoomActive
                  ? 'Текст автоматически передастся твоему напарнику по комнате!'
                  : 'Текст сохраняется автоматически и не пропадёт после обновления страницы.'}
              </span>
            </div>

            <textarea
              data-testid="karaoke-custom-textarea"
              value={customTextDraft}
              onChange={(e) => {
                const rawVal = e.target.value;
                if (rawVal.length > MAX_COOP_CUSTOM_TEXT_LENGTH) {
                  setCustomTextWarning(
                    `Максимальная длина текста для синхронизации — ${MAX_COOP_CUSTOM_TEXT_LENGTH} символов.`
                  );
                  setCustomTextDraft(rawVal.slice(0, MAX_COOP_CUSTOM_TEXT_LENGTH));
                } else {
                  setCustomTextDraft(rawVal);
                }
                if (customTextError) setCustomTextError(null);
              }}
              rows={4}
              maxLength={MAX_COOP_CUSTOM_TEXT_LENGTH}
              placeholder={
                lang === 'en'
                  ? 'Paste or type any English text or story here...'
                  : 'Вставь или напиши сюда любой рассказ, сказку или упражнение для чтения вслух...'
              }
              aria-label="Поле ввода своего текста для чтения"
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-amber-300 text-slate-900 text-sm font-bold leading-relaxed focus:outline-none focus:ring-2 focus:ring-amber-400"
            />

            {customTextError && (
              <div
                data-testid="karaoke-custom-error"
                className="text-xs font-black text-rose-700"
              >
                {customTextError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => setIsCustomEditorOpen(false)}
                className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs border border-slate-300 transition cursor-pointer"
              >
                Закрыть
              </button>
              <button
                type="submit"
                data-testid="karaoke-apply-custom-text-btn"
                className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-black text-xs sm:text-sm shadow-2xs transition cursor-pointer"
              >
                {isCoopRoomActive && isCoopHost
                  ? 'Сохранить и отправить напарнику'
                  : 'Начать читать этот текст'}
              </button>
            </div>
          </form>
        )}
      </div>
      )}

      {/* Main Karaoke Reading Board */}
      <div className="bg-white rounded-3xl border-2 border-teal-200/80 shadow-sm p-5 sm:p-7 flex flex-col gap-5">
        {/* Progress Header */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2 flex-wrap text-xs sm:text-sm font-black">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-slate-700 flex items-center gap-1.5">
                <span>{currentStory?.emoji}</span>
                <span data-testid="karaoke-active-story-title">{currentStory?.title}</span>
              </span>
              {selectedStoryId === 'custom' && (!isCoopPlayerRace || isCoopHost) && (
                <button
                  type="button"
                  data-testid="karaoke-edit-custom-btn"
                  onClick={() => {
                    stopKaraokeMic();
                    setIsCustomEditorOpen(true);
                  }}
                  className="flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 text-xs font-bold border border-amber-300 transition cursor-pointer"
                >
                  <Edit3 className="w-3 h-3" />
                  <span>Изменить свой текст</span>
                </button>
              )}
            </div>

            <span
              data-testid="karaoke-progress-label"
              className="text-teal-800 font-mono tabular-nums"
            >
              Прочитано {completedCount} из {totalWords} слов ({progressPercent}%)
            </span>
          </div>

          <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden border border-slate-200">
            <div
              className="h-full bg-gradient-to-r from-teal-500 to-emerald-500 rounded-full transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>

        {/* Karaoke Word Stream */}
        <div
          data-testid="karaoke-words-container"
          className="bg-slate-50/80 border border-slate-200/90 rounded-2xl p-4 sm:p-6 flex flex-wrap items-center gap-2.5 sm:gap-3 leading-relaxed"
        >
          {tokens.map((token) => {
            const isPast = token.index < currentIndex;
            const isCurrent = token.index === currentIndex && !isFinished;
            const status = wordStatuses[token.index];

            let wordStyle =
              'bg-white text-slate-600 border-slate-200 hover:border-slate-300';
            if (isPast) {
              wordStyle =
                status === 'skipped'
                  ? 'bg-amber-100/80 text-amber-900 border-amber-300'
                  : 'bg-emerald-100 text-emerald-900 border-emerald-400';
            } else if (isCurrent) {
              wordStyle =
                'bg-amber-300 text-slate-950 border-2 border-amber-600 shadow-sm scale-105 ring-4 ring-amber-200/70';
            }

            const wordHint =
              lang === 'en' ? getEnglishWordTranslation(token.clean) : undefined;

            return (
              <span
                key={token.index}
                data-testid={`karaoke-word-${token.index}`}
                data-state={isPast ? status || 'matched' : isCurrent ? 'current' : 'upcoming'}
                onClick={() => {
                  if (isListeningRef.current) {
                    stopKaraokeMic();
                    onCatActionChange('idle');
                    publishSelfKaraokeState({ readingIsMicListening: false });
                  }
                  speakReadingText(token.clean, lang);
                }}
                title={
                  wordHint
                    ? `${token.clean.toUpperCase()} — Перевод: ${wordHint} (нажми, чтобы послушать)`
                    : 'Нажми на слово, чтобы послушать его произношение'
                }
                className={`px-3 py-1.5 rounded-xl text-lg sm:text-2xl font-black border transition-all duration-200 cursor-pointer select-none ${wordStyle}`}
              >
                {token.display}
              </span>
            );
          })}
        </div>

        {/* Active English Word Translation + Story Translation for English */}
        {lang === 'en' && (
          <div className="flex flex-col gap-2">
            {!isFinished && tokens[currentIndex] && getEnglishWordTranslation(tokens[currentIndex].clean) && (
              <div
                data-testid="karaoke-current-word-translation"
                className="bg-amber-50 border border-amber-300 text-amber-950 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-black flex items-center gap-2 flex-wrap"
              >
                <span>🇬🇧 Текущее слово:</span>
                <span className="px-2 py-0.5 rounded-lg bg-amber-300 text-slate-950">
                  {tokens[currentIndex].clean.toUpperCase()}
                </span>
                <span>—</span>
                <span className="text-indigo-800">
                  Перевод: {getEnglishWordTranslation(tokens[currentIndex].clean)}
                </span>
              </div>
            )}

            {currentStory?.hint && showStoryTranslation && (
              <div
                data-testid="karaoke-story-translation"
                className="bg-indigo-50/70 border border-indigo-200 text-indigo-950 rounded-2xl px-4 py-3 text-xs sm:text-sm font-bold"
              >
                Перевод истории: {currentStory.hint}
              </div>
            )}
          </div>
        )}

        {/* Walkie-Talkie Active Badge in Karaoke */}
        {micMode === 'ptt' && !isFinished && (
          <div
            data-testid="karaoke-ptt-badge"
            className={`px-4 py-2 rounded-xl text-xs font-black border flex items-center gap-2 transition ${
              isListening || isPttHolding
                ? 'bg-rose-100 text-rose-900 border-rose-400 animate-pulse'
                : 'bg-amber-50 text-amber-950 border-amber-300'
            }`}
          >
            <span>
              {isListening || isPttHolding
                ? '🔴 В эфире — читай выделенные слова вслух, отпусти [3] для паузы!'
                : '📻 Режим рации: зажми [3] и читай, отпусти — пауза'}
            </span>
          </div>
        )}

        {/* Control Buttons Bar */}
        <div className="flex items-center justify-between gap-2.5 flex-wrap">
          <div className="flex items-center gap-2 flex-wrap">
            {micMode === 'ptt' ? (
              <button
                type="button"
                data-testid="karaoke-toggle-mic-btn"
                disabled={isFinished}
                onPointerDown={(e) => {
                  e.preventDefault();
                  handlePttStart();
                }}
                onPointerUp={(e) => {
                  e.preventDefault();
                  handlePttEnd();
                }}
                onPointerLeave={() => {
                  if (isPttHoldingRef.current) handlePttEnd();
                }}
                onPointerCancel={() => {
                  if (isPttHoldingRef.current) handlePttEnd();
                }}
                title="Режим рации: зажми и удерживай кнопку (или клавишу 3), пока читаешь"
                className={`flex items-center gap-2 px-5 py-3 rounded-2xl font-black text-xs sm:text-sm shadow-sm transition active:scale-95 cursor-pointer disabled:opacity-40 touch-none select-none ${
                  isListening || isPttHolding
                    ? 'bg-rose-600 text-white ring-4 ring-rose-300 animate-pulse'
                    : 'bg-amber-500 hover:bg-amber-600 text-slate-950'
                }`}
              >
                {isListening || isPttHolding ? (
                  <>
                    <Mic className="w-4 h-4 animate-bounce" />
                    <span>🔴 В эфире — говори...</span>
                  </>
                ) : (
                  <>
                    <Mic className="w-4 h-4" />
                    <span>📻 Держи и читай (3)</span>
                  </>
                )}
              </button>
            ) : (
              <button
                type="button"
                data-testid="karaoke-toggle-mic-btn"
                onClick={handleToggleMic}
                disabled={isFinished}
                title="Старт или пауза микрофона чтения (клавиша 3)"
                className={`flex items-center gap-2 px-5 py-3 rounded-2xl font-black text-xs sm:text-sm shadow-sm transition active:scale-95 cursor-pointer disabled:opacity-40 ${
                  isListening
                    ? 'bg-rose-600 hover:bg-rose-700 text-white ring-4 ring-rose-300 animate-pulse'
                    : 'bg-teal-600 hover:bg-teal-700 text-white'
                }`}
              >
                {isListening ? (
                  <>
                    <MicOff className="w-4 h-4" />
                    <span>Пауза чтения (3)</span>
                  </>
                ) : (
                  <>
                    <Mic className="w-4 h-4" />
                    <span>🎤 Старт / Пауза (3)</span>
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              data-testid="karaoke-speak-word-btn"
              onClick={handleSpeakCurrentWord}
              disabled={isFinished}
              title="Озвучить текущее подсвеченное слово (клавиша 1)"
              className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-amber-100 hover:bg-amber-200 disabled:opacity-40 text-amber-950 font-black text-xs border border-amber-300 transition active:scale-95 cursor-pointer"
            >
              <Volume2 className="w-4 h-4 text-amber-700" />
              <span>🔊 Озвучить слово (1)</span>
            </button>

            <button
              type="button"
              data-testid="karaoke-speak-feedback-btn"
              onClick={handleSpeakCatFeedback}
              title="Озвучить подсказку или отзыв котика (клавиша 2)"
              className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-black text-xs border border-slate-300 transition active:scale-95 cursor-pointer"
            >
              <Volume2 className="w-4 h-4 text-teal-600" />
              <span>🔊 Отзыв котика (2)</span>
            </button>

            <button
              type="button"
              data-testid="karaoke-parent-step-btn"
              onClick={handleParentConfirmStep}
              disabled={isFinished}
              className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 disabled:opacity-40 text-emerald-800 font-black text-xs border border-emerald-300 transition active:scale-95 cursor-pointer"
              title="Отметить текущее подсвеченное слово как прочитанное вслух"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>Прочитал(а) слово вслух</span>
            </button>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              data-testid="karaoke-skip-word-btn"
              onClick={handleSkipCurrentWord}
              disabled={isFinished}
              className="flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-slate-700 font-bold text-xs transition cursor-pointer"
            >
              <SkipForward className="w-3.5 h-3.5" />
              <span>⏭️ Пропустить слово</span>
            </button>

            <button
              type="button"
              data-testid="karaoke-restart-btn"
              onClick={() => resetStoryProgress(false)}
              title="Начать чтение этого текста сначала (клавиша 4)"
              className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-black text-xs border border-slate-300 transition cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>🔄 Начать текст заново (4)</span>
            </button>
          </div>
        </div>

        {/* Live "Cat Hears: ..." Debugging & Feedback Line */}
        <div
          data-testid="karaoke-cat-hears-line"
          className="bg-slate-100/90 border border-slate-200 rounded-xl px-3.5 py-2 text-xs font-bold text-slate-600 flex items-center justify-between gap-2 flex-wrap"
        >
          <span>
            🐾 Котик слышит:{' '}
            <b className="font-mono text-slate-900">
              {heardWordsPreview.length > 0
                ? heardWordsPreview.join(' · ')
                : isListening
                ? 'слушаю твой голос...'
                : micMode === 'ptt'
                ? 'зажми клавишу 3 (или кнопку микрофона) и читай вслух'
                : 'нажми «Старт / Пауза» (3) или «Прочитал(а) слово вслух»'}
            </b>
          </span>
          <span className="text-slate-500 tabular-nums">
            Точность: <b className="text-teal-700">{accuracyPercent}%</b>
          </span>
        </div>

        {micError && (
          <div className="bg-amber-50 border border-amber-300 text-amber-950 rounded-2xl px-4 py-3 text-xs font-bold">
            {micError}
          </div>
        )}

        {/* Story Completion Celebration Card */}
        {isFinished && (
          <div
            data-testid="karaoke-finished-card"
            className="bg-emerald-50 border-2 border-emerald-400 rounded-2xl p-5 text-center flex flex-col items-center gap-2 animate-fade-in"
          >
            <Trophy className="w-10 h-10 text-amber-500" />
            <h3 className="text-xl sm:text-2xl font-black text-emerald-950">
              История прочитана до конца! Молодец! 🎉
            </h3>
            <p className="text-xs sm:text-sm font-bold text-emerald-800">
              Прочитано слов: <b className="tabular-nums">{matchedCount}</b> из{' '}
              <b className="tabular-nums">{totalWords}</b> · Итоговая точность:{' '}
              <b className="tabular-nums">{accuracyPercent}%</b>
              {elapsedSeconds > 0 ? (
                <>
                  {' '}
                  · Время: <b className="tabular-nums">{elapsedSeconds} сек</b>
                </>
              ) : null}{' '}
              · Бонус за историю: <b>+25 XP</b>
            </p>
            <div className="mt-2 flex items-center justify-center gap-2.5 flex-wrap">
              <button
                type="button"
                onClick={handleSpeakCatFeedback}
                className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white hover:bg-emerald-100 text-emerald-900 font-black text-xs sm:text-sm border border-emerald-300 transition cursor-pointer"
              >
                <Volume2 className="w-4 h-4 text-emerald-700" />
                <span>🔊 Озвучить результат (2)</span>
              </button>
              <button
                type="button"
                onClick={() => resetStoryProgress(false)}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs sm:text-sm shadow-2xs transition cursor-pointer"
              >
                🔄 Прочитать историю ещё раз (4)
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
