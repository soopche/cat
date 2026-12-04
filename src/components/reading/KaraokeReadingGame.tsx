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
} from 'lucide-react';
import {
  READING_TEXTS,
  ReadingLanguage,
  ReadingStoryItem,
} from '../../data/readingData';
import {
  createSpeechRecognitionSession,
  SpeechRecognitionController,
  matchKaraokeProgress,
  tokenizeStoryWords,
  speakReadingText,
  cancelReadingSpeech,
  StoryToken,
} from '../../utils/readingEngine';
import {
  playCorrectBeep,
  playSuccessFanfare,
  launchConfetti,
} from '../../utils/soundAndEffects';
import { CatAction } from '../../types';

interface KaraokeReadingGameProps {
  lang: ReadingLanguage;
  soundEnabled: boolean;
  speechSupported: boolean;
  onAddXp: (amount: number) => void;
  onWordCompleted: (
    wordsCount?: number,
    charLength?: number,
    meta?: { category?: string; activityType?: string; completedWord?: string }
  ) => void;
  onCatActionChange: (action: CatAction) => void;
}

export const KaraokeReadingGame: React.FC<KaraokeReadingGameProps> = ({
  lang,
  soundEnabled,
  speechSupported,
  onAddXp,
  onWordCompleted,
  onCatActionChange,
}) => {
  const stories: ReadingStoryItem[] = useMemo(() => READING_TEXTS[lang], [lang]);
  const [selectedStoryId, setSelectedStoryId] = useState<string>(stories[0]?.id || '');
  const [showStoryTranslation, setShowStoryTranslation] = useState<boolean>(false);

  const currentStory: ReadingStoryItem = useMemo(() => {
    return stories.find((s) => s.id === selectedStoryId) || stories[0];
  }, [stories, selectedStoryId]);

  const tokens: StoryToken[] = useMemo(() => {
    return tokenizeStoryWords(currentStory?.text || '');
  }, [currentStory]);

  const expectedCleanWords: string[] = useMemo(() => {
    return tokens.map((t) => t.clean);
  }, [tokens]);

  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [wordStatuses, setWordStatuses] = useState<Record<number, 'matched' | 'skipped'>>({});
  const [isListening, setIsListening] = useState<boolean>(false);
  const [heardWordsPreview, setHeardWordsPreview] = useState<string[]>([]);
  const [micError, setMicError] = useState<string | null>(null);
  const [isFinished, setIsFinished] = useState<boolean>(false);

  const currentIndexRef = useRef<number>(currentIndex);
  currentIndexRef.current = currentIndex;
  const expectedWordsRef = useRef<string[]>(expectedCleanWords);
  expectedWordsRef.current = expectedCleanWords;
  const tokensRef = useRef<StoryToken[]>(tokens);
  tokensRef.current = tokens;
  const langRef = useRef<ReadingLanguage>(lang);
  langRef.current = lang;
  const soundEnabledRef = useRef<boolean>(soundEnabled);
  soundEnabledRef.current = soundEnabled;
  const recognitionRef = useRef<SpeechRecognitionController | null>(null);
  const keepListeningRef = useRef<boolean>(false);
  const rewardedWordIndicesRef = useRef<Set<number>>(new Set());
  const storyFinishedRewardGivenRef = useRef<boolean>(false);

  const stopKaraokeMic = useCallback(() => {
    keepListeningRef.current = false;
    if (recognitionRef.current) {
      recognitionRef.current.abort();
      recognitionRef.current = null;
    }
    setIsListening(false);
  }, []);

  const resetStoryProgress = useCallback(() => {
    stopKaraokeMic();
    cancelReadingSpeech();
    setCurrentIndex(0);
    currentIndexRef.current = 0;
    setWordStatuses({});
    setHeardWordsPreview([]);
    setMicError(null);
    setIsFinished(false);
    rewardedWordIndicesRef.current.clear();
    storyFinishedRewardGivenRef.current = false;
    onCatActionChange('idle');
  }, [stopKaraokeMic, onCatActionChange]);

  // Reset when language or story changes, and clean up on unmount
  useEffect(() => {
    setSelectedStoryId(READING_TEXTS[lang][0]?.id || '');
  }, [lang]);

  useEffect(() => {
    resetStoryProgress();
    return () => {
      stopKaraokeMic();
      cancelReadingSpeech();
    };
  }, [selectedStoryId, lang, resetStoryProgress, stopKaraokeMic]);

  const completeStoryIfDone = useCallback(
    (nextIdx: number) => {
      const total = expectedWordsRef.current.length;
      if (total > 0 && nextIdx >= total) {
        stopKaraokeMic();
        setIsFinished(true);
        onCatActionChange('dance');
        launchConfetti();
        if (soundEnabledRef.current) {
          playSuccessFanfare();
        }
        if (!storyFinishedRewardGivenRef.current) {
          storyFinishedRewardGivenRef.current = true;
          onAddXp(25);
        }
      }
    },
    [stopKaraokeMic, onCatActionChange, onAddXp]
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

  const handleSpokenChunk = useCallback(
    (spokenText: string) => {
      if (!spokenText) return;
      const match = matchKaraokeProgress(
        expectedWordsRef.current,
        currentIndexRef.current,
        spokenText,
        langRef.current
      );

      if (match.lastHeardWords.length > 0) {
        setHeardWordsPreview(match.lastHeardWords);
      }

      if (match.steps.length > 0 && match.nextIndex > currentIndexRef.current) {
        currentIndexRef.current = match.nextIndex;
        setCurrentIndex(match.nextIndex);

        setWordStatuses((prev) => {
          const updated = { ...prev };
          for (const step of match.steps) {
            updated[step.index] = step.status;
          }
          return updated;
        });

        for (const step of match.steps) {
          if (step.status === 'matched') {
            rewardMatchedWord(step.index);
          }
        }

        if (soundEnabledRef.current) {
          playCorrectBeep();
        }
        onCatActionChange('love');
        completeStoryIfDone(match.nextIndex);
      }
    },
    [rewardMatchedWord, onCatActionChange, completeStoryIfDone]
  );

  const startKaraokeMic = useCallback(() => {
    if (!speechSupported) {
      setMicError(
        'Ваш браузер не поддерживает микрофон Web Speech API. Используйте кнопку «Прочитал(а) слово вслух» для чтения по шагам!'
      );
      return;
    }

    if (currentIndexRef.current >= expectedWordsRef.current.length) {
      resetStoryProgress();
    }

    stopKaraokeMic();
    setMicError(null);
    keepListeningRef.current = true;
    onCatActionChange('smart');

    const launchSession = () => {
      const controller = createSpeechRecognitionSession({
        lang: langRef.current,
        continuous: true,
        onStart: () => {
          setIsListening(true);
        },
        onInterim: (_alternatives, latestChunk) => {
          handleSpokenChunk(latestChunk);
        },
        onFinal: (_alternatives, latestChunk) => {
          handleSpokenChunk(latestChunk);
        },
        onError: (friendlyMessage, rawCode) => {
          if (rawCode === 'no-speech' && keepListeningRef.current) {
            return;
          }
          keepListeningRef.current = false;
          setIsListening(false);
          setMicError(friendlyMessage);
          onCatActionChange('idle');
        },
        onEnd: () => {
          // If continuous listening stopped prematurely while child is still reading, gently restart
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
          setIsListening(false);
        },
      });

      recognitionRef.current = controller;
      controller.start();
    };

    launchSession();
  }, [speechSupported, resetStoryProgress, stopKaraokeMic, onCatActionChange, handleSpokenChunk]);

  const handleToggleMic = () => {
    if (isListening) {
      stopKaraokeMic();
      onCatActionChange('idle');
    } else {
      startKaraokeMic();
    }
  };

  const handleSpeakCurrentWord = () => {
    const activeToken = tokens[currentIndex];
    if (!activeToken) return;
    if (isListening) {
      stopKaraokeMic();
    }
    speakReadingText(activeToken.clean, lang);
  };

  const handleSkipCurrentWord = () => {
    if (currentIndex >= tokens.length) return;
    const idx = currentIndex;
    const nextIdx = idx + 1;
    setWordStatuses((prev) => ({ ...prev, [idx]: 'skipped' }));
    currentIndexRef.current = nextIdx;
    setCurrentIndex(nextIdx);
    completeStoryIfDone(nextIdx);
  };

  const handleParentConfirmStep = () => {
    if (currentIndex >= tokens.length) return;
    const idx = currentIndex;
    const tokenObj = tokens[idx];
    const nextIdx = idx + 1;

    setWordStatuses((prev) => ({ ...prev, [idx]: 'matched' }));
    setHeardWordsPreview((prev) => [...prev.slice(-4), tokenObj.clean]);
    rewardMatchedWord(idx);
    if (soundEnabled) {
      playCorrectBeep();
    }
    currentIndexRef.current = nextIdx;
    setCurrentIndex(nextIdx);
    onCatActionChange('love');
    completeStoryIfDone(nextIdx);
  };

  const totalWords = tokens.length;
  const completedCount = Math.min(currentIndex, totalWords);
  const progressPercent = totalWords > 0 ? Math.round((completedCount / totalWords) * 100) : 0;

  const matchedCount = useMemo(() => {
    return Object.values(wordStatuses).filter((s) => s === 'matched').length;
  }, [wordStatuses]);

  const accuracyPercent = useMemo(() => {
    if (completedCount === 0) return 100;
    return Math.round((matchedCount / completedCount) * 100);
  }, [matchedCount, completedCount]);

  return (
    <div className="w-full flex flex-col gap-4">
      {/* Story Selector Bar */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-3 sm:p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span className="text-xs sm:text-sm font-black text-slate-700">
            📖 Выбери добрую историю для чтения:
          </span>
          {lang === 'en' && currentStory?.hint && (
            <button
              type="button"
              data-testid="karaoke-toggle-translation-btn"
              onClick={() => setShowStoryTranslation((prev) => !prev)}
              className="flex items-center gap-1 text-xs font-bold text-indigo-600 hover:text-indigo-800 bg-indigo-50 px-2.5 py-1 rounded-lg transition cursor-pointer"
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
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {stories.map((story) => {
            const isSelected = story.id === currentStory?.id;
            return (
              <button
                key={story.id}
                type="button"
                data-testid={`karaoke-story-${story.id}`}
                onClick={() => setSelectedStoryId(story.id)}
                className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-left text-xs sm:text-sm font-black border transition cursor-pointer ${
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
        </div>
      </div>

      {/* Main Karaoke Reading Board */}
      <div className="bg-white rounded-3xl border-2 border-teal-200/80 shadow-sm p-5 sm:p-7 flex flex-col gap-5">
        {/* Progress Header */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2 flex-wrap text-xs sm:text-sm font-black">
            <span className="text-slate-700 flex items-center gap-1.5">
              <span>{currentStory?.emoji}</span>
              <span>{currentStory?.title}</span>
            </span>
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

            return (
              <span
                key={token.index}
                data-testid={`karaoke-word-${token.index}`}
                data-state={isPast ? status || 'matched' : isCurrent ? 'current' : 'upcoming'}
                onClick={() => speakReadingText(token.clean, lang)}
                title="Нажми на слово, чтобы послушать его произношение"
                className={`px-3 py-1.5 rounded-xl text-lg sm:text-2xl font-black border transition-all duration-200 cursor-pointer select-none ${wordStyle}`}
              >
                {token.display}
              </span>
            );
          })}
        </div>

        {/* Optional Story Translation for English */}
        {lang === 'en' && currentStory?.hint && showStoryTranslation && (
          <div
            data-testid="karaoke-story-translation"
            className="bg-indigo-50/70 border border-indigo-200 text-indigo-950 rounded-2xl px-4 py-3 text-xs sm:text-sm font-bold"
          >
            Перевод: {currentStory.hint}
          </div>
        )}

        {/* Control Buttons Bar */}
        <div className="flex items-center justify-between gap-2.5 flex-wrap">
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              data-testid="karaoke-toggle-mic-btn"
              onClick={handleToggleMic}
              disabled={isFinished}
              className={`flex items-center gap-2 px-5 py-3 rounded-2xl font-black text-xs sm:text-sm shadow-sm transition active:scale-95 cursor-pointer disabled:opacity-40 ${
                isListening
                  ? 'bg-rose-600 hover:bg-rose-700 text-white ring-4 ring-rose-300 animate-pulse'
                  : 'bg-teal-600 hover:bg-teal-700 text-white'
              }`}
            >
              {isListening ? (
                <>
                  <MicOff className="w-4 h-4" />
                  <span>Пауза чтения</span>
                </>
              ) : (
                <>
                  <Mic className="w-4 h-4" />
                  <span>🎤 Старт / Пауза чтения</span>
                </>
              )}
            </button>

            <button
              type="button"
              data-testid="karaoke-speak-word-btn"
              onClick={handleSpeakCurrentWord}
              disabled={isFinished}
              className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-amber-100 hover:bg-amber-200 disabled:opacity-40 text-amber-950 font-black text-xs border border-amber-300 transition active:scale-95 cursor-pointer"
            >
              <Volume2 className="w-4 h-4 text-amber-700" />
              <span>🔊 Озвучить текущее слово</span>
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
              onClick={resetStoryProgress}
              className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-black text-xs border border-slate-300 transition cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>🔄 Начать текст заново</span>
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
                : 'нажми «Старт чтения» или «Прочитал(а) слово вслух»'}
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
              <b className="tabular-nums">{accuracyPercent}%</b> · Бонус за историю: <b>+25 XP</b>
            </p>
            <button
              type="button"
              onClick={resetStoryProgress}
              className="mt-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs sm:text-sm shadow-2xs transition cursor-pointer"
            >
              🔄 Прочитать историю ещё раз
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
