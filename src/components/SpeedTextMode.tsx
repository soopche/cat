import React, { useState, useEffect, useRef, useCallback } from 'react';
import { 
  Zap, 
  RotateCcw, 
  Sparkles, 
  Upload, 
  BookOpen, 
  Trophy, 
  CheckCircle, 
  Play, 
  FileText,
  Users,
  Crown,
  Eye,
  EyeOff,
  ChevronUp,
  ChevronDown,
  Volume2,
  Lightbulb,
  List,
  BookmarkPlus,
  Trash2,
  Plus,
  X
} from 'lucide-react';
import { PRESET_STORIES } from '../data/words';
import { VirtualKeyboard } from './VirtualKeyboard';
import { DictationModeToolbar } from './DictationModeToolbar';
import { FreeDictationArena } from './FreeDictationArena';
import { 
  playCorrectBeep, 
  playErrorTone, 
  playSuccessFanfare, 
  launchConfetti,
  speakRussianText
} from '../utils/soundAndEffects';
import {
  evaluateFreeDictation,
  DictationEvaluationResult
} from '../utils/dictationEvaluator';
import {
  SpeedTextChunkMode,
  splitTextIntoDictationChunks,
  findChunkIndexForOffset,
  formatSpeedDictationSpeech
} from '../utils/textDictationChunks';
import {
  SavedSpeedText,
  createSavedSpeedText,
  loadLocalSavedSpeedTexts,
  saveLocalSavedSpeedTexts,
  mergeSavedSpeedTexts,
  sanitizeSavedSpeedTextList
} from '../utils/savedSpeedTexts';
import {
  ScoreRecord,
  loadUserSavedSpeedTexts,
  saveUserSavedSpeedTexts
} from '../firebase';
import { User } from 'firebase/auth';
import {
  CoopPlayerState,
  CoopGameConfig,
  PetDictationFormat,
  determineCoopWinner
} from '../utils/mqttCoopRoom';

interface SpeedTextModeProps {
  user: User | null;
  playerName?: string;
  onChangePlayerName?: (name: string) => void;
  soundEnabled: boolean;
  onSaveRecord: (rec: ScoreRecord) => void;
  onAddXp: (amount: number) => void;
  kbScale: number;
  onSetKbScale: (s: number) => void;
  isMobileMode: boolean;
  onToggleMobileMode: () => void;
  isFocusMode?: boolean;
  isRewardMode?: boolean;
  onWordCompleted?: (wordsCount?: number, charLength?: number) => void;
  onSpeedTextCompleted?: (wpm: number, accuracy: number) => void;
  // Co-op props
  isCoopRoomActive?: boolean;
  isCoopHost?: boolean;
  coopPartner?: CoopPlayerState | null;
  coopSharedConfig?: CoopGameConfig | null;
  coopRoundTrigger?: number;
  onPublishCoopConfig?: (config: Partial<CoopGameConfig>, startRound?: boolean) => void;
  onUpdateCoopSelfProgress?: (patch: Partial<CoopPlayerState>) => void;
  // Dictation props
  dictationFormat?: PetDictationFormat;
  onDictationFormatChange?: (format: PetDictationFormat) => void;
  speedChunkMode?: SpeedTextChunkMode;
  onSpeedChunkModeChange?: (mode: SpeedTextChunkMode) => void;
}

// Sanitize custom or preset text so uncommon typographic symbols don't trap the user on tablet/desktop keyboards
export function sanitizeTypingText(raw: string): string {
  return raw
    .replace(/\r\n/g, ' ')
    .replace(/\n/g, ' ')
    .replace(/[—–−]/g, '-')
    .replace(/[«»„“”"]/g, '"')
    .replace(/\u00A0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 1500);
}

export const SpeedTextMode: React.FC<SpeedTextModeProps> = ({
  user,
  playerName = '',
  onChangePlayerName,
  soundEnabled,
  onSaveRecord,
  onAddXp,
  kbScale,
  onSetKbScale,
  isMobileMode,
  onToggleMobileMode,
  isFocusMode = false,
  onWordCompleted,
  onSpeedTextCompleted,
  isCoopRoomActive = false,
  isCoopHost = false,
  coopPartner = null,
  coopSharedConfig = null,
  coopRoundTrigger = 0,
  onPublishCoopConfig,
  onUpdateCoopSelfProgress,
  dictationFormat = 'off',
  onDictationFormatChange,
  speedChunkMode = 'sentence',
  onSpeedChunkModeChange
}) => {
  const [selectedStoryId, setSelectedStoryId] = useState<string>(PRESET_STORIES[0].id);
  const [targetText, setTargetText] = useState<string>(() => sanitizeTypingText(PRESET_STORIES[0].text));
  const [typedText, setTypedText] = useState<string>('');
  const [errorsCount, setErrorsCount] = useState<number>(0);
  const [startTime, setStartTime] = useState<number | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [isFinished, setIsFinished] = useState<boolean>(false);
  const [finishedAtTime, setFinishedAtTime] = useState<number | undefined>(undefined);
  const [showCustomModal, setShowCustomModal] = useState<boolean>(false);
  const [showSavedListModal, setShowSavedListModal] = useState<boolean>(false);
  const [customTitleDraft, setCustomTitleDraft] = useState<string>('');
  const [customTextDraft, setCustomTextDraft] = useState<string>('');
  const [savedTexts, setSavedTexts] = useState<SavedSpeedText[]>(() => loadLocalSavedSpeedTexts());
  const [wpm, setWpm] = useState<number>(0);
  const [cpm, setCpm] = useState<number>(0);
  const [accuracy, setAccuracy] = useState<number>(100);
  const [hasSaved, setHasSaved] = useState<boolean>(false);
  const [hintKey, setHintKey] = useState<string | null>(null);
  const [hintTimerResetTick, setHintTimerResetTick] = useState<number>(0);
  const [isStorySelectorCollapsed, setIsStorySelectorCollapsed] = useState<boolean>(false);
  const [isStatsVisible, setIsStatsVisible] = useState<boolean>(true);
  const [racePhase, setRacePhase] = useState<'ready' | 'countdown' | 'racing'>('ready');
  const [countdownValue, setCountdownValue] = useState<number>(3);
  // Guided & Free Dictation state
  const [guidedRevealedIndex, setGuidedRevealedIndex] = useState<number>(0);
  const [freeChunkIndex, setFreeChunkIndex] = useState<number>(0);
  const [freeChunkTyped, setFreeChunkTyped] = useState<string>('');
  const [freeChunkEvaluation, setFreeChunkEvaluation] = useState<DictationEvaluationResult | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const textContainerRef = useRef<HTMLDivElement>(null);
  const tabletInputRef = useRef<HTMLInputElement>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const countdownIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const racePhaseRef = useRef<'ready' | 'countdown' | 'racing'>('ready');
  const typedTextRef = useRef<string>('');
  const errorsCountRef = useRef<number>(0);
  const lastKeydownTimeRef = useRef<number>(0);
  const appliedConfigIdRef = useRef<string>('');
  const lastStartedRoundAtRef = useRef<number>(0);
  const prevRoundTriggerRef = useRef<number>(coopRoundTrigger);
  const guidedMissStreakRef = useRef<number>(0);
  const lastSpokenGuidedChunkRef = useRef<number>(-1);
  const freeVariantCounterRef = useRef<number>(0);
  const freePerfectCountRef = useRef<number>(0);
  const freeAccSumRef = useRef<number>(0);
  const freeCompletedChunksRef = useRef<number>(0);
  const prevDictationKeyRef = useRef<string>(`${dictationFormat}:${speedChunkMode}`);

  racePhaseRef.current = racePhase;
  typedTextRef.current = typedText;
  errorsCountRef.current = errorsCount;

  const chunks = React.useMemo(
    () => splitTextIntoDictationChunks(targetText, speedChunkMode),
    [targetText, speedChunkMode]
  );
  const guidedChunkIdx = React.useMemo(
    () => findChunkIndexForOffset(chunks, typedText.length),
    [chunks, typedText.length]
  );
  const activeGuidedChunk = chunks[guidedChunkIdx] || null;
  const activeFreeChunk = chunks[freeChunkIndex] || null;

  // Hydrate & merge user's saved custom texts from Firestore when signed in
  useEffect(() => {
    if (!user?.uid) return;
    let cancelled = false;
    loadUserSavedSpeedTexts(user.uid)
      .then((cloudRaw) => {
        if (cancelled) return;
        const cloudSafe = sanitizeSavedSpeedTextList(cloudRaw);
        const localSafe = loadLocalSavedSpeedTexts();
        const merged = mergeSavedSpeedTexts(localSafe, cloudSafe);
        setSavedTexts(merged);
        saveLocalSavedSpeedTexts(merged);
        if (merged.length > cloudSafe.length) {
          void saveUserSavedSpeedTexts(user.uid, merged).catch(() => {});
        }
      })
      .catch(() => {
        // Keep local saved texts if cloud fetch fails
      });
    return () => {
      cancelled = true;
    };
  }, [user?.uid]);

  const persistSavedTexts = useCallback(
    (nextList: SavedSpeedText[]) => {
      const safe = sanitizeSavedSpeedTextList(nextList);
      setSavedTexts(safe);
      saveLocalSavedSpeedTexts(safe);
      if (user?.uid) {
        void saveUserSavedSpeedTexts(user.uid, safe).catch(() => {});
      }
    },
    [user?.uid]
  );

  const activeSavedStory = React.useMemo(
    () => savedTexts.find((item) => item.id === selectedStoryId) || null,
    [savedTexts, selectedStoryId]
  );

  // Cleanup countdown interval on unmount
  useEffect(() => {
    return () => {
      if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current);
    };
  }, []);

  // Reset or switch text (returns to 'ready' preparation phase)
  const resetTest = useCallback((newText?: string, broadcastToCoop: boolean = false, newStoryId?: string) => {
    if (countdownIntervalRef.current) {
      clearInterval(countdownIntervalRef.current);
      countdownIntervalRef.current = null;
    }
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }

    const rawToUse = newText !== undefined ? newText : targetText;
    const textToUse = sanitizeTypingText(rawToUse) || sanitizeTypingText(PRESET_STORIES[0].text);
    setTypedText('');
    typedTextRef.current = '';
    setErrorsCount(0);
    errorsCountRef.current = 0;
    setStartTime(null);
    setElapsedSeconds(0);
    setIsFinished(false);
    setFinishedAtTime(undefined);
    setWpm(0);
    setCpm(0);
    setAccuracy(100);
    setHasSaved(false);
    setHintKey(null);
    setHintTimerResetTick(t => t + 1);
    setRacePhase('ready');
    racePhaseRef.current = 'ready';
    setCountdownValue(3);
    setTargetText(textToUse);
    setGuidedRevealedIndex(0);
    guidedMissStreakRef.current = 0;
    lastSpokenGuidedChunkRef.current = -1;
    setFreeChunkIndex(0);
    setFreeChunkTyped('');
    setFreeChunkEvaluation(null);
    freeAccSumRef.current = 0;
    freeCompletedChunksRef.current = 0;

    onUpdateCoopSelfProgress?.({
      mode: 'speed_text',
      progressPercent: 0,
      wordsCompleted: 0,
      wpm: 0,
      cpm: 0,
      accuracy: 100,
      elapsedSeconds: 0,
      isFinished: false,
      finishedAt: undefined,
      typingDictationFormat: dictationFormat,
      speedDictationChunkMode: speedChunkMode,
      petFreeDictationText: '',
      petFreeDictationSubmitted: false,
      petFreeDictationAccuracy: undefined
    });

    if (broadcastToCoop && isCoopRoomActive && isCoopHost) {
      onPublishCoopConfig?.(
        {
          mode: 'speed_text',
          speedStoryId: newStoryId || selectedStoryId,
          speedTargetText: textToUse,
          sprintStartedAt: undefined,
          typingDictationFormat: dictationFormat,
          speedDictationChunkMode: speedChunkMode
        },
        false
      );
    }
  }, [targetText, isCoopRoomActive, isCoopHost, selectedStoryId, dictationFormat, speedChunkMode, onPublishCoopConfig, onUpdateCoopSelfProgress]);

  // Reset cleanly when dictation format or chunk granularity changes
  useEffect(() => {
    const key = `${dictationFormat}:${speedChunkMode}`;
    if (key !== prevDictationKeyRef.current) {
      prevDictationKeyRef.current = key;
      resetTest(targetText, false, selectedStoryId);
    }
  }, [dictationFormat, speedChunkMode, targetText, selectedStoryId, resetTest]);

  // Launch 3, 2, 1 countdown and then unlock typing + start timer simultaneously
  const beginCountdown = useCallback((textOverride?: string, storyIdOverride?: string) => {
    const activeEl = document.activeElement;
    if (
      activeEl instanceof HTMLElement &&
      activeEl !== tabletInputRef.current &&
      (activeEl.tagName === 'BUTTON' || activeEl.tagName === 'INPUT')
    ) {
      activeEl.blur();
    }

    resetTest(textOverride, false, storyIdOverride);
    setRacePhase('countdown');
    racePhaseRef.current = 'countdown';
    setCountdownValue(3);
    if (soundEnabled) playCorrectBeep();

    let count = 3;
    countdownIntervalRef.current = setInterval(() => {
      count -= 1;
      if (count >= 1) {
        setCountdownValue(count);
        if (soundEnabled) playCorrectBeep();
      } else {
        if (countdownIntervalRef.current) {
          clearInterval(countdownIntervalRef.current);
          countdownIntervalRef.current = null;
        }
        setRacePhase('racing');
        racePhaseRef.current = 'racing';
        setStartTime(Date.now());
        if (soundEnabled) playCorrectBeep();
      }
    }, 1000);
  }, [resetTest, soundEnabled]);

  // Start button handler (Solo or Co-op Host)
  const handleStartRace = useCallback((e?: React.MouseEvent<HTMLButtonElement>) => {
    e?.currentTarget.blur();
    if (isCoopRoomActive && isCoopHost) {
      const startedAt = Date.now();
      lastStartedRoundAtRef.current = startedAt;
      onPublishCoopConfig?.(
        {
          mode: 'speed_text',
          speedStoryId: selectedStoryId,
          speedTargetText: targetText,
          sprintStartedAt: startedAt,
          typingDictationFormat: dictationFormat,
          speedDictationChunkMode: speedChunkMode
        },
        true
      );
    }
    beginCountdown(targetText, selectedStoryId);
  }, [isCoopRoomActive, isCoopHost, selectedStoryId, targetText, dictationFormat, speedChunkMode, onPublishCoopConfig, beginCountdown]);

  // Sync when Co-op shared config updates (Guest round start or story selection)
  useEffect(() => {
    if (!isCoopRoomActive || isCoopHost || !coopSharedConfig || coopSharedConfig.mode !== 'speed_text') return;
    if (coopSharedConfig.configId && coopSharedConfig.configId !== appliedConfigIdRef.current) {
      appliedConfigIdRef.current = coopSharedConfig.configId;
      if (coopSharedConfig.speedStoryId) {
        setSelectedStoryId(coopSharedConfig.speedStoryId);
      }

      if (
        coopSharedConfig.sprintStartedAt &&
        coopSharedConfig.sprintStartedAt !== lastStartedRoundAtRef.current
      ) {
        lastStartedRoundAtRef.current = coopSharedConfig.sprintStartedAt;
        beginCountdown(coopSharedConfig.speedTargetText || targetText, coopSharedConfig.speedStoryId);
        return;
      }

      if (!isFinished && racePhaseRef.current === 'ready' && coopSharedConfig.speedTargetText) {
        resetTest(coopSharedConfig.speedTargetText, false);
      }
    }
  }, [isCoopRoomActive, isCoopHost, coopSharedConfig, isFinished, targetText, resetTest, beginCountdown]);

  // Also launch 3-2-1 countdown when Host clicks "Начать игру" in CoopBar
  useEffect(() => {
    if (coopRoundTrigger > 0 && coopRoundTrigger !== prevRoundTriggerRef.current && isCoopRoomActive) {
      prevRoundTriggerRef.current = coopRoundTrigger;
      if (isCoopHost) {
        handleStartRace();
      } else {
        beginCountdown(coopSharedConfig?.speedTargetText || targetText, coopSharedConfig?.speedStoryId);
      }
    }
  }, [coopRoundTrigger, isCoopRoomActive, isCoopHost, handleStartRace, beginCountdown, coopSharedConfig, targetText]);

  // Publish initial host config when entering SpeedTextMode as Host
  useEffect(() => {
    if (isCoopRoomActive && isCoopHost && racePhase === 'ready' && !isFinished) {
      onPublishCoopConfig?.(
        {
          mode: 'speed_text',
          speedStoryId: selectedStoryId,
          speedTargetText: targetText,
          sprintStartedAt: undefined,
          typingDictationFormat: dictationFormat,
          speedDictationChunkMode: speedChunkMode
        },
        false
      );
    }
  }, [isCoopRoomActive, isCoopHost]);

  // Auto-speak active chunk when racing starts or advances in Guided / Free dictation
  useEffect(() => {
    if (racePhase !== 'racing' || isFinished || !soundEnabled || dictationFormat === 'off') return;
    if (dictationFormat === 'guided') {
      if (activeGuidedChunk && lastSpokenGuidedChunkRef.current !== guidedChunkIdx) {
        lastSpokenGuidedChunkRef.current = guidedChunkIdx;
        speakRussianText(formatSpeedDictationSpeech(activeGuidedChunk.text));
      }
    } else if (dictationFormat === 'free') {
      if (activeFreeChunk && !freeChunkEvaluation) {
        speakRussianText(formatSpeedDictationSpeech(activeFreeChunk.text));
      }
    }
  }, [
    racePhase,
    isFinished,
    soundEnabled,
    dictationFormat,
    guidedChunkIdx,
    activeGuidedChunk,
    freeChunkIndex,
    activeFreeChunk,
    freeChunkEvaluation
  ]);

  // Handle timer without resetting interval on every typed letter
  useEffect(() => {
    if (startTime && !isFinished && racePhase === 'racing') {
      const updateLiveMetrics = () => {
        const seconds = Math.max(1, Math.floor((Date.now() - startTime) / 1000));
        setElapsedSeconds(seconds);

        const chars = typedTextRef.current.length;
        const words = typedTextRef.current.trim().split(/\s+/).filter(Boolean).length;
        const currentCpm = Math.round((chars / seconds) * 60);
        const currentWpm = Math.round((words / seconds) * 60);
        setCpm(currentCpm);
        setWpm(currentWpm);

        if (dictationFormat !== 'free') {
          const totalAttempts = chars + errorsCountRef.current;
          const acc = totalAttempts > 0 ? Math.round((chars / totalAttempts) * 100) : 100;
          setAccuracy(acc);
        }

        const liveAcc =
          dictationFormat === 'free'
            ? freeCompletedChunksRef.current > 0
              ? Math.round(freeAccSumRef.current / freeCompletedChunksRef.current)
              : 100
            : chars + errorsCountRef.current > 0
            ? Math.round((chars / (chars + errorsCountRef.current)) * 100)
            : 100;
        const pct = Math.min(100, Math.round((chars / Math.max(1, targetText.length)) * 100));
        onUpdateCoopSelfProgress?.({
          mode: 'speed_text',
          progressPercent: pct,
          wordsCompleted: words,
          wpm: currentWpm,
          cpm: currentCpm,
          accuracy: liveAcc,
          elapsedSeconds: seconds,
          isFinished: false,
          typingDictationFormat: dictationFormat,
          speedDictationChunkMode: speedChunkMode
        });
      };

      updateLiveMetrics();
      timerRef.current = setInterval(updateLiveMetrics, 400);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [startTime, isFinished, racePhase, targetText.length, dictationFormat, speedChunkMode, onUpdateCoopSelfProgress]);

  // Automatic yellow key highlight on the virtual keyboard after 3 seconds (3000ms) of inactivity when racing (disabled in dictation)
  useEffect(() => {
    setHintKey(null);
    if (isFinished || racePhase !== 'racing' || !targetText || showCustomModal || showSavedListModal || dictationFormat !== 'off') return;
    const nextChar = targetText[typedText.length];
    if (nextChar === undefined) return;
    const timer = setTimeout(() => {
      setHintKey(nextChar);
    }, 3000);
    return () => clearTimeout(timer);
  }, [typedText, targetText, isFinished, racePhase, showCustomModal, showSavedListModal, hintTimerResetTick, dictationFormat]);

  // Complete handling
  const completeTyping = useCallback((finalErrors: number, overrideAccuracy?: number) => {
    const finishNow = Date.now();
    setIsFinished(true);
    setFinishedAtTime(finishNow);
    setHintKey(null);
    if (timerRef.current) clearInterval(timerRef.current);

    const duration = startTime ? Math.max(1, Math.round((finishNow - startTime) / 1000)) : 1;
    const words = targetText.trim().split(/\s+/).length;
    const finalWpm = Math.round((words / duration) * 60);
    const finalCpm = Math.round((targetText.length / duration) * 60);
    const totalAttempts = targetText.length + finalErrors;
    const finalAcc =
      overrideAccuracy !== undefined
        ? overrideAccuracy
        : totalAttempts > 0
        ? Math.round((targetText.length / totalAttempts) * 100)
        : 100;

    setElapsedSeconds(duration);
    setWpm(finalWpm);
    setCpm(finalCpm);
    setAccuracy(finalAcc);

    onUpdateCoopSelfProgress?.({
      mode: 'speed_text',
      progressPercent: 100,
      wordsCompleted: words,
      wpm: finalWpm,
      cpm: finalCpm,
      accuracy: finalAcc,
      elapsedSeconds: duration,
      isFinished: true,
      finishedAt: finishNow,
      typingDictationFormat: dictationFormat,
      speedDictationChunkMode: speedChunkMode
    });

    if (soundEnabled) playSuccessFanfare();
    launchConfetti();

    const xpEarned = Math.round((words * 2 + finalWpm * 0.5) * (dictationFormat !== 'off' ? 1.25 : 1));
    onAddXp(xpEarned);
    onSpeedTextCompleted?.(finalWpm, finalAcc);
  }, [startTime, targetText, soundEnabled, dictationFormat, speedChunkMode, onAddXp, onSpeedTextCompleted, onUpdateCoopSelfProgress]);

  // Handle key press (only active after 3-2-1 countdown finishes)
  const handleCharInput = useCallback((char: string) => {
    if (isFinished || !targetText || racePhaseRef.current !== 'racing') return;

    const now = Date.now();
    const effectiveStart = startTime ?? now;
    if (!startTime) {
      setStartTime(now);
    }

    const currentTyped = typedTextRef.current;
    const expectedChar = targetText[currentTyped.length];
    if (expectedChar === undefined) return;

    // Compare case-insensitively (.toLowerCase()) so on-screen VirtualKeyboard uppercase keys
    // match both uppercase ('Х') and lowercase ('р', 'а'...) characters in the story, plus 'е'/'ё' equivalence
    const normalizedInput = (char === '\u00A0' ? ' ' : char).toLowerCase();
    const normalizedExpected = (expectedChar === '\u00A0' ? ' ' : expectedChar).toLowerCase();
    const isYoEquivalent =
      (normalizedExpected === 'ё' && normalizedInput === 'е') ||
      (normalizedExpected === 'е' && normalizedInput === 'ё');

    const match = normalizedInput === normalizedExpected || isYoEquivalent;

    if (match) {
      if (soundEnabled) playCorrectBeep();
      setHintKey(null);
      guidedMissStreakRef.current = 0;
      const nextTyped = currentTyped + expectedChar;
      typedTextRef.current = nextTyped;
      setTypedText(nextTyped);

      // Update live stats immediately so WPM/CPM feel responsive on every keystroke
      const secs = Math.max(1, (now - effectiveStart) / 1000);
      const wordsNow = nextTyped.trim().split(/\s+/).filter(Boolean).length;
      const liveCpm = Math.round((nextTyped.length / secs) * 60);
      const liveWpm = Math.round((wordsNow / secs) * 60);
      setCpm(liveCpm);
      setWpm(liveWpm);

      const pct = Math.min(100, Math.round((nextTyped.length / Math.max(1, targetText.length)) * 100));

      if (expectedChar === ' ') {
        const lastWord = targetText.slice(0, currentTyped.length).trim().split(/\s+/).pop() || '';
        if (lastWord) {
          onWordCompleted?.(1, lastWord.length);
        }
      } else if (nextTyped.length === targetText.length) {
        const lastWord = targetText.slice(0, nextTyped.length).trim().split(/\s+/).pop() || '';
        if (lastWord) {
          onWordCompleted?.(1, lastWord.length);
        }
        completeTyping(errorsCountRef.current);
        return;
      }

      onUpdateCoopSelfProgress?.({
        mode: 'speed_text',
        progressPercent: pct,
        wordsCompleted: wordsNow,
        wpm: liveWpm,
        cpm: liveCpm,
        currentTargetWord: targetText,
        currentTypedText: nextTyped,
        errorsCount: errorsCountRef.current,
        typingDictationFormat: dictationFormat,
        speedDictationChunkMode: speedChunkMode
      });
    } else {
      if (soundEnabled) playErrorTone();
      const nextErr = errorsCountRef.current + 1;
      errorsCountRef.current = nextErr;
      setErrorsCount(nextErr);
      if (dictationFormat === 'guided') {
        guidedMissStreakRef.current += 1;
        if (guidedMissStreakRef.current >= 2) {
          setGuidedRevealedIndex(prev => Math.max(prev, currentTyped.length + 1));
          setHintKey(expectedChar);
        }
      }
      const totalAttempts = currentTyped.length + nextErr;
      if (totalAttempts > 0) {
        setAccuracy(Math.round((currentTyped.length / totalAttempts) * 100));
      }
      onUpdateCoopSelfProgress?.({
        mode: 'speed_text',
        errorsCount: nextErr
      });
    }
  }, [isFinished, startTime, targetText, soundEnabled, dictationFormat, speedChunkMode, completeTyping, onWordCompleted, onUpdateCoopSelfProgress]);

  // Reveal next letter button in Guided Dictation
  const handleRevealGuidedLetter = useCallback(() => {
    if (isFinished || racePhaseRef.current !== 'racing' || dictationFormat !== 'guided') return;
    const nextIdx = typedTextRef.current.length;
    const nextChar = targetText[nextIdx];
    if (nextChar === undefined) return;
    setGuidedRevealedIndex(prev => Math.max(prev, nextIdx + 1));
    setHintKey(nextChar);
  }, [isFinished, dictationFormat, targetText]);

  // Listen to active chunk
  const handleListenActiveChunk = useCallback(() => {
    const chunkText = dictationFormat === 'free' ? activeFreeChunk?.text : activeGuidedChunk?.text;
    if (chunkText) {
      speakRussianText(formatSpeedDictationSpeech(chunkText));
    }
  }, [dictationFormat, activeFreeChunk, activeGuidedChunk]);

  // Free Dictation handlers
  const handleFreeCharInput = useCallback((char: string) => {
    if (isFinished || racePhaseRef.current !== 'racing' || dictationFormat !== 'free' || freeChunkEvaluation) return;
    if (!startTime) setStartTime(Date.now());
    if (soundEnabled) playCorrectBeep();
    setFreeChunkTyped(prev => (prev.length < 220 ? prev + char : prev));
  }, [isFinished, dictationFormat, freeChunkEvaluation, startTime, soundEnabled]);

  const handleFreeBackspace = useCallback(() => {
    if (isFinished || racePhaseRef.current !== 'racing' || dictationFormat !== 'free' || freeChunkEvaluation) return;
    setFreeChunkTyped(prev => prev.slice(0, -1));
  }, [isFinished, dictationFormat, freeChunkEvaluation]);

  const handleFreeSubmit = useCallback(() => {
    if (isFinished || racePhaseRef.current !== 'racing' || dictationFormat !== 'free' || freeChunkEvaluation) return;
    if (!activeFreeChunk || !freeChunkTyped.trim()) return;
    const variantIdx = freeVariantCounterRef.current;
    freeVariantCounterRef.current += 1;
    const result = evaluateFreeDictation(activeFreeChunk.text, freeChunkTyped, variantIdx);
    setFreeChunkEvaluation(result);

    if (result.isPerfect) {
      freePerfectCountRef.current += 1;
      if (soundEnabled) {
        playSuccessFanfare();
        if (freePerfectCountRef.current % 4 === 0 && result.spokenFeedback) {
          speakRussianText(result.spokenFeedback);
        }
      }
    } else {
      if (soundEnabled) {
        if (result.isPassed) playSuccessFanfare();
        else playErrorTone();
        if (result.spokenFeedback) speakRussianText(result.spokenFeedback);
      }
    }

    onUpdateCoopSelfProgress?.({
      mode: 'speed_text',
      currentTargetWord: activeFreeChunk.text,
      currentTypedText: freeChunkTyped,
      petFreeDictationText: freeChunkTyped,
      petFreeDictationSubmitted: true,
      petFreeDictationAccuracy: result.accuracyPercent,
      typingDictationFormat: 'free',
      speedDictationChunkMode: speedChunkMode
    });
  }, [isFinished, dictationFormat, freeChunkEvaluation, activeFreeChunk, freeChunkTyped, soundEnabled, speedChunkMode, onUpdateCoopSelfProgress]);

  const handleFreeRetry = useCallback(() => {
    setFreeChunkTyped('');
    setFreeChunkEvaluation(null);
    if (soundEnabled && activeFreeChunk) {
      speakRussianText(formatSpeedDictationSpeech(activeFreeChunk.text));
    }
    onUpdateCoopSelfProgress?.({
      mode: 'speed_text',
      currentTargetWord: activeFreeChunk?.text || targetText,
      currentTypedText: '',
      petFreeDictationText: '',
      petFreeDictationSubmitted: false,
      petFreeDictationAccuracy: undefined
    });
  }, [soundEnabled, activeFreeChunk, targetText, onUpdateCoopSelfProgress]);

  const handleFreeNext = useCallback(() => {
    if (!activeFreeChunk) return;
    const chunkAcc = freeChunkEvaluation?.accuracyPercent ?? 100;
    freeAccSumRef.current += chunkAcc;
    freeCompletedChunksRef.current += 1;
    const avgAcc = Math.round(freeAccSumRef.current / freeCompletedChunksRef.current);
    setAccuracy(avgAcc);

    const chunkWords = activeFreeChunk.text.trim().split(/\s+/).filter(Boolean);
    if (chunkWords.length > 0) {
      onWordCompleted?.(chunkWords.length, activeFreeChunk.text.length);
    }

    const advancedText = targetText.slice(0, activeFreeChunk.endIndex);
    typedTextRef.current = advancedText;
    setTypedText(advancedText);

    const nextIdx = freeChunkIndex + 1;
    if (nextIdx >= chunks.length) {
      setFreeChunkTyped('');
      setFreeChunkEvaluation(null);
      completeTyping(0, avgAcc);
      return;
    }

    setFreeChunkIndex(nextIdx);
    setFreeChunkTyped('');
    setFreeChunkEvaluation(null);

    const pct = Math.min(100, Math.round((advancedText.length / Math.max(1, targetText.length)) * 100));
    const wordsNow = advancedText.trim().split(/\s+/).filter(Boolean).length;
    onUpdateCoopSelfProgress?.({
      mode: 'speed_text',
      progressPercent: pct,
      wordsCompleted: wordsNow,
      accuracy: avgAcc,
      currentTargetWord: chunks[nextIdx]?.text || targetText,
      currentTypedText: '',
      petFreeDictationText: '',
      petFreeDictationSubmitted: false,
      petFreeDictationAccuracy: undefined,
      typingDictationFormat: 'free',
      speedDictationChunkMode: speedChunkMode
    });
  }, [
    activeFreeChunk,
    freeChunkEvaluation,
    targetText,
    freeChunkIndex,
    chunks,
    speedChunkMode,
    onWordCompleted,
    completeTyping,
    onUpdateCoopSelfProgress
  ]);

  // Sync current target text and typed text for Teacher Study Mode
  useEffect(() => {
    if (!onUpdateCoopSelfProgress || !targetText) return;
    if (dictationFormat === 'free') {
      onUpdateCoopSelfProgress({
        mode: 'speed_text',
        currentTargetWord: activeFreeChunk?.text || targetText,
        currentTypedText: freeChunkTyped,
        petFreeDictationText: freeChunkTyped,
        petFreeDictationSubmitted: Boolean(freeChunkEvaluation),
        petFreeDictationAccuracy: freeChunkEvaluation?.accuracyPercent,
        typingDictationFormat: dictationFormat,
        speedDictationChunkMode: speedChunkMode,
        errorsCount
      });
    } else {
      onUpdateCoopSelfProgress({
        mode: 'speed_text',
        currentTargetWord: dictationFormat === 'guided' ? (activeGuidedChunk?.text || targetText) : targetText,
        currentTypedText: typedText,
        typingDictationFormat: dictationFormat,
        speedDictationChunkMode: speedChunkMode,
        errorsCount
      });
    }
  }, [
    targetText,
    typedText,
    errorsCount,
    dictationFormat,
    speedChunkMode,
    activeFreeChunk,
    activeGuidedChunk,
    freeChunkTyped,
    freeChunkEvaluation,
    onUpdateCoopSelfProgress
  ]);

  // Physical keyboard listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (showCustomModal || showSavedListModal) return;
      const targetEl = e.target as HTMLElement | null;
      const activeEl = document.activeElement as HTMLElement | null;
      if (
        (targetEl &&
          targetEl !== tabletInputRef.current &&
          (targetEl.tagName === 'INPUT' ||
            targetEl.tagName === 'TEXTAREA' ||
            targetEl.tagName === 'SELECT' ||
            targetEl.isContentEditable)) ||
        (activeEl &&
          activeEl !== tabletInputRef.current &&
          (activeEl.tagName === 'INPUT' ||
            activeEl.tagName === 'TEXTAREA' ||
            activeEl.tagName === 'SELECT' ||
            activeEl.isContentEditable))
      ) {
        return;
      }

      // Alt + 1 replays active dictation chunk
      if (e.altKey && !e.ctrlKey && !e.metaKey && (e.code === 'Digit1' || e.key === '1')) {
        if (dictationFormat !== 'off') {
          e.preventDefault();
          handleListenActiveChunk();
        }
        return;
      }

      if (e.key === 'Escape') {
        if (dictationFormat === 'free' && freeChunkEvaluation) {
          e.preventDefault();
          handleFreeRetry();
          return;
        }
        resetTest(targetText, isCoopHost, selectedStoryId);
        return;
      }

      // Free Dictation Enter & Backspace support
      if (dictationFormat === 'free' && racePhaseRef.current === 'racing' && !isFinished) {
        if (e.key === 'Enter') {
          e.preventDefault();
          if (freeChunkEvaluation) {
            handleFreeNext();
          } else {
            handleFreeSubmit();
          }
          return;
        }
        if (e.key === 'Backspace') {
          e.preventDefault();
          handleFreeBackspace();
          return;
        }
      }

      // Prevent Enter from clicking any previously focused button
      if (e.key === 'Enter') {
        e.preventDefault();
        return;
      }

      if (racePhaseRef.current !== 'racing') {
        if (e.key === ' ') e.preventDefault();
        return;
      }

      if (e.key === ' ') {
        e.preventDefault();
        lastKeydownTimeRef.current = Date.now();
        if (dictationFormat === 'free') {
          handleFreeCharInput(' ');
        } else {
          handleCharInput(' ');
        }
        return;
      }

      if (e.key && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        lastKeydownTimeRef.current = Date.now();
        if (dictationFormat === 'free') {
          handleFreeCharInput(e.key);
        } else {
          handleCharInput(e.key);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    handleCharInput,
    handleFreeCharInput,
    handleFreeBackspace,
    handleFreeSubmit,
    handleFreeNext,
    handleFreeRetry,
    handleListenActiveChunk,
    dictationFormat,
    freeChunkEvaluation,
    isFinished,
    resetTest,
    showCustomModal,
    showSavedListModal,
    targetText,
    isCoopHost,
    selectedStoryId
  ]);

  // Tablet / Android Chrome IME fallback input handler
  const handleTabletInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    e.target.value = '';
    if (!val || showCustomModal || showSavedListModal || racePhaseRef.current !== 'racing') return;
    if (Date.now() - lastKeydownTimeRef.current < 25) return;
    const lastChar = val[val.length - 1];
    if (lastChar) {
      if (dictationFormat === 'free') {
        handleFreeCharInput(lastChar);
      } else {
        handleCharInput(lastChar);
      }
    }
  };

  // Load custom story file into draft so the user can name & save it or apply right away
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const defaultName = file.name.replace(/\.txt$/i, '').trim();
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (content && content.trim().length > 0) {
        const sanitized = sanitizeTypingText(content);
        if (sanitized) {
          setCustomTextDraft(sanitized);
          if (!customTitleDraft.trim() && defaultName) {
            setCustomTitleDraft(defaultName.slice(0, 60));
          }
        }
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleSaveCustomText = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    const created = createSavedSpeedText(customTitleDraft, customTextDraft);
    if (!created) return;
    persistSavedTexts([created, ...savedTexts]);
    setSelectedStoryId(created.id);
    resetTest(created.text, true, created.id);
    setShowCustomModal(false);
    setCustomTitleDraft('');
    setCustomTextDraft('');
  };

  const handleSelectSavedText = (item: SavedSpeedText) => {
    setSelectedStoryId(item.id);
    resetTest(item.text, true, item.id);
    setShowSavedListModal(false);
  };

  const handleDeleteSavedText = (id: string) => {
    const next = savedTexts.filter((item) => item.id !== id);
    persistSavedTexts(next);
    if (selectedStoryId === id) {
      setSelectedStoryId(PRESET_STORIES[0].id);
      resetTest(PRESET_STORIES[0].text, true, PRESET_STORIES[0].id);
    }
  };

  // Simple child-friendly stories generator
  const handleGenerateStory = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    const themes = [
      {
        title: "Солнечный зайчик",
        text: "Маленький солнечный зайчик прыгал по комнате. Он весело заглянул в круглое зеркало и прыгнул на пушистый ковёр. Котёнок Пушок вытянул мягкую лапку и хотел поймать тёплый лучик. Зайчик блеснул на потолке и звонко рассмеялся."
      },
      {
        title: "Космический друг",
        text: "В далёкой галактике летал весёлый робот по имени Блип. У него были добрые зелёные глазки и маленькие антенны. Робот собирал звёздную пыльцу и поливал космические цветы. Каждый вечер он махал Земле своей железной ручкой."
      },
      {
        title: "Ёжик и сладкая малина",
        text: "Колючий ёжик гулял по лесной тропинке. Возле высокой сосны он увидел спелую красную малинку. Ёжик сорвал ягодку и положил в плетёную корзинку. Дома мама сварит вкусный чай для всей дружной семьи."
      }
    ];
    const pick = themes[Math.floor(Math.random() * themes.length)];
    setSelectedStoryId('generated');
    resetTest(pick.text, true, 'generated');
  };

  const handleSaveToLeaderboard = () => {
    if (hasSaved) return;
    const effectiveName = (playerName && playerName.trim()) || user?.displayName || 'Юный мастер печати';
    const record: ScoreRecord = {
      id: 'speed_' + Date.now(),
      userId: user ? user.uid : 'guest_' + Math.random().toString(36).substring(2, 8),
      userName: effectiveName,
      userPhoto: user?.photoURL || undefined,
      mode: 'speed_text',
      wpm,
      cpm,
      accuracy,
      wordsCount: targetText.trim().split(/\s+/).length,
      timeSeconds: Math.max(1, elapsedSeconds),
      details: `Текст: ${targetText.slice(0, 30)}...`,
      createdAt: new Date().toISOString()
    };
    onSaveRecord(record);
    setHasSaved(true);
  };

  const rawCurrentChar = !isFinished && racePhase === 'racing' && typedText.length < targetText.length
    ? targetText[typedText.length]
    : undefined;
  const currentChar =
    dictationFormat === 'off'
      ? rawCurrentChar
      : dictationFormat === 'guided' &&
        rawCurrentChar !== undefined &&
        (rawCurrentChar === ' ' || typedText.length < guidedRevealedIndex)
      ? rawCurrentChar
      : undefined;

  const myProgressPct = Math.min(100, Math.round((typedText.length / Math.max(1, targetText.length)) * 100));
  const partnerProgressPct = coopPartner?.progressPercent ?? 0;

  const canChangeSettings = !isCoopRoomActive || isCoopHost;

  const selfStateForWinner: CoopPlayerState = {
    playerId: 'self',
    name: playerName || user?.displayName || 'Ты',
    isHost: isCoopHost,
    color: 'orange',
    mode: 'speed_text',
    progressPercent: myProgressPct,
    wordsCompleted: typedText.trim().split(/\s+/).filter(Boolean).length,
    lettersMastered: 0,
    wpm,
    cpm,
    accuracy,
    elapsedSeconds,
    isFinished,
    finishedAt: finishedAtTime,
    sessionWordsTotal: 0,
    rewardSecondsTotal: 0,
    updatedAt: Date.now()
  };

  const coopWinner = isCoopRoomActive ? determineCoopWinner(selfStateForWinner, coopPartner) : null;

  return (
    <div translate="no" className="notranslate w-full max-w-5xl flex flex-col items-center gap-3">
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileUpload}
        accept=".txt"
        className="hidden"
      />

      {/* Hidden IME fallback input — strictly inputMode="none" and readOnly so mobile OS keyboard never pops up */}
      <input
        ref={tabletInputRef}
        type="text"
        inputMode="none"
        readOnly
        value=""
        onChange={handleTabletInputChange}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        aria-hidden="true"
        tabIndex={-1}
        className="sr-only pointer-events-none opacity-0 w-0 h-0 absolute"
      />

      {/* Mode Bar & Story Selector — completely hidden in Focus Mode, and manually collapsible outside Focus Mode */}
      {!isFocusMode && !isStorySelectorCollapsed && (
        <div
          data-testid="speed-story-selector"
          className="w-full bg-white/95 rounded-2xl shadow-sm border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-bold text-slate-500 uppercase flex items-center gap-1">
              <BookOpen className="w-4 h-4 text-blue-500" />
              Выбор рассказа:
            </span>

            {PRESET_STORIES.map(story => (
              <button
                key={story.id}
                type="button"
                disabled={!canChangeSettings}
                onClick={(e) => {
                  e.currentTarget.blur();
                  setSelectedStoryId(story.id);
                  resetTest(story.text, true, story.id);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') e.preventDefault();
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1 border disabled:opacity-60 ${
                  selectedStoryId === story.id
                    ? 'bg-blue-500 text-white border-blue-600 shadow-sm'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {story.title}
              </button>
            ))}

            {activeSavedStory && (
              <button
                type="button"
                disabled={!canChangeSettings}
                data-testid="active-saved-story-badge"
                onClick={(e) => {
                  e.currentTarget.blur();
                  setShowSavedListModal(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') e.preventDefault();
                }}
                className="px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 border bg-amber-500 text-white border-amber-600 shadow-sm disabled:opacity-60 max-w-[220px]"
                title={`Выбран твой сохранённый текст: ${activeSavedStory.title}`}
              >
                <List className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{activeSavedStory.title}</span>
              </button>
            )}

            {!canChangeSettings && (
              <span className="text-[11px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 px-2.5 py-1 rounded-xl flex items-center gap-1">
                <Crown className="w-3.5 h-3.5 text-amber-500" />
                Рассказ выбирает создатель комнаты
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {canChangeSettings && (
              <>
                <button
                  type="button"
                  onClick={handleGenerateStory}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') e.preventDefault();
                  }}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold bg-purple-50 text-purple-700 border border-purple-200 hover:bg-purple-100 transition shadow-sm"
                  title="Сгенерировать новый простой детский рассказ"
                >
                  <Sparkles className="w-3.5 h-3.5 text-purple-500" />
                  <span>Генерировать</span>
                </button>

                <button
                  type="button"
                  data-testid="speed-custom-text-btn"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setShowCustomModal(true);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') e.preventDefault();
                  }}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 transition shadow-sm"
                  title="Ввести, загрузить или сохранить свой текст"
                >
                  <Upload className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Свой текст</span>
                </button>

                <button
                  type="button"
                  data-testid="speed-saved-list-btn"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setShowSavedListModal(true);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') e.preventDefault();
                  }}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100 transition shadow-sm cursor-pointer"
                  title="Открыть список твоих сохранённых текстов"
                >
                  <List className="w-3.5 h-3.5 text-amber-600" />
                  <span>Список{savedTexts.length > 0 ? ` (${savedTexts.length})` : ''}</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                resetTest(targetText, isCoopHost, selectedStoryId);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') e.preventDefault();
              }}
              className="p-1.5 rounded-xl bg-slate-100 text-slate-600 hover:bg-slate-200 border border-slate-200 transition"
              title="Начать сначала (Esc)"
            >
              <RotateCcw className="w-4 h-4" />
            </button>

            <button
              type="button"
              data-testid="toggle-story-selector-btn"
              onClick={() => setIsStorySelectorCollapsed(true)}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-600 border border-slate-200 transition cursor-pointer"
              title="Свернуть панель выбора рассказа"
            >
              <ChevronUp className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Скрыть рассказы</span>
            </button>
          </div>
        </div>
      )}

      {/* Co-op Dual Race Track when in a Co-op Room */}
      {isCoopRoomActive && (
        <div className="w-full bg-white rounded-2xl p-3.5 shadow-sm border-2 border-indigo-100 flex flex-col gap-2.5">
          <div className="flex items-center justify-between text-xs font-bold flex-wrap gap-2">
            <span className="flex items-center gap-1.5 text-indigo-700 font-black uppercase">
              <Users className="w-4 h-4 text-indigo-600" />
              Совместная гонка по тексту
            </span>
            {coopPartner ? (
              <span className="bg-amber-100 text-amber-900 border border-amber-300 px-2.5 py-0.5 rounded-full font-extrabold">
                {myProgressPct > partnerProgressPct
                  ? `🥇 Ты впереди (${myProgressPct}% против ${partnerProgressPct}%)`
                  : partnerProgressPct > myProgressPct
                  ? `🥇 Лидирует ${coopPartner.name} (${partnerProgressPct}% против ${myProgressPct}%)`
                  : `⚡ Идёте наравне (${myProgressPct}%)`}
              </span>
            ) : (
              <span className="text-slate-400">Ожидание второго игрока в комнате...</span>
            )}
          </div>

          {/* Player 1 (Self - Orange Cat) */}
          <div className="flex items-center gap-2.5">
            <span className="w-28 truncate text-xs font-black text-orange-700 flex items-center gap-1">
              <span>🐱</span>
              <span>Ты ({wpm} WPM)</span>
            </span>
            <div className="relative flex-1 h-6 bg-orange-50 rounded-full overflow-hidden border border-orange-200 p-0.5">
              <div
                className="h-full bg-gradient-to-r from-amber-400 to-orange-500 rounded-full transition-all duration-300"
                style={{ width: `${myProgressPct}%` }}
              />
              <div
                className="absolute top-1/2 -translate-y-1/2 text-base transition-all duration-300 select-none"
                style={{ left: `clamp(4px, calc(${myProgressPct}% - 12px), calc(100% - 28px))` }}
              >
                🐱
              </div>
              <div className="absolute right-2 top-1/2 -translate-y-1/2 text-xs">🏁</div>
            </div>
            <span className="w-10 text-right font-mono text-xs font-black text-orange-700">{myProgressPct}%</span>
          </div>

          {/* Player 2 (Partner - Blue Cat) */}
          <div className="flex items-center gap-2.5">
            <span className="w-28 truncate text-xs font-black text-indigo-700 flex items-center gap-1">
              <span>🐾</span>
              <span>{coopPartner ? `${coopPartner.name} (${coopPartner.wpm} WPM)` : 'Друг...'}</span>
            </span>
            <div className="relative flex-1 h-6 bg-indigo-50 rounded-full overflow-hidden border border-indigo-200 p-0.5">
              <div
                className="h-full bg-gradient-to-r from-sky-400 to-indigo-600 rounded-full transition-all duration-300"
                style={{ width: `${partnerProgressPct}%` }}
              />
              <div
                className="absolute top-1/2 -translate-y-1/2 text-base transition-all duration-300 select-none"
                style={{ left: `clamp(4px, calc(${partnerProgressPct}% - 12px), calc(100% - 28px))` }}
              >
                🐾
              </div>
              <div className="absolute right-2 top-1/2 -translate-y-1/2 text-xs">🏁</div>
            </div>
            <span className="w-10 text-right font-mono text-xs font-black text-indigo-700">{partnerProgressPct}%</span>
          </div>
        </div>
      )}

      {/* Compact Control Strip: Dictation Icons (🎧 / 📝 + Chunk Mode), Story Restore & Stats Toggle */}
      <div className="w-full flex items-center justify-between gap-2 px-1 flex-wrap">
        <div className="flex items-center gap-2 flex-wrap">
          {onDictationFormatChange && (
            <DictationModeToolbar
              testIdPrefix="speed"
              dictationFormat={dictationFormat}
              onChangeFormat={onDictationFormatChange}
              disabled={!canChangeSettings}
              showChunkSelector={true}
              chunkMode={speedChunkMode}
              onChangeChunkMode={onSpeedChunkModeChange}
            />
          )}

          {!isFocusMode && isStorySelectorCollapsed && (
            <button
              type="button"
              data-testid="toggle-story-selector-btn"
              onClick={() => setIsStorySelectorCollapsed(false)}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-bold bg-white/95 hover:bg-blue-50 text-slate-700 border border-slate-200 shadow-2xs transition cursor-pointer"
              title="Развернуть блок выбора рассказа"
            >
              <BookOpen className="w-3.5 h-3.5 text-blue-500" />
              <span>Выбор рассказа</span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            </button>
          )}
        </div>

        <button
          type="button"
          data-testid="toggle-speed-stats-btn"
          onClick={() => setIsStatsVisible(prev => !prev)}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-bold bg-white/90 hover:bg-slate-100 text-slate-600 border border-slate-200 shadow-2xs transition cursor-pointer ml-auto"
          title={isStatsVisible ? 'Скрыть панель статистики' : 'Показать панель статистики'}
        >
          {isStatsVisible ? (
            <>
              <EyeOff className="w-3.5 h-3.5 text-slate-500" />
              <span>Скрыть статистику</span>
            </>
          ) : (
            <>
              <Eye className="w-3.5 h-3.5 text-blue-600" />
              <span>Статистика ({wpm} WPM • {accuracy}%)</span>
            </>
          )}
        </button>
      </div>

      {/* Live Stats Display Dashboard (remains visible in Focus Mode by default, can be toggled via button) */}
      {isStatsVisible && (
        <div
          data-testid="speed-stats-panel"
          className="w-full grid grid-cols-2 sm:grid-cols-4 gap-2"
        >
          <div className="bg-white rounded-2xl p-2.5 sm:p-3 shadow-sm border border-slate-200 flex items-center justify-between">
            <div>
              <div className="text-[11px] font-bold text-slate-400 uppercase">Скорость WPM</div>
              <div className="text-xl sm:text-2xl font-black text-blue-600 font-mono">
                {wpm} <span className="text-xs font-semibold text-slate-400">слов/мин</span>
              </div>
            </div>
            <div className="p-2 bg-blue-50 text-blue-500 rounded-xl">
              <Zap className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white rounded-2xl p-2.5 sm:p-3 shadow-sm border border-slate-200 flex items-center justify-between">
            <div>
              <div className="text-[11px] font-bold text-slate-400 uppercase">Символов CPM</div>
              <div className="text-xl sm:text-2xl font-black text-indigo-600 font-mono">
                {cpm} <span className="text-xs font-semibold text-slate-400">зн/мин</span>
              </div>
            </div>
            <div className="p-2 bg-indigo-50 text-indigo-500 rounded-xl">
              <FileText className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white rounded-2xl p-2.5 sm:p-3 shadow-sm border border-slate-200 flex items-center justify-between">
            <div>
              <div className="text-[11px] font-bold text-slate-400 uppercase">Точность</div>
              <div className="text-xl sm:text-2xl font-black text-emerald-600 font-mono">
                {accuracy}%
              </div>
            </div>
            <div className="p-2 bg-emerald-50 text-emerald-500 rounded-xl">
              <CheckCircle className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white rounded-2xl p-2.5 sm:p-3 shadow-sm border border-slate-200 flex items-center justify-between">
            <div>
              <div className="text-[11px] font-bold text-slate-400 uppercase">Время</div>
              <div className="text-xl sm:text-2xl font-black text-amber-600 font-mono">
                {Math.floor(elapsedSeconds / 60)}:
                {(elapsedSeconds % 60).toString().padStart(2, '0')}
              </div>
            </div>
            <div className="p-2 bg-amber-50 text-amber-500 rounded-xl">
              <Play className="w-5 h-5" />
            </div>
          </div>
        </div>
      )}

      {/* Text Presentation Box */}
      <div 
        ref={textContainerRef}
        translate="no"
        className={`notranslate w-full bg-white rounded-3xl p-5 sm:p-7 shadow-md border-2 border-slate-200/90 min-h-[170px] relative font-sans text-lg sm:text-xl leading-relaxed select-none ${
          dictationFormat === 'free' ? '' : 'overflow-y-auto max-h-[300px]'
        }`}
      >
        {!isFinished && racePhase === 'ready' && (
          <div className="mb-3 p-3 rounded-2xl bg-gradient-to-r from-blue-50 via-indigo-50 to-emerald-50 border border-blue-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-slate-700">
              <Zap className="w-4 h-4 text-blue-600 shrink-0" />
              <span>
                {isCoopRoomActive && !isCoopHost
                  ? 'Приготовь пальцы! Ожидаем старт (3, 2, 1) от создателя комнаты или нажми Старт:'
                  : 'Приготовь пальцы на клавиатуре! Нажми «Старт» для отсчёта 3, 2, 1:'}
              </span>
            </div>
            <button
              type="button"
              onClick={handleStartRace}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') e.preventDefault();
              }}
              className="px-5 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white font-black text-sm shadow-md active:scale-95 transition flex items-center gap-2 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Старт (3, 2, 1)</span>
            </button>
          </div>
        )}

        {!isFinished && racePhase === 'countdown' && (
          <div className="mb-3 p-3.5 rounded-2xl bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 text-white shadow-lg flex items-center justify-center gap-4 animate-pulse">
            <span className="text-3xl sm:text-4xl font-black font-mono bg-white text-orange-600 w-12 h-12 rounded-2xl flex items-center justify-center shadow-md">
              {countdownValue}
            </span>
            <div className="text-left">
              <div className="text-sm sm:text-base font-black uppercase tracking-wide">
                Приготовься! Старт через {countdownValue}...
              </div>
              <div className="text-xs text-amber-100 font-semibold">
                Поставь пальцы на стартовую позицию!
              </div>
            </div>
          </div>
        )}

        {/* Guided Dictation Action Header */}
        {dictationFormat === 'guided' && !isFinished && (
          <div className="mb-3 flex items-center justify-between gap-2 flex-wrap px-3 py-2 rounded-2xl bg-sky-50 border border-sky-200">
            <span className="text-xs sm:text-sm font-black text-sky-900">
              🎧 Фрагмент {Math.min(chunks.length, guidedChunkIdx + 1)} из {Math.max(1, chunks.length)}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                data-testid="speed-guided-listen-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  handleListenActiveChunk();
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') e.preventDefault();
                }}
                className="px-3 py-1.5 rounded-xl bg-white hover:bg-sky-100 text-sky-700 border border-sky-200 text-xs font-black flex items-center gap-1.5 transition cursor-pointer"
                title="Послушать текущий фрагмент (Alt + 1)"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>Послушать</span>
              </button>
              <button
                type="button"
                data-testid="speed-guided-reveal-btn"
                disabled={racePhase !== 'racing'}
                onClick={(e) => {
                  e.currentTarget.blur();
                  handleRevealGuidedLetter();
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') e.preventDefault();
                }}
                className="px-3 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 disabled:opacity-50 text-amber-900 border border-amber-300 text-xs font-black flex items-center gap-1.5 transition cursor-pointer"
                title="Открыть следующую скрытую букву"
              >
                <Lightbulb className="w-3.5 h-3.5" />
                <span>Открыть букву</span>
              </button>
            </div>
          </div>
        )}

        {/* Free Dictation Mode View */}
        {dictationFormat === 'free' ? (
          <div className="flex flex-col items-center gap-3">
            <div className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-pink-50 border border-pink-200">
              <span className="text-xs sm:text-sm font-black text-pink-900">
                📝 Фрагмент {Math.min(chunks.length, freeChunkIndex + 1)} из {Math.max(1, chunks.length)}
              </span>
              <span className="text-xs font-bold text-pink-700">
                Пройдено: {myProgressPct}%
              </span>
            </div>

            {typedText && (
              <div className="w-full px-3 py-2 rounded-xl bg-emerald-50/70 border border-emerald-200 text-xs sm:text-sm text-emerald-800 font-medium leading-relaxed">
                {typedText}
              </div>
            )}

            {!isFinished && (
              <FreeDictationArena
                testIdPrefix="speed"
                typedText={freeChunkTyped}
                evaluation={freeChunkEvaluation}
                onListen={handleListenActiveChunk}
                onBackspace={handleFreeBackspace}
                onSubmit={handleFreeSubmit}
                onRetry={handleFreeRetry}
                onNext={handleFreeNext}
                disabled={racePhase !== 'racing'}
                nextButtonLabel={freeChunkIndex + 1 >= chunks.length ? 'Завершить (Enter)' : 'Дальше (Enter)'}
                placeholder={
                  racePhase === 'racing'
                    ? 'Печатай услышанный фрагмент и жми Enter...'
                    : 'Нажми «Старт (3, 2, 1)», чтобы услышать фрагмент...'
                }
              />
            )}
          </div>
        ) : (
          <div translate="no" className="notranslate tracking-wide whitespace-pre-wrap break-words font-medium">
            {targetText.split('').map((char, idx) => {
              const isGuided = dictationFormat === 'guided';
              const isInsideActiveChunk =
                isGuided &&
                activeGuidedChunk &&
                idx >= activeGuidedChunk.startIndex &&
                idx < activeGuidedChunk.endIndex;
              const isMasked =
                isGuided &&
                !isFinished &&
                idx >= typedText.length &&
                char !== ' ' &&
                idx >= guidedRevealedIndex;

              let className = "notranslate transition-colors duration-100 ";
              if (idx < typedText.length) {
                className += "text-emerald-600 bg-emerald-50/60 rounded ";
              } else if (idx === typedText.length) {
                className += "text-slate-900 bg-amber-200/80 rounded underline decoration-orange-500 decoration-2 underline-offset-4 ";
              } else if (isInsideActiveChunk) {
                className += "text-sky-700 bg-sky-50/80 rounded ";
              } else {
                className += "text-slate-400 ";
              }

              return (
                <span key={idx} translate="no" className={className}>
                  {isMasked ? '*' : char}
                </span>
              );
            })}
          </div>
        )}
      </div>

      {/* Completion Modal / Banner (includes Co-op Winner & Partner Stats Comparison) */}
      {(isFinished || (isCoopRoomActive && coopPartner?.isFinished)) && (
        <div className="w-full bg-gradient-to-r from-emerald-500 via-teal-600 to-indigo-700 rounded-3xl p-6 text-white shadow-xl flex flex-col gap-4 animate-fade-in-up">
          <div className="flex flex-col md:flex-row items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="text-3xl">🏆</span>
                <h3 className="text-2xl font-black">
                  {isCoopRoomActive && coopPartner
                    ? coopWinner === 'self'
                      ? 'Ты победил в гонке текста!'
                      : coopWinner === 'partner'
                      ? `Победил ${coopPartner.name}!`
                      : 'Дружеская ничья!'
                    : 'Поздравляем! Текст завершён!'}
                </h3>
              </div>
              <p className="text-emerald-100 text-sm">
                Твой результат: <b className="text-white text-base">{wpm} WPM</b> ({cpm} зн/мин), точность{' '}
                <b className="text-white text-base">{accuracy}%</b>, время {elapsedSeconds} сек.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {!user && onChangePlayerName && !hasSaved && (
                <input
                  type="text"
                  value={playerName}
                  onChange={(e) => onChangePlayerName(e.target.value)}
                  placeholder="Твоё имя для рекорда..."
                  maxLength={24}
                  className="px-3 py-2 rounded-xl bg-white/95 text-slate-800 text-xs font-bold placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-300"
                />
              )}

              {isFinished && (
                <button
                  type="button"
                  onClick={handleSaveToLeaderboard}
                  disabled={hasSaved}
                  className={`px-4 py-2.5 rounded-2xl font-bold flex items-center gap-2 shadow-lg transition ${
                    hasSaved
                      ? 'bg-emerald-700/80 text-white cursor-default'
                      : 'bg-white text-emerald-800 hover:bg-emerald-50 active:scale-95'
                  }`}
                >
                  <Trophy className="w-5 h-5 text-amber-500" />
                  <span>{hasSaved ? 'Рекорд в Топ-50!' : 'Сохранить в рекорд'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  resetTest(targetText, isCoopHost, selectedStoryId);
                }}
                className="px-4 py-2.5 bg-emerald-800/60 hover:bg-emerald-800 text-white rounded-2xl font-bold transition flex items-center gap-1.5"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Ещё раз</span>
              </button>
            </div>
          </div>

          {/* Side-by-side Co-op Statistics Comparison */}
          {isCoopRoomActive && coopPartner && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-white/20">
              <div className="bg-white/15 rounded-2xl p-3.5 border border-white/20">
                <div className="text-xs font-black uppercase text-amber-300 mb-1 flex items-center justify-between">
                  <span>🐱 Твоя статистика</span>
                  {coopWinner === 'self' && <span className="bg-amber-400 text-slate-950 px-2 py-0.5 rounded-full text-[10px]">🥇 1 место</span>}
                </div>
                <div className="grid grid-cols-4 gap-2 text-center mt-2">
                  <div className="bg-black/20 rounded-xl p-2">
                    <div className="text-[10px] text-white/70">WPM</div>
                    <div className="text-base font-mono font-black">{wpm}</div>
                  </div>
                  <div className="bg-black/20 rounded-xl p-2">
                    <div className="text-[10px] text-white/70">CPM</div>
                    <div className="text-base font-mono font-black">{cpm}</div>
                  </div>
                  <div className="bg-black/20 rounded-xl p-2">
                    <div className="text-[10px] text-white/70">Точность</div>
                    <div className="text-base font-mono font-black">{accuracy}%</div>
                  </div>
                  <div className="bg-black/20 rounded-xl p-2">
                    <div className="text-[10px] text-white/70">Прогресс</div>
                    <div className="text-base font-mono font-black">{myProgressPct}%</div>
                  </div>
                </div>
              </div>

              <div className="bg-white/15 rounded-2xl p-3.5 border border-white/20">
                <div className="text-xs font-black uppercase text-sky-200 mb-1 flex items-center justify-between">
                  <span>🐾 Партнёр: {coopPartner.name}</span>
                  {coopWinner === 'partner' && <span className="bg-amber-400 text-slate-950 px-2 py-0.5 rounded-full text-[10px]">🥇 1 место</span>}
                </div>
                <div className="grid grid-cols-4 gap-2 text-center mt-2">
                  <div className="bg-black/20 rounded-xl p-2">
                    <div className="text-[10px] text-white/70">WPM</div>
                    <div className="text-base font-mono font-black">{coopPartner.wpm}</div>
                  </div>
                  <div className="bg-black/20 rounded-xl p-2">
                    <div className="text-[10px] text-white/70">CPM</div>
                    <div className="text-base font-mono font-black">{coopPartner.cpm}</div>
                  </div>
                  <div className="bg-black/20 rounded-xl p-2">
                    <div className="text-[10px] text-white/70">Точность</div>
                    <div className="text-base font-mono font-black">{coopPartner.accuracy}%</div>
                  </div>
                  <div className="bg-black/20 rounded-xl p-2">
                    <div className="text-[10px] text-white/70">Прогресс</div>
                    <div className="text-base font-mono font-black">{coopPartner.progressPercent}%</div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Virtual Keyboard */}
      <VirtualKeyboard
        currentExpectedChar={currentChar}
        hintKey={dictationFormat === 'free' ? null : hintKey}
        onKeyPress={dictationFormat === 'free' ? handleFreeCharInput : handleCharInput}
        isMobileMode={isMobileMode}
        onToggleMobileMode={onToggleMobileMode}
        kbScale={kbScale}
        onSetKbScale={onSetKbScale}
        disabled={isFinished || racePhase !== 'racing' || (dictationFormat === 'free' && Boolean(freeChunkEvaluation))}
      />

      {/* Custom Text Modal */}
      {showCustomModal && (
        <div
          data-testid="speed-custom-text-modal"
          className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-3xl p-6 max-w-lg w-full shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between gap-2 mb-2">
              <h3 className="text-xl font-bold text-slate-800 flex items-center gap-2">
                <FileText className="w-5 h-5 text-emerald-600" />
                Свой текст
              </h3>
              <button
                type="button"
                aria-label="Закрыть окно своего текста"
                onClick={() => setShowCustomModal(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500 mb-3">
              Вставь текст или загрузи .txt — можно сразу сохранить его в «Список», чтобы не вводить заново!
            </p>

            <label className="block mb-2.5">
              <span className="block text-xs font-bold text-slate-600 mb-1">
                Название текста (для списка)
              </span>
              <input
                type="text"
                data-testid="custom-text-title-input"
                maxLength={60}
                value={customTitleDraft}
                onChange={(e) => setCustomTitleDraft(e.target.value)}
                placeholder="Например: Диктант про осень"
                className="w-full border-2 border-slate-200 rounded-2xl px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none font-sans"
              />
            </label>

            <label className="block mb-3">
              <span className="block text-xs font-bold text-slate-600 mb-1">
                Текст
              </span>
              <textarea
                rows={5}
                data-testid="custom-text-body-input"
                value={customTextDraft}
                onChange={(e) => setCustomTextDraft(e.target.value)}
                placeholder="Вставь сюда текст на русском языке..."
                className="w-full border-2 border-slate-300 rounded-2xl p-3 text-sm focus:border-emerald-500 focus:outline-none font-sans"
              />
            </label>

            <div className="flex flex-wrap justify-between items-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold flex items-center gap-1.5 transition"
              >
                <Upload className="w-4 h-4" />
                <span>Файл .txt</span>
              </button>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setShowCustomModal(false)}
                  className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl text-xs font-bold"
                >
                  Отмена
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    if (customTextDraft.trim().length > 0) {
                      const sanitized = sanitizeTypingText(customTextDraft);
                      if (sanitized) {
                        setSelectedStoryId('custom');
                        resetTest(sanitized, true, 'custom');
                        setShowCustomModal(false);
                        setCustomTitleDraft('');
                        setCustomTextDraft('');
                      }
                    }
                  }}
                  disabled={!customTextDraft.trim()}
                  className="px-3.5 py-2 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 disabled:opacity-50 text-emerald-800 rounded-xl text-xs font-bold transition"
                >
                  Применить
                </button>
                <button
                  type="button"
                  data-testid="save-custom-text-btn"
                  onClick={handleSaveCustomText}
                  disabled={!customTextDraft.trim()}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-md transition flex items-center gap-1.5"
                >
                  <BookmarkPlus className="w-4 h-4" />
                  <span>Сохранить в список</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Saved Custom Texts List Modal ("Список") */}
      {showSavedListModal && (
        <div
          data-testid="speed-saved-list-modal"
          className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-3xl p-6 max-w-lg w-full shadow-2xl border border-slate-200 flex flex-col max-h-[82vh]">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h3 className="text-xl font-bold text-slate-800 flex items-center gap-2">
                <List className="w-5 h-5 text-amber-600" />
                <span>Мои тексты</span>
                {savedTexts.length > 0 && (
                  <span className="text-xs font-bold bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full">
                    {savedTexts.length}
                  </span>
                )}
              </h3>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  data-testid="saved-list-add-btn"
                  onClick={() => {
                    setShowSavedListModal(false);
                    setShowCustomModal(true);
                  }}
                  className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1 transition shadow-xs"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Добавить</span>
                </button>
                <button
                  type="button"
                  aria-label="Закрыть список текстов"
                  onClick={() => setShowSavedListModal(false)}
                  className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {savedTexts.length === 0 ? (
              <div className="py-10 px-4 text-center rounded-2xl bg-slate-50 border border-dashed border-slate-200 flex flex-col items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-amber-100 text-amber-600 flex items-center justify-center">
                  <List className="w-5 h-5" />
                </div>
                <div className="text-sm font-bold text-slate-700">
                  Список пока пуст
                </div>
                <p className="text-xs text-slate-500 max-w-xs">
                  Сохраняй свои диктанты и рассказы, чтобы открывать их в один клик в любой момент.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setShowSavedListModal(false);
                    setShowCustomModal(true);
                  }}
                  className="mt-1 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition"
                >
                  <Plus className="w-4 h-4" />
                  <span>Добавить первый текст</span>
                </button>
              </div>
            ) : (
              <div className="overflow-y-auto flex flex-col gap-2 pr-1">
                {savedTexts.map((item) => {
                  const isActive = selectedStoryId === item.id;
                  const wordsCount = item.text.trim().split(/\s+/).filter(Boolean).length;
                  return (
                    <div
                      key={item.id}
                      data-testid={`saved-text-row-${item.id}`}
                      className={`rounded-2xl border p-3 flex items-center justify-between gap-3 transition ${
                        isActive
                          ? 'bg-amber-50 border-amber-300 shadow-xs'
                          : 'bg-slate-50/70 border-slate-200 hover:bg-slate-100/80'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleSelectSavedText(item)}
                        className="flex-1 text-left min-w-0 cursor-pointer"
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-slate-800 truncate">
                            {item.title}
                          </span>
                          {isActive && (
                            <span className="shrink-0 text-[10px] font-black uppercase bg-amber-500 text-white px-2 py-0.5 rounded-full">
                              Выбран
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 truncate mt-0.5">
                          {item.text}
                        </p>
                        <span className="inline-block text-[11px] font-semibold text-slate-400 mt-1">
                          {wordsCount} слов • {item.text.length} симв.
                        </span>
                      </button>

                      <button
                        type="button"
                        aria-label={`Удалить «${item.title}»`}
                        onClick={() => handleDeleteSavedText(item.id)}
                        className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition shrink-0 cursor-pointer"
                        title="Удалить из списка"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
