import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  Mic,
  MicOff,
  Volume2,
  RotateCcw,
  ArrowRight,
  Eye,
  EyeOff,
  CheckCircle2,
  Sparkles,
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
import { CatAction } from '../../types';

interface WordReadingGameProps {
  lang: ReadingLanguage;
  micMode?: 'click' | 'ptt';
  soundEnabled: boolean;
  speechSupported: boolean;
  isStudyRoomActive?: boolean;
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
  onAddXp,
  onWordCompleted,
  onCatActionChange,
}) => {
  const [difficulty, setDifficulty] = useState<ReadingDifficulty>('easy');
  const [showSyllables, setShowSyllables] = useState<boolean>(true);
  const [showEnglishHint, setShowEnglishHint] = useState<boolean>(true);
  const [autoListen, setAutoListen] = useState<boolean>(false);

  const [wordIndex, setWordIndex] = useState<number>(0);
  const [isListening, setIsListening] = useState<boolean>(false);
  const [isPttHolding, setIsPttHolding] = useState<boolean>(false);
  const [liveInterimText, setLiveInterimText] = useState<string>('');
  const [micError, setMicError] = useState<string | null>(null);
  const [evaluation, setEvaluation] = useState<WordEvaluationResult | null>(null);
  const [wordsReadCount, setWordsReadCount] = useState<number>(0);

  const wordsList: ReadingWordItem[] = useMemo(() => {
    return READING_WORDS[lang][difficulty];
  }, [lang, difficulty]);

  const currentItem: ReadingWordItem = useMemo(() => {
    return wordsList[wordIndex % wordsList.length] || wordsList[0];
  }, [wordsList, wordIndex]);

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

  // Cleanly stop recognition on unmount, language switch, or difficulty change
  useEffect(() => {
    stopMicrophone();
    cancelReadingSpeech();
    setWordIndex(0);
    setEvaluation(null);
    setMicError(null);
    rewardGivenForWordIdRef.current = null;
    onCatActionChange('idle');
    return () => {
      stopMicrophone();
      cancelReadingSpeech();
    };
  }, [lang, difficulty, stopMicrophone, onCatActionChange]);

  const startMicrophoneRef = useRef<() => void>(() => {});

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

      if (result.status === 'correct') {
        onCatActionChange('love');
        if (soundEnabledRef.current) {
          playSuccessFanfare();
        }
        launchConfetti();

        if (rewardGivenForWordIdRef.current !== target.id) {
          rewardGivenForWordIdRef.current = target.id;
          setWordsReadCount((c) => c + 1);
          onAddXp(10);
          onWordCompleted(1, target.word.length, {
            category: 'READING',
            activityType: 'reading',
            completedWord: target.word,
          });
        }

        if (autoListenRef.current && speechSupported && micModeRef.current === 'click') {
          if (autoNextTimeoutRef.current) clearTimeout(autoNextTimeoutRef.current);
          autoNextTimeoutRef.current = setTimeout(() => {
            setEvaluation(null);
            evaluationRef.current = null;
            rewardGivenForWordIdRef.current = null;
            setWordIndex((prev) => (prev + 1) % wordsList.length);
            setTimeout(() => {
              startMicrophoneRef.current();
            }, 250);
          }, 1600);
        }
      } else if (result.status === 'close') {
        onCatActionChange('smart');
        if (soundEnabledRef.current) {
          playCorrectBeep();
        }
      } else {
        onCatActionChange('shake');
        if (soundEnabledRef.current) {
          playErrorTone();
        }
      }
    },
    [onAddXp, onWordCompleted, onCatActionChange, speechSupported, wordsList.length]
  );

  const startMicrophone = useCallback(() => {
    if (!speechSupported) {
      setMicError(
        'Распознавание речи недоступно в этом браузере. Используйте кнопку «Прочитал(а) вслух (проверка с родителем)» ниже.'
      );
      return;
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
        }
      },
    });

    recognitionRef.current = controller;
    controller.start();
  }, [speechSupported, stopMicrophone, onCatActionChange, handleEvaluateTranscripts]);

  startMicrophoneRef.current = startMicrophone;

  const handleToggleMicClick = useCallback(() => {
    if (isListeningRef.current) {
      stopMicrophone();
      onCatActionChange('idle');
    } else {
      startMicrophone();
    }
  }, [stopMicrophone, onCatActionChange, startMicrophone]);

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
    }
    speakReadingText(currentItemRef.current.word, langRef.current);
  }, [stopMicrophone, onCatActionChange]);

  const handleSpeakCatFeedback = useCallback(() => {
    if (isListeningRef.current) {
      stopMicrophone();
      onCatActionChange('idle');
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
  }, [stopMicrophone, onCatActionChange]);

  const handleRetryWord = useCallback(() => {
    stopMicrophone();
    cancelReadingSpeech();
    setEvaluation(null);
    evaluationRef.current = null;
    setMicError(null);
    onCatActionChange('idle');
    if (speechSupported && micModeRef.current === 'click') {
      startMicrophone();
    }
  }, [stopMicrophone, onCatActionChange, speechSupported, startMicrophone]);

  // Global Hotkeys (without Alt):
  // 1 — Speak word, 2 — Speak cat feedback, 3 — Mic (click or walkie-talkie PTT), 4 — Retry word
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
        if (micModeRef.current === 'ptt') {
          handlePttStart();
        } else {
          handleToggleMicClick();
        }
      } else if (isKey4) {
        if (e.repeat) return;
        e.preventDefault();
        handleRetryWord();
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
    stopMicrophoneSoft,
  ]);

  const handleNextWord = () => {
    stopMicrophone();
    cancelReadingSpeech();
    setEvaluation(null);
    evaluationRef.current = null;
    setMicError(null);
    rewardGivenForWordIdRef.current = null;
    onCatActionChange('idle');
    setWordIndex((prev) => (prev + 1) % wordsList.length);
  };

  const handleParentConfirmRead = () => {
    stopMicrophone();
    setMicError(null);
    handleEvaluateTranscripts([currentItem.word]);
  };

  const displayedWordText = showSyllables ? currentItem.syllables : currentItem.word;

  return (
    <div className="w-full flex flex-col gap-4">
      {/* Top Controls Row: Difficulty + Syllables Toggle + Auto-Listen Toggle */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-3 sm:p-4 flex items-center justify-between gap-3 flex-wrap">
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
              onClick={() => setDifficulty(item.id)}
              className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-black transition cursor-pointer whitespace-nowrap ${
                difficulty === item.id
                  ? 'bg-white text-teal-700 shadow-2xs border border-teal-200'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Syllables & Auto-listen Toggles */}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            data-testid="toggle-syllables-btn"
            onClick={() => setShowSyllables((prev) => !prev)}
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
            Прочитано: {wordsReadCount}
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

        {/* Big Emoji */}
        <div
          data-testid="reading-word-emoji"
          className="text-6xl sm:text-7xl mb-3 select-none transition-transform duration-300 hover:scale-110"
        >
          {currentItem.emoji}
        </div>

        {/* Big Target Word / Syllables */}
        <div
          data-testid="reading-target-word"
          className="text-4xl sm:text-6xl font-black tracking-wider text-slate-900 mb-2 select-none"
        >
          {displayedWordText}
        </div>

        {/* Optional English Hint */}
        {lang === 'en' && currentItem.hint && showEnglishHint && (
          <div
            data-testid="reading-word-hint"
            className="text-sm sm:text-base font-bold text-indigo-600 mb-4"
          >
            Перевод: <span className="text-slate-800">{currentItem.hint}</span>
          </div>
        )}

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

        {/* Action Buttons: Listen Word (1) + Microphone (3) + Parent Confirm */}
        <div className="flex items-center justify-center gap-3 flex-wrap mt-3">
          <button
            type="button"
            data-testid="listen-reading-word-btn"
            onClick={handleSpeakWord}
            title="Озвучить текущее слово (клавиша 1)"
            className="flex items-center gap-2 px-4 py-3 rounded-2xl bg-amber-100 hover:bg-amber-200 text-amber-950 font-black text-sm border border-amber-300 transition active:scale-95 cursor-pointer"
          >
            <Volume2 className="w-5 h-5 text-amber-700" />
            <span>🔊 Послушать слово (1)</span>
          </button>

          {micMode === 'ptt' ? (
            <button
              type="button"
              data-testid="reading-mic-btn"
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
              className={`flex items-center gap-2.5 px-6 py-3.5 rounded-2xl font-black text-sm sm:text-base shadow-md transition transform active:scale-95 cursor-pointer touch-none select-none ${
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
              onClick={handleToggleMicClick}
              title="Включить или выключить микрофон чтения (клавиша 3)"
              className={`flex items-center gap-2.5 px-6 py-3.5 rounded-2xl font-black text-sm sm:text-base shadow-md transition transform active:scale-95 cursor-pointer ${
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

          <button
            type="button"
            data-testid="parent-check-word-btn"
            onClick={handleParentConfirmRead}
            className="flex items-center gap-1.5 px-4 py-3 rounded-2xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-black text-xs sm:text-sm border border-emerald-300 transition active:scale-95 cursor-pointer"
            title="Отметить слово как прочитанное вслух вместе с родителем или учителем"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>Прочитал(а) вслух (проверка с родителем)</span>
          </button>
        </div>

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

        {/* Evaluation Result Block */}
        {evaluation && (
          <div
            data-testid="reading-evaluation-card"
            className={`mt-6 w-full max-w-xl rounded-2xl p-4 sm:p-5 border-2 text-left transition-all ${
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
            <div className="flex items-start justify-between gap-3 mb-4">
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

            {/* Retry (4) / Next Word Buttons */}
            <div className="flex items-center justify-end gap-2.5 flex-wrap">
              <button
                type="button"
                data-testid="reading-retry-word-btn"
                onClick={handleRetryWord}
                title="Сбросить попытку и прочитать слово заново (клавиша 4)"
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-800 font-black text-xs border border-slate-300 transition cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Попробовать ещё раз (4)</span>
              </button>

              <button
                type="button"
                data-testid="reading-next-word-btn"
                onClick={handleNextWord}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-black text-xs shadow-2xs transition cursor-pointer"
              >
                <span>Следующее слово</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Quick Next Button even before evaluation */}
        {!evaluation && (
          <div className="mt-5 flex items-center justify-center">
            <button
              type="button"
              data-testid="reading-skip-word-btn"
              onClick={handleNextWord}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold text-xs transition cursor-pointer"
            >
              <span>Пропустить и открыть следующее слово</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
