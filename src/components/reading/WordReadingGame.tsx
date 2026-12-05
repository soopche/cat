import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  Mic,
  MicOff,
  Volume2,
  RotateCcw,
  Eye,
  EyeOff,
  CheckCircle2,
  Sparkles,
  Rocket,
  Trophy,
} from 'lucide-react';
import {
  READING_WORDS,
  ReadingDifficulty,
  ReadingLanguage,
  ReadingWordItem,
} from '../../data/readingData';
import {
  WordEvaluationResult,
  createSpeechRecognitionSession,
  SpeechRecognitionController,
  evaluateSpokenWord,
  speakReadingText,
  cancelReadingSpeech,
} from '../../utils/readingEngine';
import {
  playCorrectBeep,
  playSuccessFanfare,
  playErrorTone,
  launchConfetti,
} from '../../utils/soundAndEffects';
import {
  CoopPlayerState,
  CoopGameConfig,
  RoomParticipantRole,
} from '../../utils/mqttCoopRoom';
import { CatAction } from '../../types';
import { ReadingCoopRaceBanner } from './ReadingCoopRaceBanner';

const RACE_WORD_COUNTS = [5, 10, 15] as const;

function buildShuffledWordIds(
  lang: ReadingLanguage,
  difficulty: ReadingDifficulty,
  count: number
): string[] {
  const pool = [...READING_WORDS[lang][difficulty]];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const temp = pool[i];
    pool[i] = pool[j];
    pool[j] = temp;
  }
  const result: string[] = [];
  for (let i = 0; i < count; i++) {
    const item = pool[i % pool.length];
    if (item) result.push(item.id);
  }
  return result;
}

function findWordById(lang: ReadingLanguage, id: string): ReadingWordItem | undefined {
  const byLang = READING_WORDS[lang];
  for (const diff of ['easy', 'medium', 'hard'] as ReadingDifficulty[]) {
    const found = byLang[diff].find((w) => w.id === id);
    if (found) return found;
  }
  return undefined;
}

interface WordReadingGameProps {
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
  onCatActionChange: (action: CatAction) => void;
}

export const WordReadingGame: React.FC<WordReadingGameProps> = ({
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
  onCatActionChange,
}) => {
  const [difficulty, setDifficulty] = useState<ReadingDifficulty>('easy');
  const [showSyllables, setShowSyllables] = useState<boolean>(true);
  const [showEnglishHint, setShowEnglishHint] = useState<boolean>(false);
  const [autoListen, setAutoListen] = useState<boolean>(false);

  // Co-op Race state
  const [raceWordCount, setRaceWordCount] = useState<number>(10);
  const [sharedWordIds, setSharedWordIds] = useState<string[] | null>(null);
  const [raceStartTime, setRaceStartTime] = useState<number | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [isRaceFinished, setIsRaceFinished] = useState<boolean>(false);
  const [raceFinishedAt, setRaceFinishedAt] = useState<number | undefined>(undefined);
  const [roundWordsCompleted, setRoundWordsCompleted] = useState<number>(0);
  const [roundScores, setRoundScores] = useState<number[]>([]);
  const [roundErrorsCount, setRoundErrorsCount] = useState<number>(0);

  const [wordIndex, setWordIndex] = useState<number>(0);
  const [isListening, setIsListening] = useState<boolean>(false);
  const [isPttHolding, setIsPttHolding] = useState<boolean>(false);
  const [liveInterimText, setLiveInterimText] = useState<string>('');
  const [micError, setMicError] = useState<string | null>(null);
  const [evaluation, setEvaluation] = useState<WordEvaluationResult | null>(null);
  const [wordsReadCount, setWordsReadCount] = useState<number>(0);

  const isCoopPlayerRace = isCoopRoomActive && roomRole === 'player';

  const wordsList: ReadingWordItem[] = useMemo(() => {
    if (isCoopPlayerRace && sharedWordIds && sharedWordIds.length > 0) {
      const resolved = sharedWordIds
        .map((id) => findWordById(lang, id))
        .filter((item): item is ReadingWordItem => Boolean(item));
      if (resolved.length > 0) return resolved;
    }
    return READING_WORDS[lang][difficulty];
  }, [isCoopPlayerRace, sharedWordIds, lang, difficulty]);

  const totalRoundWords = isCoopPlayerRace
    ? sharedWordIds && sharedWordIds.length > 0
      ? wordsList.length
      : raceWordCount
    : wordsList.length;

  const currentItem: ReadingWordItem = useMemo(() => {
    return wordsList[wordIndex % wordsList.length] || wordsList[0];
  }, [wordsList, wordIndex]);

  const averageAccuracy = useMemo(() => {
    if (roundScores.length === 0) return 100;
    const sum = roundScores.reduce((acc, s) => acc + s, 0);
    return Math.round(sum / roundScores.length);
  }, [roundScores]);

  const progressPercent = useMemo(() => {
    if (isRaceFinished) return 100;
    return Math.min(100, Math.round((roundWordsCompleted / Math.max(1, totalRoundWords)) * 100));
  }, [isRaceFinished, roundWordsCompleted, totalRoundWords]);

  const recognitionRef = useRef<SpeechRecognitionController | null>(null);
  const autoNextTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rewardGivenForWordIdRef = useRef<string | null>(null);
  const currentItemRef = useRef<ReadingWordItem>(currentItem);
  currentItemRef.current = currentItem;
  const langRef = useRef<ReadingLanguage>(lang);
  langRef.current = lang;
  const micModeRef = useRef<'click' | 'ptt'>(micMode);
  micModeRef.current = micMode;
  const soundEnabledRef = useRef<boolean>(soundEnabled);
  soundEnabledRef.current = soundEnabled;
  const autoListenRef = useRef<boolean>(autoListen);
  autoListenRef.current = autoListen;
  const evaluationRef = useRef<WordEvaluationResult | null>(evaluation);
  evaluationRef.current = evaluation;
  const isListeningRef = useRef<boolean>(isListening);
  isListeningRef.current = isListening;
  const isPttHoldingRef = useRef<boolean>(false);
  const wordIndexRef = useRef<number>(wordIndex);
  wordIndexRef.current = wordIndex;
  const roundWordsCompletedRef = useRef<number>(roundWordsCompleted);
  roundWordsCompletedRef.current = roundWordsCompleted;
  const roundScoresRef = useRef<number[]>(roundScores);
  roundScoresRef.current = roundScores;
  const roundErrorsCountRef = useRef<number>(roundErrorsCount);
  roundErrorsCountRef.current = roundErrorsCount;
  const totalRoundWordsRef = useRef<number>(totalRoundWords);
  totalRoundWordsRef.current = totalRoundWords;
  const isCoopPlayerRaceRef = useRef<boolean>(isCoopPlayerRace);
  isCoopPlayerRaceRef.current = isCoopPlayerRace;
  const isRaceFinishedRef = useRef<boolean>(isRaceFinished);
  isRaceFinishedRef.current = isRaceFinished;
  const raceStartTimeRef = useRef<number | null>(raceStartTime);
  raceStartTimeRef.current = raceStartTime;
  const elapsedSecondsRef = useRef<number>(elapsedSeconds);
  elapsedSecondsRef.current = elapsedSeconds;
  const appliedConfigIdRef = useRef<string>('');
  const appliedRoundIdRef = useRef<string>('');
  const prevRoundTriggerRef = useRef<number>(coopRoundTrigger);

  const publishSelfReadingState = useCallback(
    (patch?: Partial<CoopPlayerState>) => {
      if (!isCoopRoomActive) return;
      const target = currentItemRef.current;
      const scores = roundScoresRef.current;
      const avgAcc =
        scores.length > 0
          ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
          : 100;
      const doneCount = roundWordsCompletedRef.current;
      const totalCount = Math.max(1, totalRoundWordsRef.current);
      const pct = isRaceFinishedRef.current
        ? 100
        : Math.min(100, Math.round((doneCount / totalCount) * 100));

      onUpdateCoopSelfProgress?.({
        mode: 'reading',
        progressPercent: pct,
        wordsCompleted: doneCount,
        accuracy: avgAcc,
        elapsedSeconds: elapsedSecondsRef.current,
        isFinished: isRaceFinishedRef.current,
        readingSubMode: 'words',
        readingLang: langRef.current,
        readingTitle: 'Слова и слоги',
        readingExpectedWord: target?.word || '',
        readingWordsRead: doneCount,
        readingWordsTotal: totalCount,
        readingErrorsCount: roundErrorsCountRef.current,
        readingIsMicListening: isListeningRef.current,
        ...patch,
      });
    },
    [isCoopRoomActive, onUpdateCoopSelfProgress]
  );

  const stopMicrophone = useCallback(() => {
    if (autoNextTimeoutRef.current) {
      clearTimeout(autoNextTimeoutRef.current);
      autoNextTimeoutRef.current = null;
    }
    if (recognitionRef.current) {
      recognitionRef.current.abort();
      recognitionRef.current = null;
    }
    isPttHoldingRef.current = false;
    setIsPttHolding(false);
    setIsListening(false);
    isListeningRef.current = false;
    setLiveInterimText('');
  }, []);

  /**
   * Soft stop for Walkie-Talkie (Push-to-Talk) release:
   * calls controller.stop() instead of abort() so the browser finalizes
   * and evaluates the spoken audio when the user releases key 3 or the button.
   */
  const stopMicrophoneSoft = useCallback(() => {
    isPttHoldingRef.current = false;
    setIsPttHolding(false);
    if (recognitionRef.current) {
      recognitionRef.current.stop();
    } else {
      setIsListening(false);
      isListeningRef.current = false;
    }
  }, []);

  // Stop microphone if micMode switches
  useEffect(() => {
    stopMicrophone();
  }, [micMode, stopMicrophone]);

  // Live Race Timer when a Co-op word race is running
  useEffect(() => {
    if (!isCoopPlayerRace || !raceStartTime || isRaceFinished) return;
    const interval = setInterval(() => {
      const sec = Math.max(1, Math.floor((Date.now() - raceStartTime) / 1000));
      setElapsedSeconds(sec);
      elapsedSecondsRef.current = sec;
      publishSelfReadingState({ elapsedSeconds: sec });
    }, 500);
    return () => clearInterval(interval);
  }, [isCoopPlayerRace, raceStartTime, isRaceFinished, publishSelfReadingState]);

  const startLocalWordRace = useCallback(
    (
      wordIds: string[],
      diff: ReadingDifficulty,
      syllablesFlag: boolean,
      startClockNow: boolean
    ) => {
      stopMicrophone();
      cancelReadingSpeech();
      setDifficulty(diff);
      setShowSyllables(syllablesFlag);
      setSharedWordIds(wordIds);
      setRaceWordCount(wordIds.length);
      setWordIndex(0);
      wordIndexRef.current = 0;
      setRoundWordsCompleted(0);
      roundWordsCompletedRef.current = 0;
      setRoundScores([]);
      roundScoresRef.current = [];
      setRoundErrorsCount(0);
      roundErrorsCountRef.current = 0;
      setEvaluation(null);
      evaluationRef.current = null;
      setMicError(null);
      rewardGivenForWordIdRef.current = null;
      setIsRaceFinished(false);
      isRaceFinishedRef.current = false;
      setRaceFinishedAt(undefined);
      setElapsedSeconds(0);
      elapsedSecondsRef.current = 0;
      const now = startClockNow ? Date.now() : null;
      setRaceStartTime(now);
      raceStartTimeRef.current = now;
      onCatActionChange('idle');

      const firstItem = findWordById(langRef.current, wordIds[0] || '');
      onUpdateCoopSelfProgress?.({
        mode: 'reading',
        progressPercent: 0,
        wordsCompleted: 0,
        accuracy: 100,
        elapsedSeconds: 0,
        isFinished: false,
        finishedAt: undefined,
        readingSubMode: 'words',
        readingLang: langRef.current,
        readingTitle: 'Слова и слоги',
        readingExpectedWord: firstItem?.word || '',
        readingHeardText: '',
        readingLastScore: undefined,
        readingLastStatus: 'idle',
        readingLastFeedback: '',
        readingWordsRead: 0,
        readingWordsTotal: wordIds.length,
        readingErrorsCount: 0,
        readingIsMicListening: false,
      });
    },
    [stopMicrophone, onCatActionChange, onUpdateCoopSelfProgress]
  );

  const handleHostStartWordRace = useCallback(
    (countOverride?: number, diffOverride?: ReadingDifficulty) => {
      const targetCount = countOverride ?? raceWordCount;
      const targetDiff = diffOverride ?? difficulty;
      const wordIds = buildShuffledWordIds(langRef.current, targetDiff, targetCount);
      const roundId = `wround_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      appliedRoundIdRef.current = roundId;

      startLocalWordRace(wordIds, targetDiff, showSyllables, true);

      if (isCoopRoomActive && isCoopHost) {
        onPublishCoopConfig?.(
          {
            mode: 'reading',
            readingSubMode: 'words',
            readingLang: langRef.current,
            readingDifficulty: targetDiff,
            readingShowSyllables: showSyllables,
            readingWordIds: wordIds,
            readingWordRaceCount: targetCount,
            readingRoundId: roundId,
          },
          true
        );
      }
      if (soundEnabledRef.current) {
        playCorrectBeep();
      }
    },
    [
      raceWordCount,
      difficulty,
      showSyllables,
      startLocalWordRace,
      isCoopRoomActive,
      isCoopHost,
      onPublishCoopConfig,
    ]
  );

  // Sync Guest when Host publishes reading config or starts a round
  useEffect(() => {
    if (
      !isCoopRoomActive ||
      isCoopHost ||
      !coopSharedConfig ||
      coopSharedConfig.mode !== 'reading' ||
      (coopSharedConfig.readingSubMode && coopSharedConfig.readingSubMode !== 'words')
    ) {
      return;
    }

    if (coopSharedConfig.configId && coopSharedConfig.configId !== appliedConfigIdRef.current) {
      appliedConfigIdRef.current = coopSharedConfig.configId;
      const nextDiff = coopSharedConfig.readingDifficulty || difficulty;
      const nextSyllables =
        coopSharedConfig.readingShowSyllables !== undefined
          ? coopSharedConfig.readingShowSyllables
          : showSyllables;
      const incomingIds =
        coopSharedConfig.readingWordIds && coopSharedConfig.readingWordIds.length > 0
          ? coopSharedConfig.readingWordIds
          : null;

      if (
        coopSharedConfig.readingRoundId &&
        coopSharedConfig.readingRoundId !== appliedRoundIdRef.current &&
        incomingIds
      ) {
        appliedRoundIdRef.current = coopSharedConfig.readingRoundId;
        startLocalWordRace(incomingIds, nextDiff, nextSyllables, true);
        if (soundEnabledRef.current) {
          playCorrectBeep();
        }
        return;
      }

      setDifficulty(nextDiff);
      setShowSyllables(nextSyllables);
      if (coopSharedConfig.readingWordRaceCount) {
        setRaceWordCount(coopSharedConfig.readingWordRaceCount);
      }
      if (incomingIds && !raceStartTimeRef.current) {
        startLocalWordRace(incomingIds, nextDiff, nextSyllables, false);
      }
    }
  }, [
    isCoopRoomActive,
    isCoopHost,
    coopSharedConfig,
    difficulty,
    showSyllables,
    startLocalWordRace,
  ]);

  // React to CoopBar "Начать игру" button trigger
  useEffect(() => {
    if (
      coopRoundTrigger > 0 &&
      coopRoundTrigger !== prevRoundTriggerRef.current &&
      isCoopRoomActive
    ) {
      prevRoundTriggerRef.current = coopRoundTrigger;
      if (isCoopHost) {
        handleHostStartWordRace();
      }
    }
  }, [coopRoundTrigger, isCoopRoomActive, isCoopHost, handleHostStartWordRace]);

  // Publish initial Host state when entering WordReadingGame in an active Co-op room
  useEffect(() => {
    if (isCoopPlayerRace && isCoopHost && !sharedWordIds) {
      const initialIds = buildShuffledWordIds(lang, difficulty, raceWordCount);
      setSharedWordIds(initialIds);
      onPublishCoopConfig?.(
        {
          mode: 'reading',
          readingSubMode: 'words',
          readingLang: lang,
          readingDifficulty: difficulty,
          readingShowSyllables: showSyllables,
          readingWordIds: initialIds,
          readingWordRaceCount: raceWordCount,
        },
        false
      );
    }
  }, [isCoopPlayerRace, isCoopHost, lang, difficulty, showSyllables, raceWordCount, sharedWordIds, onPublishCoopConfig]);

  // Cleanly stop recognition on unmount or language switch
  useEffect(() => {
    stopMicrophone();
    cancelReadingSpeech();
    setWordIndex(0);
    wordIndexRef.current = 0;
    setEvaluation(null);
    evaluationRef.current = null;
    setMicError(null);
    rewardGivenForWordIdRef.current = null;
    onCatActionChange('idle');
    if (isCoopPlayerRaceRef.current && isCoopHost) {
      const freshIds = buildShuffledWordIds(lang, difficulty, raceWordCount);
      setSharedWordIds(freshIds);
    }
    return () => {
      stopMicrophone();
      cancelReadingSpeech();
    };
  }, [lang, stopMicrophone, onCatActionChange]);

  const startMicrophoneRef = useRef<() => void>(() => {});

  const advanceOrFinishCoopWord = useCallback(
    (nextCompletedCount: number, latestScore: number, latestResult: WordEvaluationResult) => {
      const total = Math.max(1, totalRoundWordsRef.current);
      if (isCoopPlayerRaceRef.current && nextCompletedCount >= total) {
        const finishNow = Date.now();
        const duration = raceStartTimeRef.current
          ? Math.max(1, Math.round((finishNow - raceStartTimeRef.current) / 1000))
          : Math.max(1, elapsedSecondsRef.current || 1);
        setElapsedSeconds(duration);
        elapsedSecondsRef.current = duration;
        setIsRaceFinished(true);
        isRaceFinishedRef.current = true;
        setRaceFinishedAt(finishNow);
        onCatActionChange('dance');
        launchConfetti();
        if (soundEnabledRef.current) {
          playSuccessFanfare();
        }
        const scores = roundScoresRef.current;
        const finalAcc =
          scores.length > 0
            ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
            : latestScore;

        onUpdateCoopSelfProgress?.({
          mode: 'reading',
          progressPercent: 100,
          wordsCompleted: total,
          accuracy: finalAcc,
          elapsedSeconds: duration,
          isFinished: true,
          finishedAt: finishNow,
          readingSubMode: 'words',
          readingLang: langRef.current,
          readingTitle: 'Слова и слоги',
          readingExpectedWord: currentItemRef.current.word,
          readingHeardText: latestResult.heard,
          readingLastScore: latestResult.score,
          readingLastStatus: latestResult.status,
          readingLastFeedback: latestResult.feedback,
          readingWordsRead: total,
          readingWordsTotal: total,
          readingErrorsCount: roundErrorsCountRef.current,
          readingIsMicListening: false,
        });
        return true;
      }
      return false;
    },
    [onCatActionChange, onUpdateCoopSelfProgress]
  );

  const handleEvaluateTranscripts = useCallback(
    (transcripts: string[]) => {
      const target = currentItemRef.current;
      const result = evaluateSpokenWord(
        target.word,
        transcripts,
        langRef.current,
        target.syllables
      );
      setEvaluation(result);
      evaluationRef.current = result;
      isPttHoldingRef.current = false;
      setIsPttHolding(false);
      setIsListening(false);
      isListeningRef.current = false;
      setLiveInterimText('');

      if (isCoopPlayerRaceRef.current && !raceStartTimeRef.current && !isRaceFinishedRef.current) {
        const now = Date.now();
        setRaceStartTime(now);
        raceStartTimeRef.current = now;
      }

      if (result.status === 'correct') {
        onCatActionChange('love');
        if (soundEnabledRef.current) {
          playSuccessFanfare();
        }
        launchConfetti();

        const wordKey = `${wordIndexRef.current}_${target.id}`;
        let nextCompleted = roundWordsCompletedRef.current;
        if (rewardGivenForWordIdRef.current !== wordKey) {
          rewardGivenForWordIdRef.current = wordKey;
          setWordsReadCount((c) => c + 1);
          nextCompleted = roundWordsCompletedRef.current + 1;
          roundWordsCompletedRef.current = nextCompleted;
          setRoundWordsCompleted(nextCompleted);

          const nextScores = [...roundScoresRef.current, result.score];
          roundScoresRef.current = nextScores;
          setRoundScores(nextScores);

          onAddXp(10);
          onWordCompleted(1, target.word.length, {
            category: 'READING',
            activityType: 'reading',
            completedWord: target.word,
          });
        }

        const finishedRace = advanceOrFinishCoopWord(nextCompleted, result.score, result);
        if (!finishedRace) {
          publishSelfReadingState({
            readingExpectedWord: target.word,
            readingHeardText: result.heard,
            readingLastScore: result.score,
            readingLastStatus: result.status,
            readingLastFeedback: result.feedback,
            readingIsMicListening: false,
          });

          if (autoListenRef.current && speechSupported && micModeRef.current === 'click') {
            if (autoNextTimeoutRef.current) clearTimeout(autoNextTimeoutRef.current);
            autoNextTimeoutRef.current = setTimeout(() => {
              setEvaluation(null);
              evaluationRef.current = null;
              rewardGivenForWordIdRef.current = null;
              setWordIndex((prev) => {
                const nextIdx = (prev + 1) % wordsList.length;
                wordIndexRef.current = nextIdx;
                return nextIdx;
              });
              setTimeout(() => {
                startMicrophoneRef.current();
              }, 250);
            }, 1600);
          }
        }
      } else if (result.status === 'close') {
        onCatActionChange('smart');
        if (soundEnabledRef.current) {
          playCorrectBeep();
        }
        const nextErr = roundErrorsCountRef.current + 1;
        roundErrorsCountRef.current = nextErr;
        setRoundErrorsCount(nextErr);
        publishSelfReadingState({
          readingExpectedWord: target.word,
          readingHeardText: result.heard,
          readingLastScore: result.score,
          readingLastStatus: result.status,
          readingLastFeedback: result.feedback,
          readingErrorsCount: nextErr,
          readingIsMicListening: false,
        });
      } else {
        onCatActionChange('shake');
        if (soundEnabledRef.current) {
          playErrorTone();
        }
        const nextErr = roundErrorsCountRef.current + 1;
        roundErrorsCountRef.current = nextErr;
        setRoundErrorsCount(nextErr);
        publishSelfReadingState({
          readingExpectedWord: target.word,
          readingHeardText: result.heard,
          readingLastScore: result.score,
          readingLastStatus: result.status,
          readingLastFeedback: result.feedback,
          readingErrorsCount: nextErr,
          readingIsMicListening: false,
        });
      }
    },
    [
      onAddXp,
      onWordCompleted,
      onCatActionChange,
      speechSupported,
      wordsList.length,
      advanceOrFinishCoopWord,
      publishSelfReadingState,
    ]
  );

  const startMicrophone = useCallback(() => {
    if (!speechSupported) {
      setMicError(
        'Распознавание речи недоступно в этом браузере. Используйте кнопку «Прочитал(а) вслух (проверка с родителем)» ниже.'
      );
      return;
    }

    if (isCoopPlayerRaceRef.current && !raceStartTimeRef.current && !isRaceFinishedRef.current) {
      const now = Date.now();
      setRaceStartTime(now);
      raceStartTimeRef.current = now;
    }

    stopMicrophone();
    cancelReadingSpeech();
    setMicError(null);
    setEvaluation(null);
    evaluationRef.current = null;
    onCatActionChange('smart');

    let latestInterimList: string[] = [];
    let resolvedFinal = false;

    const controller = createSpeechRecognitionSession({
      lang: langRef.current,
      continuous: false,
      onStart: () => {
        setIsListening(true);
        isListeningRef.current = true;
        setLiveInterimText('');
        publishSelfReadingState({
          readingExpectedWord: currentItemRef.current.word,
          readingIsMicListening: true,
        });
      },
      onInterim: (alternatives, latestChunk) => {
        latestInterimList = alternatives;
        setLiveInterimText(latestChunk);

        const target = currentItemRef.current;
        const quickEval = evaluateSpokenWord(
          target.word,
          alternatives,
          langRef.current,
          target.syllables
        );
        if (quickEval.score >= 92 && !resolvedFinal) {
          resolvedFinal = true;
          controller.stop();
          handleEvaluateTranscripts(alternatives);
        }
      },
      onFinal: (alternatives) => {
        if (resolvedFinal) return;
        resolvedFinal = true;
        handleEvaluateTranscripts(alternatives);
      },
      onError: (friendlyMessage) => {
        isPttHoldingRef.current = false;
        setIsPttHolding(false);
        setIsListening(false);
        isListeningRef.current = false;
        setLiveInterimText('');
        setMicError(friendlyMessage);
        onCatActionChange('idle');
        publishSelfReadingState({ readingIsMicListening: false });
      },
      onEnd: () => {
        isPttHoldingRef.current = false;
        setIsPttHolding(false);
        setIsListening(false);
        isListeningRef.current = false;
        if (!resolvedFinal && latestInterimList.length > 0) {
          resolvedFinal = true;
          handleEvaluateTranscripts(latestInterimList);
        } else if (!resolvedFinal) {
          onCatActionChange('idle');
          publishSelfReadingState({ readingIsMicListening: false });
        }
      },
    });

    recognitionRef.current = controller;
    controller.start();
  }, [
    speechSupported,
    stopMicrophone,
    onCatActionChange,
    handleEvaluateTranscripts,
    publishSelfReadingState,
  ]);

  startMicrophoneRef.current = startMicrophone;

  const handleToggleMicClick = useCallback(() => {
    if (isListeningRef.current) {
      stopMicrophone();
      onCatActionChange('idle');
      publishSelfReadingState({ readingIsMicListening: false });
    } else {
      startMicrophone();
    }
  }, [stopMicrophone, onCatActionChange, startMicrophone, publishSelfReadingState]);

  const handlePttStart = useCallback(() => {
    if (isPttHoldingRef.current || isListeningRef.current) return;
    isPttHoldingRef.current = true;
    setIsPttHolding(true);
    startMicrophone();
  }, [startMicrophone]);

  const handlePttEnd = useCallback(() => {
    if (!isPttHoldingRef.current && !isListeningRef.current) return;
    stopMicrophoneSoft();
  }, [stopMicrophoneSoft]);

  const handleSpeakWord = useCallback(() => {
    if (isListeningRef.current) {
      stopMicrophone();
      onCatActionChange('idle');
      publishSelfReadingState({ readingIsMicListening: false });
    }
    speakReadingText(currentItemRef.current.word, langRef.current);
  }, [stopMicrophone, onCatActionChange, publishSelfReadingState]);

  const handleSpeakCatFeedback = useCallback(() => {
    if (isListeningRef.current) {
      stopMicrophone();
      onCatActionChange('idle');
      publishSelfReadingState({ readingIsMicListening: false });
    }
    const activeEval = evaluationRef.current;
    if (activeEval && activeEval.feedback) {
      speakReadingText(activeEval.feedback, 'ru');
    } else {
      const target = currentItemRef.current;
      const fallbackFeedback =
        langRef.current === 'en' && target.hint
          ? `Прочитай вслух английское слово. Перевод: ${target.hint}.`
          : `Прочитай вслух слово ${target.word}.`;
      speakReadingText(fallbackFeedback, 'ru');
    }
  }, [stopMicrophone, onCatActionChange, publishSelfReadingState]);

  const handleRetryWord = useCallback(() => {
    stopMicrophone();
    cancelReadingSpeech();
    setEvaluation(null);
    evaluationRef.current = null;
    setMicError(null);
    onCatActionChange('idle');
    publishSelfReadingState({ readingIsMicListening: false });
    if (speechSupported && micModeRef.current === 'click') {
      startMicrophone();
    }
  }, [stopMicrophone, onCatActionChange, speechSupported, startMicrophone, publishSelfReadingState]);

  const handleNextWord = useCallback(() => {
    if (isRaceFinishedRef.current) return;
    stopMicrophone();
    cancelReadingSpeech();
    setEvaluation(null);
    evaluationRef.current = null;
    setMicError(null);
    rewardGivenForWordIdRef.current = null;
    onCatActionChange('idle');
    const nextIdx = (wordIndexRef.current + 1) % Math.max(1, wordsList.length);
    wordIndexRef.current = nextIdx;
    setWordIndex(nextIdx);
    const nextItem = wordsList[nextIdx] || wordsList[0];
    publishSelfReadingState({
      readingExpectedWord: nextItem?.word || '',
      readingIsMicListening: false,
    });
  }, [stopMicrophone, onCatActionChange, wordsList, publishSelfReadingState]);

  // Global Hotkeys (without Alt):
  // 1 — Speak word, 2 — Speak cat feedback, 3 — Mic (click or walkie-talkie PTT), 4 — Retry word, 5 / Enter — Next word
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
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (isInputFocused()) return;

      const isKey1 = e.code === 'Digit1' || e.code === 'Numpad1' || e.key === '1';
      const isKey2 = e.code === 'Digit2' || e.code === 'Numpad2' || e.key === '2';
      const isKey3 = e.code === 'Digit3' || e.code === 'Numpad3' || e.key === '3';
      const isKey4 = e.code === 'Digit4' || e.code === 'Numpad4' || e.key === '4';
      const isKey5 = e.code === 'Digit5' || e.code === 'Numpad5' || e.key === '5';
      const isEnter = e.key === 'Enter' || e.code === 'Enter' || e.code === 'NumpadEnter';

      if (isKey1) {
        if (e.repeat) return;
        e.preventDefault();
        handleSpeakWord();
      } else if (isKey2) {
        if (e.repeat) return;
        e.preventDefault();
        handleSpeakCatFeedback();
      } else if (isKey3) {
        if (e.repeat) return;
        e.preventDefault();
        if (isRaceFinishedRef.current) return;
        if (micModeRef.current === 'ptt') {
          handlePttStart();
        } else {
          handleToggleMicClick();
        }
      } else if (isKey4) {
        if (e.repeat) return;
        e.preventDefault();
        if (isRaceFinishedRef.current) return;
        handleRetryWord();
      } else if (isKey5 || isEnter) {
        if (e.repeat) return;
        e.preventDefault();
        if (isRaceFinishedRef.current) return;
        handleNextWord();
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
        stopMicrophoneSoft();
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
    handleSpeakWord,
    handleSpeakCatFeedback,
    handleToggleMicClick,
    handlePttStart,
    handlePttEnd,
    handleRetryWord,
    handleNextWord,
    stopMicrophoneSoft,
  ]);

  const handleParentConfirmRead = () => {
    stopMicrophone();
    setMicError(null);
    handleEvaluateTranscripts([currentItem.word]);
  };

  const handleSelectDifficulty = (nextDiff: ReadingDifficulty) => {
    stopMicrophone();
    cancelReadingSpeech();
    setDifficulty(nextDiff);
    setWordIndex(0);
    wordIndexRef.current = 0;
    setEvaluation(null);
    evaluationRef.current = null;
    setMicError(null);
    rewardGivenForWordIdRef.current = null;
    onCatActionChange('idle');

    if (isCoopPlayerRace && isCoopHost) {
      const nextIds = buildShuffledWordIds(lang, nextDiff, raceWordCount);
      setSharedWordIds(nextIds);
      onPublishCoopConfig?.(
        {
          mode: 'reading',
          readingSubMode: 'words',
          readingLang: lang,
          readingDifficulty: nextDiff,
          readingShowSyllables: showSyllables,
          readingWordIds: nextIds,
          readingWordRaceCount: raceWordCount,
        },
        false
      );
    }
  };

  const handleToggleSyllables = () => {
    const nextVal = !showSyllables;
    setShowSyllables(nextVal);
    if (isCoopPlayerRace && isCoopHost) {
      onPublishCoopConfig?.(
        {
          mode: 'reading',
          readingSubMode: 'words',
          readingLang: lang,
          readingDifficulty: difficulty,
          readingShowSyllables: nextVal,
          readingWordIds: sharedWordIds || undefined,
          readingWordRaceCount: raceWordCount,
        },
        false
      );
    }
  };

  const handleSelectRaceWordCount = (count: number) => {
    setRaceWordCount(count);
    if (isCoopPlayerRace && isCoopHost) {
      const nextIds = buildShuffledWordIds(lang, difficulty, count);
      startLocalWordRace(nextIds, difficulty, showSyllables, false);
      onPublishCoopConfig?.(
        {
          mode: 'reading',
          readingSubMode: 'words',
          readingLang: lang,
          readingDifficulty: difficulty,
          readingShowSyllables: showSyllables,
          readingWordIds: nextIds,
          readingWordRaceCount: count,
        },
        false
      );
    }
  };

  const displayedWordText = showSyllables ? currentItem.syllables : currentItem.word;

  return (
    <div data-testid="word-reading-game-panel" className="w-full flex flex-col gap-4">
      {/* Live Two-Player Co-op Race Banner */}
      <ReadingCoopRaceBanner
        isCoopRoomActive={isCoopRoomActive}
        roomRole={roomRole}
        isCoopHost={isCoopHost}
        coopPartner={coopPartner}
        subModeLabel="🗣️ Слова и слоги"
        selfProgressPercent={progressPercent}
        selfWordsRead={roundWordsCompleted}
        selfWordsTotal={totalRoundWords}
        selfAccuracy={averageAccuracy}
        selfElapsedSeconds={elapsedSeconds}
        selfIsFinished={isRaceFinished}
        selfFinishedAt={raceFinishedAt}
        selfExpectedWord={currentItem?.word}
        selfIsListening={isListening}
        isFocusMode={isFocusMode}
        onStartNewRound={() => {
          onRequestFocusMode?.(true);
          handleHostStartWordRace();
        }}
      />

      {/* Top Controls Row: Difficulty + Syllables Toggle + Auto-Listen Toggle + Co-op Race Controls */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-3 sm:p-4 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2 flex-wrap">
          {/* Difficulty Selector */}
          <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl">
            {(
              [
                { id: 'easy', label: '🌱 Лёгкие' },
                { id: 'medium', label: '⭐ Средние' },
                { id: 'hard', label: '🚀 Сложные' },
              ] as Array<{ id: ReadingDifficulty; label: string }>
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                data-testid={`reading-difficulty-${item.id}`}
                disabled={isCoopPlayerRace && !isCoopHost}
                onClick={() => handleSelectDifficulty(item.id)}
                className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-black transition cursor-pointer whitespace-nowrap disabled:opacity-50 ${
                  difficulty === item.id
                    ? 'bg-white text-teal-700 shadow-2xs border border-teal-200'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {/* Co-op Host Race Word Count Selector (5 / 10 / 15 words) + Start Race Button */}
          {isCoopPlayerRace && (
            <div className="flex items-center gap-1.5 flex-wrap">
              <div className="flex items-center gap-1 bg-indigo-50 border border-indigo-200 p-1 rounded-xl">
                {RACE_WORD_COUNTS.map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    data-testid={`word-race-count-${cnt}`}
                    disabled={!isCoopHost}
                    onClick={() => handleSelectRaceWordCount(cnt)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-black transition cursor-pointer disabled:opacity-60 ${
                      raceWordCount === cnt
                        ? 'bg-indigo-600 text-white shadow-2xs'
                        : 'text-indigo-800 hover:bg-indigo-100'
                    }`}
                  >
                    {cnt} слов
                  </button>
                ))}
              </div>

              {isCoopHost && (
                <button
                  type="button"
                  data-testid="word-reading-start-race-btn"
                  onClick={() => handleHostStartWordRace()}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs sm:text-sm shadow-2xs transition active:scale-95 cursor-pointer"
                >
                  <Rocket className="w-4 h-4" />
                  <span>🚀 Старт гонки слов</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Syllables & Auto-listen Toggles */}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            data-testid="toggle-syllables-btn"
            onClick={handleToggleSyllables}
            className={`px-3 py-1.5 rounded-xl text-xs font-black border transition cursor-pointer whitespace-nowrap ${
              showSyllables
                ? 'bg-amber-100 text-amber-900 border-amber-300'
                : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
            }`}
          >
            {showSyllables ? '✓ По слогам (КО-РО-ВА)' : 'По слогам: ВЫКЛ'}
          </button>

          <button
            type="button"
            data-testid="toggle-autolisten-btn"
            onClick={() => setAutoListen((prev) => !prev)}
            className={`px-3 py-1.5 rounded-xl text-xs font-black border transition cursor-pointer whitespace-nowrap ${
              autoListen
                ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
            }`}
            title="После успешного прочтения автоматически переходить к следующему слову и включать микрофон"
          >
            {autoListen ? '🎙️ Авто-слушание: ВКЛ' : '🎙️ Авто-слушание: ВЫКЛ'}
          </button>

          <span
            data-testid="words-read-counter"
            className="text-xs font-black text-teal-800 bg-teal-50 border border-teal-200 px-3 py-1.5 rounded-xl whitespace-nowrap tabular-nums"
          >
            {isCoopPlayerRace
              ? `Гонка: ${roundWordsCompleted} / ${totalRoundWords}`
              : `Прочитано: ${wordsReadCount}`}
          </span>
        </div>
      </div>

      {/* Main Word Card */}
      <div className="bg-white rounded-3xl border-2 border-teal-200/80 shadow-sm p-5 sm:p-8 flex flex-col items-center text-center relative">
        {/* Progress index indicator */}
        <div className="w-full flex items-center justify-between text-xs font-bold text-slate-400 mb-2">
          <span>
            Слово {(wordIndex % wordsList.length) + 1} из {wordsList.length}
          </span>
          {lang === 'en' && currentItem.hint && (
            <button
              type="button"
              data-testid="toggle-en-hint-btn"
              onClick={() => setShowEnglishHint((prev) => !prev)}
              className="flex items-center gap-1 text-xs font-bold text-indigo-600 hover:text-indigo-800 bg-indigo-50 px-2.5 py-1 rounded-lg transition cursor-pointer"
            >
              {showEnglishHint ? (
                <>
                  <EyeOff className="w-3.5 h-3.5" />
                  <span>Скрыть перевод</span>
                </>
              ) : (
                <>
                  <Eye className="w-3.5 h-3.5" />
                  <span>Показать перевод</span>
                </>
              )}
            </button>
          )}
        </div>

        {/* Center Eye-Level Row: Retry (4) on Left + Big Emoji & Word in Center + Next (5 / Enter) on Right */}
        <div className="w-full flex flex-wrap justify-center items-center gap-3 sm:gap-5 my-2">
          {/* Left: Retry (4) */}
          <button
            type="button"
            data-testid="reading-retry-word-btn"
            disabled={isRaceFinished}
            onClick={handleRetryWord}
            title="Сбросить попытку и перечитать это же слово (клавиша 4)"
            className={`order-2 sm:order-1 flex items-center gap-2 px-4 py-2.5 rounded-2xl font-black text-xs sm:text-sm border transition active:scale-95 cursor-pointer disabled:opacity-40 ${
              evaluation && evaluation.status !== 'correct'
                ? 'bg-amber-100 hover:bg-amber-200 text-amber-950 border-amber-400 ring-2 ring-amber-200 shadow-xs'
                : 'bg-teal-50/80 hover:bg-teal-100/80 text-teal-900 border-teal-200 shadow-2xs'
            }`}
          >
            <RotateCcw className="w-4 h-4 text-teal-700 shrink-0" />
            <span>↻ Повтор (4)</span>
          </button>

          {/* Center: Big Emoji (Hidden until read) + Target Word / Syllables + Optional English Hint */}
          <div className="order-1 sm:order-2 flex flex-col items-center px-2 sm:px-4 min-w-[200px]">
            <div className="h-20 sm:h-24 mb-2 flex flex-col items-center justify-center select-none">
              {evaluation?.status === 'correct' ? (
                <div
                  key={`emoji-${currentItem.id}-${wordIndex}`}
                  data-testid="reading-word-emoji"
                  className="text-5xl sm:text-7xl animate-reward-pop-in transition-transform duration-300 hover:scale-110"
                >
                  {currentItem.emoji}
                </div>
              ) : (
                <div
                  data-testid="reading-word-emoji-hidden"
                  className="flex flex-col items-center justify-center gap-1"
                >
                  <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-teal-50/70 border border-dashed border-teal-300/80 flex items-center justify-center text-xl sm:text-2xl shadow-2xs">
                    ✨
                  </div>
                  <span className="text-[11px] font-bold text-slate-400">
                    Прочитай, чтобы открыть картинку
                  </span>
                </div>
              )}
            </div>

            <div
              data-testid="reading-target-word"
              className="text-4xl sm:text-6xl font-black tracking-wider text-slate-900 select-none"
            >
              {displayedWordText}
            </div>

            {lang === 'en' && currentItem.hint && (showEnglishHint || evaluation?.status === 'correct') && (
              <div
                data-testid="reading-word-hint"
                className="text-sm sm:text-base font-bold text-indigo-600 mt-1.5 animate-fade-in"
              >
                Перевод: <span className="text-slate-800">{currentItem.hint}</span>
              </div>
            )}
          </div>

          {/* Right: Next Word (5 / Enter) */}
          <button
            type="button"
            data-testid="reading-next-word-btn"
            disabled={isRaceFinished}
            onClick={handleNextWord}
            title="Перейти к следующему слову (клавиша 5 или Enter)"
            className={`order-3 flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs sm:text-sm shadow-sm transition active:scale-95 cursor-pointer disabled:opacity-40 ${
              evaluation?.status === 'correct'
                ? 'ring-4 ring-emerald-300 animate-pulse'
                : ''
            }`}
          >
            <span>Дальше (5 / Enter) →</span>
          </button>
        </div>

        {/* Walkie-Talkie Mode Active Badge */}
        {micMode === 'ptt' && (
          <div
            data-testid="reading-ptt-badge"
            className={`mt-2 mb-1 px-4 py-1.5 rounded-xl text-xs font-black border flex items-center gap-2 transition ${
              isListening || isPttHolding
                ? 'bg-rose-100 text-rose-900 border-rose-400 animate-pulse'
                : 'bg-amber-50 text-amber-950 border-amber-300'
            }`}
          >
            <span>
              {isListening || isPttHolding
                ? '🔴 В эфире — говори слово вслух, отпусти [3] для проверки!'
                : '📻 Режим рации: зажми [3] и читай, отпусти — проверка'}
            </span>
          </div>
        )}

        {/* Voice Action Row: Listen Word (1) + Microphone (3) */}
        <div className="flex items-center justify-center gap-3 flex-wrap mt-2">
          <button
            type="button"
            data-testid="listen-reading-word-btn"
            onClick={handleSpeakWord}
            title="Озвучить текущее слово (клавиша 1)"
            className="flex items-center gap-2 px-4 py-3 rounded-2xl bg-amber-100 hover:bg-amber-200 text-amber-950 font-black text-sm border border-amber-300 transition active:scale-95 cursor-pointer"
          >
            <Volume2 className="w-5 h-5 text-amber-700" />
            <span>🔊 Послушать (1)</span>
          </button>

          {micMode === 'ptt' ? (
            <button
              type="button"
              data-testid="reading-mic-btn"
              disabled={isRaceFinished}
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
              title="Режим рации: зажми и удерживай кнопку (или клавишу 3), пока читаешь слово"
              className={`flex items-center gap-2.5 px-6 py-3.5 rounded-2xl font-black text-sm sm:text-base shadow-md transition transform active:scale-95 cursor-pointer touch-none select-none disabled:opacity-40 ${
                isListening || isPttHolding
                  ? 'bg-rose-600 text-white ring-4 ring-rose-300 animate-pulse'
                  : 'bg-amber-500 hover:bg-amber-600 text-slate-950'
              }`}
            >
              {isListening || isPttHolding ? (
                <>
                  <Mic className="w-5 h-5 animate-bounce" />
                  <span>🔴 В эфире — говори...</span>
                </>
              ) : (
                <>
                  <Mic className="w-5 h-5" />
                  <span>📻 Зажми и читай слово (держи 3)</span>
                </>
              )}
            </button>
          ) : (
            <button
              type="button"
              data-testid="reading-mic-btn"
              disabled={isRaceFinished}
              onClick={handleToggleMicClick}
              title="Включить или выключить микрофон чтения (клавиша 3)"
              className={`flex items-center gap-2.5 px-6 py-3.5 rounded-2xl font-black text-sm sm:text-base shadow-md transition transform active:scale-95 cursor-pointer disabled:opacity-40 ${
                isListening
                  ? 'bg-rose-600 hover:bg-rose-700 text-white ring-4 ring-rose-300 animate-pulse'
                  : 'bg-teal-600 hover:bg-teal-700 text-white'
              }`}
            >
              {isListening ? (
                <>
                  <MicOff className="w-5 h-5" />
                  <span>Слушаю... (3 — стоп)</span>
                </>
              ) : (
                <>
                  <Mic className="w-5 h-5" />
                  <span>Нажми и прочитай слово (3)</span>
                </>
              )}
            </button>
          )}
        </div>

        {/* Compact Parent / Teacher Check Link Below Voice Row */}
        <button
          type="button"
          data-testid="parent-check-word-btn"
          disabled={isRaceFinished}
          onClick={handleParentConfirmRead}
          className="mt-2.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-bold text-emerald-700 hover:text-emerald-900 hover:bg-emerald-50 border border-transparent hover:border-emerald-200 transition cursor-pointer disabled:opacity-40"
          title="Отметить слово как прочитанное вслух вместе с родителем или учителем"
        >
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
          <span>Прочитал(а) вслух (проверка с родителем)</span>
        </button>

        {/* Live Listening Indicator */}
        {isListening && (
          <div
            data-testid="reading-live-listening-box"
            className="mt-4 px-4 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs sm:text-sm font-bold flex items-center gap-2"
          >
            <Mic className="w-4 h-4 text-rose-600 animate-bounce" />
            <span>
              Микрофон слушает:{' '}
              <b className="font-mono">{liveInterimText || 'произнеси слово вслух...'}</b>
            </span>
          </div>
        )}

        {/* Microphone Error Message */}
        {micError && (
          <div
            data-testid="reading-mic-error"
            className="mt-4 max-w-xl bg-amber-50 border border-amber-300 text-amber-950 rounded-2xl px-4 py-3 text-xs sm:text-sm font-bold"
          >
            {micError}
          </div>
        )}

        {/* Co-op Race Finished Summary Card */}
        {isRaceFinished && (
          <div
            data-testid="word-race-finished-card"
            className="mt-6 w-full max-w-xl bg-emerald-50 border-2 border-emerald-400 rounded-2xl p-5 text-center flex flex-col items-center gap-2 animate-fade-in"
          >
            <Trophy className="w-10 h-10 text-amber-500" />
            <h3 className="text-xl sm:text-2xl font-black text-emerald-950">
              Гонка слов завершена! Все {totalRoundWords} слов прочитаны! 🎉
            </h3>
            <p className="text-xs sm:text-sm font-bold text-emerald-800">
              Время: <b className="tabular-nums">{elapsedSeconds} сек</b> · Средняя точность:{' '}
              <b className="tabular-nums">{averageAccuracy}%</b>
            </p>
            {isCoopHost && (
              <button
                type="button"
                onClick={() => handleHostStartWordRace()}
                className="mt-2 px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs sm:text-sm shadow-2xs transition cursor-pointer"
              >
                🚀 Запустить новый раунд гонки слов
              </button>
            )}
          </div>
        )}

        {/* Evaluation Result Block (only result, letter breakdown, praise & speak feedback button) */}
        {evaluation && !isRaceFinished && (
          <div
            data-testid="reading-evaluation-card"
            className={`mt-5 w-full max-w-xl rounded-2xl p-4 sm:p-5 border-2 text-left transition-all ${
              evaluation.status === 'correct'
                ? 'bg-emerald-50/90 border-emerald-300 text-emerald-950'
                : evaluation.status === 'close'
                ? 'bg-amber-50/90 border-amber-300 text-amber-950'
                : 'bg-rose-50/90 border-rose-300 text-rose-950'
            }`}
          >
            {/* Score Bar Header */}
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-xs sm:text-sm font-black flex items-center gap-1.5">
                <Sparkles className="w-4 h-4" />
                <span>
                  {evaluation.status === 'correct'
                    ? 'Отличное чтение! (+10 XP)'
                    : evaluation.status === 'close'
                    ? 'Почти получилось!'
                    : 'Попробуем ещё разок!'}
                </span>
              </span>
              <span
                data-testid="reading-evaluation-score"
                className="text-sm sm:text-base font-mono font-black tabular-nums"
              >
                Совпадение: {evaluation.score}%
              </span>
            </div>

            {/* Colored Percentage Bar */}
            <div className="w-full h-3 bg-white/80 rounded-full overflow-hidden border border-slate-200 mb-3">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  evaluation.status === 'correct'
                    ? 'bg-emerald-500'
                    : evaluation.status === 'close'
                    ? 'bg-amber-500'
                    : 'bg-rose-500'
                }`}
                style={{ width: `${evaluation.score}%` }}
              />
            </div>

            {/* What the Cat Heard + Per-character highlight */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white/90 rounded-xl p-3 border border-slate-200/80 mb-3">
              <div className="text-xs sm:text-sm font-bold text-slate-700">
                Котик услышал:{' '}
                <span
                  data-testid="reading-evaluation-heard"
                  className="font-mono font-black text-slate-900"
                >
                  «{evaluation.heard || '—'}»
                </span>
              </div>

              {/* Per-character color highlight */}
              <div
                data-testid="reading-char-matches"
                className="flex items-center gap-1 flex-wrap"
                aria-label="Побуквенная проверка слова"
              >
                {evaluation.charMatches.map((item, idx) => (
                  <span
                    key={`${item.char}-${idx}`}
                    className={`px-2 py-0.5 rounded-lg font-mono font-black text-sm sm:text-base border ${
                      item.matched
                        ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                        : 'bg-amber-100 text-amber-800 border-amber-300'
                    }`}
                  >
                    {item.char}
                  </span>
                ))}
              </div>
            </div>

            {/* Kind Russian Feedback + Speak Feedback Button (2) */}
            <div className="flex items-start justify-between gap-3">
              <p
                data-testid="reading-evaluation-feedback"
                className="text-xs sm:text-sm font-bold leading-relaxed"
              >
                {evaluation.feedback}
              </p>

              <button
                type="button"
                data-testid="reading-speak-feedback-btn"
                onClick={handleSpeakCatFeedback}
                title="Озвучить отзыв и подсказку котика (клавиша 2)"
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/90 hover:bg-white text-slate-800 font-black text-xs border border-slate-300 shadow-2xs transition active:scale-95 shrink-0 cursor-pointer whitespace-nowrap"
              >
                <Volume2 className="w-4 h-4 text-teal-600" />
                <span>🔊 Озвучить (2)</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
