import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Volume2,
  Mic,
  MicOff,
  ArrowRight,
  CheckCircle2,
  Sparkles,
  RotateCcw,
  Radio,
  Heart,
  BedDouble,
  ShowerHead,
  Brain,
  Fish,
  Dog,
  Briefcase,
  Smile,
  Trees,
  Home,
  Eye,
  MessageSquareHeart,
  X,
} from 'lucide-react';
import {
  ReadingLanguage,
  ReadingWordItem,
  getReadingWordsForCatStage,
  getEnglishWordTranslation,
  CatStageForReading,
} from '../../data/readingData';
import {
  WORD_DATABASE,
  CABINET_CATEGORIES,
  WORD_EMOJIS,
  SPORT_EXERCISES,
  RIDDLES_DATA,
  formatSyllables,
  generateMathProblem,
  isYoungCat,
} from '../../data/words';
import {
  evaluateSpokenWord,
  speakReadingText,
  cancelReadingSpeech,
  createSpeechRecognitionSession,
  SpeechRecognitionController,
  WordEvaluationResult,
} from '../../utils/readingEngine';
import {
  CoopPlayerState,
  CoopGameConfig,
  RoomParticipantRole,
} from '../../utils/mqttCoopRoom';
import {
  playCorrectBeep,
  playErrorTone,
  playSuccessFanfare,
  playMailChime,
  speakRussianText,
} from '../../utils/soundAndEffects';
import { CatAction, CatLevel, CatLetter, PetStats } from '../../types';
import { CatAvatar, getCharacterEnvelopeSrc } from '../CatAvatar';
import type { ReadingMicMode } from './ReadingHubMode';

interface WordReadingGameProps {
  displayLevel?: CatLevel;
  level?: CatLevel;
  xp?: number;
  stats?: PetStats;
  onUpdateStats?: (updater: (prev: PetStats) => PetStats) => void;
  isRewardMode?: boolean;
  onAddRewardSeconds?: (sec: number) => void;
  questAnnounceMessage?: string | null;
  onClearQuestAnnounce?: () => void;
  onUnlockAchievement?: (id: string) => void;
  lang: ReadingLanguage;
  onChangeLang?: (lang: ReadingLanguage) => void;
  micMode?: ReadingMicMode;
  onChangeMicMode?: (mode: ReadingMicMode) => void;
  soundEnabled: boolean;
  speechSupported: boolean;
  isStudyRoomActive?: boolean;
  isFocusMode?: boolean;
  onRequestFocusMode?: (active: boolean) => void;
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

const STAT_PER_WORD = 100 / 8;

const STAGE_DIFFICULTY_LABELS: Record<CatStageForReading, string> = {
  baby: 'Малыш (до 3 букв)',
  kitten: 'Котёнок (4–5 букв)',
  teen: 'Подросток (5–7 букв)',
  adult: 'Путешественник (6–8 букв)',
  grown: 'Взрослый кот (8+ букв)',
  smart: 'Учёный (длинные слова и фразы)',
  master: 'Магистр (фразы из 2 слов)',
  cosmic: 'Император (фразы из 3 слов)',
};

const DEFAULT_STATS: PetStats = {
  hunger: 50,
  sleep: 50,
  clean: 50,
  happiness: 50,
  intelligence: 50,
};

const RU_DIGIT_WORDS: Record<string, string> = {
  '0': 'НОЛЬ',
  '1': 'ОДИН',
  '2': 'ДВА',
  '3': 'ТРИ',
  '4': 'ЧЕТЫРЕ',
  '5': 'ПЯТЬ',
  '6': 'ШЕСТЬ',
  '7': 'СЕМЬ',
  '8': 'ВОСЕМЬ',
  '9': 'ДЕВЯТЬ',
  '10': 'ДЕСЯТЬ',
  '11': 'ОДИННАДЦАТЬ',
  '12': 'ДВЕНАДЦАТЬ',
  '13': 'ТРИНАДЦАТЬ',
  '14': 'ЧЕТЫРНАДЦАТЬ',
  '15': 'ПЯТНАДЦАТЬ',
  '16': 'ШЕСТНАДЦАТЬ',
  '17': 'СЕМНАДЦАТЬ',
  '18': 'ВОСЕМНАДЦАТЬ',
  '19': 'ДЕВЯТНАДЦАТЬ',
  '20': 'ДВАДЦАТЬ',
};

export const WordReadingGame: React.FC<WordReadingGameProps> = ({
  displayLevel = 'kitten',
  stats = DEFAULT_STATS,
  onUpdateStats,
  isRewardMode = false,
  onAddRewardSeconds,
  questAnnounceMessage,
  onClearQuestAnnounce,
  onUnlockAchievement,
  lang,
  onChangeLang,
  micMode = 'click',
  onChangeMicMode,
  soundEnabled,
  speechSupported,
  isStudyRoomActive = false,
  isFocusMode = false,
  isCoopRoomActive = false,
  isCoopHost = false,
  coopPartner = null,
  coopSharedConfig = null,
  onPublishCoopConfig,
  onUpdateCoopSelfProgress,
  roomRole = 'player',
  onAddXp,
  onWordCompleted,
  onCatActionChange,
}) => {
  // Pet & Activity state (mirrors ClassicPetMode)
  const [selectedCategory, setSelectedCategory] = useState<string>('RANDOM');
  const [activeCategory, setActiveCategory] = useState<string>('HUNGER');
  const [currentItem, setCurrentItem] = useState<ReadingWordItem>(() => {
    const initialList = getReadingWordsForCatStage('HUNGER', displayLevel as CatStageForReading, lang);
    return initialList[0] || { id: 'init', word: 'КОТ', syllables: 'КОТ', emoji: '🐱' };
  });

  const [catAction, setCatAction] = useState<CatAction>('idle');
  const [speechBubble, setSpeechBubble] = useState<string>('Читай слово вслух!');
  const [showCustomInput, setShowCustomInput] = useState(false);
  const [customWordInput, setCustomWordInput] = useState('');

  // Special Mini-Activities (Sport / Math / Riddles) via Voice Reading
  const [activeSportExercise, setActiveSportExercise] = useState<{
    phrase: string;
    task: string;
    emoji: string;
  } | null>(null);
  const [activeMathProblem, setActiveMathProblem] = useState<{
    question: string;
    answerWord: string;
    answerNumStr: string;
  } | null>(null);
  const [activeRiddle, setActiveRiddle] = useState<{
    question: string;
    answer: string;
    emoji: string;
  } | null>(null);
  const [riddleHintCount, setRiddleHintCount] = useState<number>(1);

  // Mailbox Letters from Cat (same low-stat check as ClassicPetMode)
  const [pendingLetter, setPendingLetter] = useState<CatLetter | null>(null);
  const [showLetterModal, setShowLetterModal] = useState(false);
  const lastLetterTimeRef = useRef<number>(0);

  // Voice Reading State
  const [showSyllables, setShowSyllables] = useState<boolean>(true);
  const [isPictureRevealed, setIsPictureRevealed] = useState<boolean>(false);
  const [autoListenMode, setAutoListenMode] = useState<boolean>(false);
  const [isListening, setIsListening] = useState<boolean>(false);
  const [evaluation, setEvaluation] = useState<WordEvaluationResult | null>(null);
  const [micError, setMicError] = useState<string | null>(null);
  const [completedCount, setCompletedCount] = useState<number>(0);

  const recognitionRef = useRef<SpeechRecognitionController | null>(null);
  const advanceTimerRef = useRef<number | null>(null);
  const catTimeoutRef = useRef<number | null>(null);
  const speechTimeoutRef = useRef<number | null>(null);
  const autoListenModeRef = useRef<boolean>(false);
  const isAdvancingRef = useRef<boolean>(false);
  const isCompletedWordRef = useRef<boolean>(false);
  const isKey3HeldRef = useRef<boolean>(false);
  const recentWordsRef = useRef<string[]>([]);
  const lastCoopConfigIdRef = useRef<string>('');

  const getStatColor = (val: number) => {
    if (val > 60) return 'bg-emerald-500';
    if (val > 25) return 'bg-amber-400';
    return 'bg-rose-500';
  };

  const updateCatAction = useCallback(
    (action: CatAction, durationMs?: number) => {
      if (catTimeoutRef.current) {
        window.clearTimeout(catTimeoutRef.current);
      }
      setCatAction(action);
      onCatActionChange(action);
      if (durationMs && durationMs > 0) {
        catTimeoutRef.current = window.setTimeout(() => {
          setCatAction('idle');
          onCatActionChange('idle');
        }, durationMs);
      }
    },
    [onCatActionChange]
  );

  const triggerSpeech = useCallback(
    (text: string, duration = 6000, autoVoice = false) => {
      setSpeechBubble(text);
      if (autoVoice && soundEnabled) {
        speakRussianText(text);
      }
      if (speechTimeoutRef.current) {
        window.clearTimeout(speechTimeoutRef.current);
      }
      if (duration > 0) {
        speechTimeoutRef.current = window.setTimeout(() => {
          setSpeechBubble('Читай слово вслух!');
        }, duration);
      }
    },
    [soundEnabled]
  );

  useEffect(() => {
    if (questAnnounceMessage) {
      triggerSpeech(questAnnounceMessage, 6500, true);
      onClearQuestAnnounce?.();
    }
  }, [questAnnounceMessage, onClearQuestAnnounce, triggerSpeech]);

  // Low-stat Mailbox Letter check (mirrors ClassicPetMode)
  useEffect(() => {
    const now = Date.now();
    if (pendingLetter) return;
    if (now - lastLetterTimeRef.current < 60000) return;

    let newLetter: CatLetter | null = null;
    if (stats.hunger <= 12) {
      newLetter = {
        id: 'hunger_letter',
        statType: 'hunger',
        title: 'Хочу кушать! 🍖',
        text: 'Мяу! Мой животик громко урчит, я так проголодался! Пожалуйста, почитай мне слова про вкусную еду!',
        actionText: 'Покормить чтением 🐟',
        categoryToOpen: 'HUNGER',
      };
    } else if (stats.clean <= 12) {
      newLetter = {
        id: 'clean_letter',
        statType: 'clean',
        title: 'Я испачкался! 🚿',
        text: 'Ой-ой! Мои лапки и шёрстка запылились! Давай почитаем слова про купание и чистоту!',
        actionText: 'Помыть котика 🧼',
        categoryToOpen: 'CLEAN',
      };
    } else if (stats.happiness <= 12) {
      newLetter = {
        id: 'happiness_letter',
        statType: 'happiness',
        title: 'Может, поиграем? ⚽',
        text: 'Мурр... Мне немного грустно сидеть одному. Давай весело почитаем слова про игры!',
        actionText: 'Поиграть с котиком 🎾',
        categoryToOpen: 'HAPPINESS',
      };
    } else if (stats.sleep <= 12) {
      newLetter = {
        id: 'sleep_letter',
        statType: 'sleep',
        title: 'Хочу спать... 💤',
        text: 'Зееев... Глазки слипаются. Почитай мне сонные слова, чтобы я сладко вздремнул!',
        actionText: 'Уложить спать 🛏️',
        categoryToOpen: 'SLEEP',
      };
    } else if (stats.intelligence <= 12) {
      newLetter = {
        id: 'intelligence_letter',
        statType: 'intelligence',
        title: 'Хочу учиться! 🧠',
        text: 'Мой кошачий ум хочет новых знаний! Давай почитаем слова про животных или отгадаем загадку!',
        actionText: 'Развивать ум 🎓',
        categoryToOpen: 'ANIMALS',
      };
    }

    if (newLetter) {
      lastLetterTimeRef.current = now;
      setPendingLetter(newLetter);
      if (soundEnabled) {
        playMailChime();
      }
    }
  }, [stats, pendingLetter, soundEnabled]);

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      recognitionRef.current.abort();
      recognitionRef.current = null;
    }
    setIsListening(false);
  }, []);

  const clearTimers = useCallback(() => {
    if (advanceTimerRef.current) {
      window.clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      stopListening();
      clearTimers();
      if (catTimeoutRef.current) window.clearTimeout(catTimeoutRef.current);
      if (speechTimeoutRef.current) window.clearTimeout(speechTimeoutRef.current);
    };
  }, [stopListening, clearTimers]);

  // Pick a word for the active category and current cat age (displayLevel)
  const pickWordForPet = useCallback(
    (category: string, customWord?: string, stageOverride?: CatLevel, langOverride?: ReadingLanguage) => {
      stopListening();
      clearTimers();
      isAdvancingRef.current = false;
      isCompletedWordRef.current = false;
      setEvaluation(null);
      setIsPictureRevealed(false);
      setMicError(null);

      const targetStage = (stageOverride || displayLevel || 'kitten') as CatStageForReading;
      const targetLang = langOverride || lang;

      if (customWord) {
        const cleanCustom = customWord
          .trim()
          .toUpperCase()
          .replace(/[^А-ЯЁA-Z0-9\s-]/g, '')
          .replace(/\s+/g, ' ');
        if (cleanCustom.length > 0) {
          setActiveCategory('CUSTOM');
          setActiveSportExercise(null);
          setActiveMathProblem(null);
          setActiveRiddle(null);
          setCurrentItem({
            id: `custom_${Date.now()}`,
            word: cleanCustom,
            syllables: formatSyllables(cleanCustom) || cleanCustom,
            emoji: WORD_EMOJIS[cleanCustom] || '✍️',
            hint: targetLang === 'en' ? getEnglishWordTranslation(cleanCustom) : undefined,
          });
          setSpeechBubble('Читай своё слово вслух!');
          return;
        }
      }

      let actualCat = category;
      if (category === 'RANDOM') {
        const baseCats = Object.keys(WORD_DATABASE);
        const roll = Math.random();
        if (targetLang === 'ru' && roll < 0.08) {
          actualCat = 'RIDDLE';
        } else if (targetLang === 'ru' && roll < 0.16) {
          actualCat = 'SPORT';
        } else if (targetLang === 'ru' && roll < 0.24) {
          actualCat = 'MATH';
        } else {
          actualCat = baseCats[Math.floor(Math.random() * baseCats.length)];
        }
      }

      setActiveCategory(actualCat);

      if (actualCat === 'RIDDLE' && targetLang === 'ru') {
        setActiveSportExercise(null);
        setActiveMathProblem(null);
        let pool = RIDDLES_DATA;
        if (targetStage === 'baby') {
          pool = RIDDLES_DATA.filter((r) => r.answer.length <= 4);
        } else if (targetStage === 'kitten') {
          pool = RIDDLES_DATA.filter((r) => r.answer.length <= 5);
        } else if (targetStage === 'teen' || targetStage === 'adult') {
          pool = RIDDLES_DATA.filter((r) => r.answer.length >= 4 && r.answer.length <= 7);
        }
        if (pool.length === 0) pool = RIDDLES_DATA;
        const chosen = pool[Math.floor(Math.random() * pool.length)];
        setActiveRiddle({
          question: chosen.question,
          answer: chosen.answer,
          emoji: chosen.emoji || '🧩',
        });
        setRiddleHintCount(1);
        setCurrentItem({
          id: `riddle_${Date.now()}`,
          word: chosen.answer,
          syllables: formatSyllables(chosen.answer) || chosen.answer,
          emoji: chosen.emoji || '🧩',
        });
        triggerSpeech(`Загадка: ${chosen.question}`, 0, true);
        return;
      }
      setActiveRiddle(null);

      if (actualCat === 'SPORT' && targetLang === 'ru') {
        setActiveMathProblem(null);
        const chosen = SPORT_EXERCISES[Math.floor(Math.random() * SPORT_EXERCISES.length)];
        const isYoung = isYoungCat(targetStage as CatLevel);
        const count =
          targetStage === 'cosmic'
            ? Math.floor(Math.random() * 11) + 15
            : isYoung
            ? Math.floor(Math.random() * 6) + 5
            : Math.floor(Math.random() * 8) + 8;
        const sportPhrase = chosen.name.toUpperCase();
        const taskText = `Сделай ${count} ${chosen.genitiveSingular} и прочитай слово вслух!`;
        setActiveSportExercise({
          phrase: sportPhrase,
          task: taskText,
          emoji: chosen.emoji || '🏃',
        });
        setCurrentItem({
          id: `sport_${Date.now()}`,
          word: sportPhrase,
          syllables: formatSyllables(sportPhrase) || sportPhrase,
          emoji: chosen.emoji || '🏃',
        });
        triggerSpeech(taskText, 0, true);
        return;
      }
      setActiveSportExercise(null);

      if (actualCat === 'MATH' && targetLang === 'ru') {
        const problem = generateMathProblem(targetStage as CatLevel);
        const answerNumStr = problem.numericAnswer || String(problem.result);
        const answerWord =
          problem.wordAnswer || RU_DIGIT_WORDS[answerNumStr] || RU_DIGIT_WORDS[problem.answer] || problem.answer;
        setActiveMathProblem({
          question: `${problem.q} = ?`,
          answerWord,
          answerNumStr,
        });
        setCurrentItem({
          id: `math_${Date.now()}`,
          word: answerWord,
          syllables: formatSyllables(answerWord) || answerWord,
          emoji: '🧮',
        });
        const spokenEq = problem.q.replace(/\+/g, 'плюс').replace(/-/g, 'минус');
        triggerSpeech(`Математика: сколько будет ${problem.q}?`, 0, false);
        if (soundEnabled) {
          speakRussianText(`Математика! Сколько будет ${spokenEq}? Скажи ответ вслух!`);
        }
        return;
      }
      setActiveMathProblem(null);

      // Standard or cabinet category scaled by displayLevel
      const candidates = getReadingWordsForCatStage(actualCat, targetStage, targetLang);
      const recent = recentWordsRef.current;
      const available = candidates.filter((c) => !recent.includes(c.word));
      const pool = available.length > 0 ? available : candidates;
      const chosen =
        pool[Math.floor(Math.random() * pool.length)] ||
        candidates[0] || {
          id: 'fallback',
          word: targetLang === 'en' ? 'CAT' : 'КОТ',
          syllables: targetLang === 'en' ? 'CAT' : 'КОТ',
          emoji: '🐱',
          hint: targetLang === 'en' ? 'Кот' : undefined,
        };

      recentWordsRef.current = [...recent.slice(-14), chosen.word];
      setCurrentItem(chosen);
      setSpeechBubble('Читай слово вслух!');
    },
    [displayLevel, lang, stopListening, clearTimers, triggerSpeech, soundEnabled]
  );

  // Whenever displayLevel (cat age) or lang changes, automatically reload a word matching the new complexity!
  const prevStageRef = useRef<CatLevel>(displayLevel);
  const prevLangRef = useRef<ReadingLanguage>(lang);
  useEffect(() => {
    if (prevStageRef.current !== displayLevel || prevLangRef.current !== lang) {
      prevStageRef.current = displayLevel;
      prevLangRef.current = lang;
      pickWordForPet(selectedCategory, undefined, displayLevel, lang);
    }
  }, [displayLevel, lang, selectedCategory, pickWordForPet]);

  // Listen to Teacher/Host remote word sync if in Co-op/Study room
  useEffect(() => {
    if (!isCoopRoomActive || isCoopHost || !coopSharedConfig || coopSharedConfig.mode !== 'reading') {
      return;
    }
    if (coopSharedConfig.configId && coopSharedConfig.configId !== lastCoopConfigIdRef.current) {
      lastCoopConfigIdRef.current = coopSharedConfig.configId;
      if (coopSharedConfig.readingCustomText) {
        pickWordForPet('CUSTOM', coopSharedConfig.readingCustomText);
      }
    }
  }, [isCoopRoomActive, isCoopHost, coopSharedConfig, pickWordForPet]);

  const handleListenWord = useCallback(() => {
    if (!currentItem) return;
    if (activeRiddle) {
      speakReadingText(activeRiddle.question, 'ru');
      return;
    }
    speakReadingText(currentItem.word, lang);
  }, [currentItem, activeRiddle, lang]);

  // Update Pet Stats & trigger animations when a word is read out loud!
  const applyPetCareRewardForCompletedWord = useCallback(
    (completedWord: string) => {
      const cat = activeCategory;

      onUpdateStats?.((prev) => {
        const next = { ...prev };
        if (cat === 'HUNGER') next.hunger = Math.min(100, prev.hunger + STAT_PER_WORD);
        else if (cat === 'SLEEP') next.sleep = Math.min(100, prev.sleep + STAT_PER_WORD);
        else if (cat === 'CLEAN') next.clean = Math.min(100, prev.clean + STAT_PER_WORD);
        else if (cat === 'LOVE' || cat === 'EMOTIONS') {
          next.happiness = Math.min(100, prev.happiness + STAT_PER_WORD);
        } else if (
          cat === 'CUSTOM' ||
          cat === 'PROFESSIONS' ||
          cat === 'COMMUNICATION' ||
          cat === 'MATH' ||
          cat === 'RIDDLE'
        ) {
          next.intelligence = Math.min(100, prev.intelligence + STAT_PER_WORD);
          next.happiness = Math.min(100, prev.happiness + STAT_PER_WORD * 0.4);
        } else if (cat === 'SPORT') {
          next.happiness = Math.min(100, prev.happiness + STAT_PER_WORD);
          next.sleep = Math.min(100, prev.sleep + STAT_PER_WORD * 0.5);
        } else if (cat === 'ANIMALS' || cat === 'NATURE') {
          next.happiness = Math.min(100, prev.happiness + STAT_PER_WORD * 0.7);
          next.intelligence = Math.min(100, prev.intelligence + STAT_PER_WORD * 0.5);
        } else if (cat === 'HOUSE' || cat === 'BODY') {
          next.clean = Math.min(100, prev.clean + STAT_PER_WORD * 0.7);
          next.intelligence = Math.min(100, prev.intelligence + STAT_PER_WORD * 0.5);
        } else {
          next.happiness = Math.min(100, prev.happiness + STAT_PER_WORD * 0.6);
          next.intelligence = Math.min(100, prev.intelligence + STAT_PER_WORD * 0.6);
        }

        if (
          next.hunger >= 95 &&
          next.sleep >= 95 &&
          next.clean >= 95 &&
          next.happiness >= 95 &&
          next.intelligence >= 95
        ) {
          onUnlockAchievement?.('all_stats_100');
        }
        return next;
      });

      // Play category sound & cat animation
      if (cat === 'HUNGER') {
        if (soundEnabled) playCorrectBeep();
        updateCatAction('eating', 2400);
      } else if (cat === 'SLEEP') {
        if (soundEnabled) playCorrectBeep();
        updateCatAction('sleeping', 2400);
      } else if (cat === 'CLEAN') {
        if (soundEnabled) playCorrectBeep();
        updateCatAction('playing', 2400);
      } else if (cat === 'LOVE' || cat === 'EMOTIONS') {
        if (soundEnabled) playSuccessFanfare();
        updateCatAction('love', 2400);
      } else if (cat === 'SPORT') {
        if (soundEnabled) playSuccessFanfare();
        updateCatAction('jump', 2400);
        onUnlockAchievement?.('sport_champ');
      } else if (cat === 'MATH' || cat === 'RIDDLE') {
        if (soundEnabled) playSuccessFanfare();
        updateCatAction('smart', 2400);
        if (cat === 'MATH') onUnlockAchievement?.('math_wizard');
        if (cat === 'RIDDLE') onUnlockAchievement?.('riddle_master');
      } else {
        if (soundEnabled) playSuccessFanfare();
        updateCatAction('love', 2400);
      }

      // XP & Reward Mode seconds
      const isDoubleXp = cat === 'SPORT' || cat === 'MATH' || cat === 'RIDDLE';
      const xpGain = completedWord.length * 10 * (isDoubleXp ? 2 : 1);
      onAddXp(xpGain);

      if (isRewardMode) {
        onAddRewardSeconds?.(isDoubleXp ? 30 : 15);
      }

      const wordsInTarget = completedWord.trim().split(/\s+/).filter(Boolean).length;
      onWordCompleted(wordsInTarget, completedWord.length, {
        category: cat,
        activityType: 'reading_word',
        completedWord,
      });

      const nextCount = completedCount + 1;
      setCompletedCount(nextCount);
      onUpdateCoopSelfProgress?.({
        wordsCompleted: nextCount,
        progressPercent: Math.min(100, nextCount * 10),
      });
    },
    [
      activeCategory,
      onUpdateStats,
      onUnlockAchievement,
      soundEnabled,
      updateCatAction,
      onAddXp,
      isRewardMode,
      onAddRewardSeconds,
      onWordCompleted,
      completedCount,
      onUpdateCoopSelfProgress,
    ]
  );

  const handleNextWord = useCallback(
    (fromAutoAdvance = false) => {
      pickWordForPet(selectedCategory);
      if (fromAutoAdvance && autoListenModeRef.current && speechSupported && micMode === 'click') {
        advanceTimerRef.current = window.setTimeout(() => {
          startVoiceRecognitionRef.current?.();
        }, 220);
      }
    },
    [pickWordForPet, selectedCategory, speechSupported, micMode]
  );

  const startVoiceRecognitionRef = useRef<(() => void) | null>(null);

  const startVoiceRecognition = useCallback(() => {
    if (!currentItem) return;
    setMicError(null);
    cancelReadingSpeech();
    stopListening();

    const processTranscripts = (alternatives: string[], isFinal: boolean) => {
      if (isAdvancingRef.current || isCompletedWordRef.current) return;

      const expandedAlternatives = [...alternatives];
      if (activeMathProblem) {
        if (
          expandedAlternatives.some((alt) =>
            alt.trim().includes(activeMathProblem.answerNumStr)
          )
        ) {
          expandedAlternatives.unshift(activeMathProblem.answerWord);
        }
      }

      const result = evaluateSpokenWord(
        currentItem.word,
        expandedAlternatives,
        lang,
        currentItem.syllables
      );

      if (result.status === 'correct') {
        isCompletedWordRef.current = true;
        isAdvancingRef.current = true;
        setEvaluation(result);
        stopListening();

        if (soundEnabled) {
          playSuccessFanfare();
        }
        triggerSpeech(result.feedback, 5000, false);
        applyPetCareRewardForCompletedWord(currentItem.word);

        clearTimers();
        advanceTimerRef.current = window.setTimeout(() => {
          handleNextWord(true);
        }, 1250);
        return;
      }

      if (isFinal) {
        setEvaluation(result);
        stopListening();

        if (result.status === 'close') {
          if (soundEnabled) playCorrectBeep();
          updateCatAction('talk', 2200);
          triggerSpeech(result.feedback, 5500, false);
        } else {
          if (soundEnabled) playErrorTone();
          updateCatAction('shake', 2000);
          triggerSpeech(result.feedback, 5500, false);
        }

        if (autoListenModeRef.current && micMode === 'click') {
          clearTimers();
          advanceTimerRef.current = window.setTimeout(() => {
            if (!isAdvancingRef.current) {
              startVoiceRecognitionRef.current?.();
            }
          }, 900);
        }
      } else {
        setEvaluation(result);
      }
    };

    const session = createSpeechRecognitionSession({
      lang,
      continuous: false,
      onStart: () => {
        setIsListening(true);
        updateCatAction('smart');
      },
      onInterim: (transcripts) => {
        processTranscripts(transcripts, false);
      },
      onFinal: (transcripts) => {
        processTranscripts(transcripts, true);
      },
      onError: (friendlyMessage, rawCode) => {
        setIsListening(false);
        if (rawCode === 'not-allowed' || rawCode === 'service-not-allowed') {
          autoListenModeRef.current = false;
          setAutoListenMode(false);
        } else if (
          rawCode === 'no-speech' &&
          autoListenModeRef.current &&
          !isAdvancingRef.current &&
          micMode === 'click'
        ) {
          clearTimers();
          advanceTimerRef.current = window.setTimeout(() => {
            startVoiceRecognitionRef.current?.();
          }, 350);
          return;
        }
        updateCatAction('idle');
        setMicError(friendlyMessage);
      },
      onEnd: () => {
        setIsListening(false);
      },
    });

    recognitionRef.current = session;
    session.start();
  }, [
    currentItem,
    stopListening,
    activeMathProblem,
    lang,
    soundEnabled,
    triggerSpeech,
    applyPetCareRewardForCompletedWord,
    clearTimers,
    handleNextWord,
    updateCatAction,
    micMode,
  ]);

  useEffect(() => {
    startVoiceRecognitionRef.current = startVoiceRecognition;
  }, [startVoiceRecognition]);

  const handleToggleListening = useCallback(() => {
    if (isListening) {
      autoListenModeRef.current = false;
      setAutoListenMode(false);
      stopListening();
      updateCatAction('idle');
      return;
    }
    startVoiceRecognition();
  }, [isListening, stopListening, updateCatAction, startVoiceRecognition]);

  const handleToggleAutoListen = useCallback(() => {
    const next = !autoListenModeRef.current;
    autoListenModeRef.current = next;
    setAutoListenMode(next);
    if (next) {
      if (!isListening) {
        startVoiceRecognition();
      }
    } else {
      stopListening();
      updateCatAction('idle');
    }
  }, [isListening, startVoiceRecognition, stopListening, updateCatAction]);

  const handleManualParentPass = useCallback(() => {
    if (!currentItem || isAdvancingRef.current || isCompletedWordRef.current) return;
    isCompletedWordRef.current = true;
    isAdvancingRef.current = true;
    stopListening();
    clearTimers();

    const syntheticEval: WordEvaluationResult = {
      status: 'correct',
      score: 100,
      heard: currentItem.word,
      feedback: `Отлично! Слово «${currentItem.word}» прочитано верно! Мур-мяу! 🐾`,
      charMatches: Array.from(currentItem.word).map((char) => ({
        char,
        matched: true,
      })),
    };
    setEvaluation(syntheticEval);

    if (soundEnabled) {
      playSuccessFanfare();
    }
    triggerSpeech(syntheticEval.feedback, 5000, false);
    applyPetCareRewardForCompletedWord(currentItem.word);

    advanceTimerRef.current = window.setTimeout(() => {
      handleNextWord(true);
    }, 1150);
  }, [
    currentItem,
    stopListening,
    clearTimers,
    soundEnabled,
    triggerSpeech,
    applyPetCareRewardForCompletedWord,
    handleNextWord,
  ]);

  const handleSpeakFeedback = useCallback(() => {
    if (!evaluation) return;
    speakReadingText(evaluation.feedback, 'ru');
  }, [evaluation]);

  const handleSelectCategory = useCallback(
    (catKey: string) => {
      setSelectedCategory(catKey);
      setShowCustomInput(false);
      pickWordForPet(catKey);
    },
    [pickWordForPet]
  );

  // Hotkeys 1..5 / Enter (supporting both Click mode and Walkie-Talkie PTT hold on key 3)
  useEffect(() => {
    const isTypingInInput = (target: EventTarget | null): boolean => {
      if (!target || !(target instanceof HTMLElement)) return false;
      const tag = target.tagName.toLowerCase();
      return tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable;
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (isTypingInInput(e.target)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.code === 'Digit1' || e.code === 'Numpad1') {
        e.preventDefault();
        handleListenWord();
      } else if (e.code === 'Digit2' || e.code === 'Numpad2') {
        e.preventDefault();
        if (evaluation) {
          handleSpeakFeedback();
        } else {
          handleListenWord();
        }
      } else if (e.code === 'Digit3' || e.code === 'Numpad3') {
        e.preventDefault();
        if (e.repeat) return;
        if (!speechSupported) return;

        if (micMode === 'ptt') {
          isKey3HeldRef.current = true;
          if (!isListening) {
            startVoiceRecognition();
          }
        } else {
          handleToggleListening();
        }
      } else if (e.code === 'Digit4' || e.code === 'Numpad4') {
        e.preventDefault();
        stopListening();
        clearTimers();
        isAdvancingRef.current = false;
        isCompletedWordRef.current = false;
        setEvaluation(null);
        setIsPictureRevealed(false);
        setMicError(null);
        updateCatAction('idle');
      } else if (e.code === 'Digit5' || e.code === 'Numpad5' || e.code === 'Enter') {
        e.preventDefault();
        handleNextWord(false);
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Digit3' || e.code === 'Numpad3') {
        if (micMode === 'ptt' && isKey3HeldRef.current) {
          e.preventDefault();
          isKey3HeldRef.current = false;
          if (recognitionRef.current) {
            recognitionRef.current.stop();
          }
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [
    handleListenWord,
    evaluation,
    handleSpeakFeedback,
    speechSupported,
    micMode,
    isListening,
    startVoiceRecognition,
    handleToggleListening,
    stopListening,
    clearTimers,
    updateCatAction,
    handleNextWord,
  ]);

  const englishTranslation =
    lang === 'en'
      ? currentItem.hint || getEnglishWordTranslation(currentItem.word)
      : undefined;

  const isRiddleMasked = Boolean(activeRiddle && evaluation?.status !== 'correct');
  const isWordPictureVisible = Boolean(isPictureRevealed || evaluation?.status === 'correct');
  const displayTargetText = isRiddleMasked
    ? Array.from(currentItem.word)
        .map((ch, idx) => (ch === ' ' ? '  ' : idx < riddleHintCount ? ch : '•'))
        .join(' ')
    : showSyllables
    ? currentItem.syllables
    : currentItem.word;

  const stageLabel =
    STAGE_DIFFICULTY_LABELS[(displayLevel as CatStageForReading) || 'kitten'] ||
    STAGE_DIFFICULTY_LABELS.kitten;

  const isDoubleXp =
    activeCategory === 'SPORT' || activeCategory === 'MATH' || activeCategory === 'RIDDLE';

  return (
    <div
      translate="no"
      data-testid="pet-word-reading-layout"
      className="notranslate w-full max-w-6xl flex flex-col lg:flex-row gap-3 relative"
    >
      {/* Mailbox Drawer / Popup (Opens when child clicks the envelope) */}
      {showLetterModal && pendingLetter && (
        <div
          className="fixed inset-0 bg-black/30 backdrop-blur-[2px] z-50 flex items-center justify-center p-4 animate-fade-in"
          onClick={() => setShowLetterModal(false)}
        >
          <div
            className="bg-gradient-to-br from-amber-50 via-white to-orange-50 rounded-3xl p-6 max-w-md w-full shadow-2xl border-4 border-amber-300 relative text-slate-800"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setShowLetterModal(false)}
              className="absolute top-4 right-4 p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-500 rounded-full transition"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 mb-3">
              <div className="w-12 h-12 bg-amber-400 text-white rounded-2xl flex items-center justify-center text-2xl shadow-md">
                💌
              </div>
              <div>
                <h3 className="text-base font-black text-amber-950">{pendingLetter.title}</h3>
                <span className="text-[11px] text-amber-700 font-bold">
                  Почта от твоего котика
                </span>
              </div>
            </div>

            <div className="bg-white/90 p-4 rounded-2xl border border-amber-100 mb-4 shadow-inner relative">
              <p className="text-sm text-slate-700 leading-relaxed font-medium pr-8">
                {pendingLetter.text}
              </p>
              {soundEnabled && (
                <button
                  type="button"
                  onClick={() => speakRussianText(pendingLetter.text)}
                  className="absolute top-3 right-3 p-1.5 bg-amber-100 hover:bg-amber-200 text-amber-800 rounded-xl transition"
                  title="Прослушать письмо"
                >
                  <Volume2 className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowLetterModal(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl text-xs font-bold transition"
              >
                Позже
              </button>
              <button
                type="button"
                onClick={() => {
                  const catToOpen = pendingLetter.categoryToOpen;
                  setShowLetterModal(false);
                  setPendingLetter(null);
                  handleSelectCategory(catToOpen);
                  if (soundEnabled) playSuccessFanfare();
                }}
                className="px-5 py-2.5 bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white rounded-xl text-xs font-black shadow-lg shadow-orange-200 transition transform hover:scale-105 active:scale-95"
              >
                {pendingLetter.actionText}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Left Sidebar: Cabinet with vocabulary themes (kept visible in Focus Mode too, matching ClassicPetMode) */}
      <div className="hidden lg:flex flex-col gap-2 w-36 min-w-[140px]">
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-2.5 flex flex-col items-center gap-1.5">
          <span className="font-bold uppercase tracking-wide text-black text-sm">
            Шкафчик тем
          </span>

          {CABINET_CATEGORIES.map((cat) => {
            const isSelected = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => handleSelectCategory(cat)}
                className={`w-full py-2 px-1 rounded-xl font-bold flex flex-col items-center text-xs transition border cursor-pointer ${
                  isSelected
                    ? 'bg-amber-100 text-amber-900 border-amber-300 shadow-sm'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {cat === 'ANIMALS' && <Dog className="w-5 h-5 mb-0.5 text-amber-600" />}
                {cat === 'PROFESSIONS' && <Briefcase className="w-5 h-5 mb-0.5 text-blue-600" />}
                {cat === 'EMOTIONS' && <Smile className="w-5 h-5 mb-0.5 text-yellow-600" />}
                {cat === 'NATURE' && <Trees className="w-5 h-5 mb-0.5 text-emerald-600" />}
                {cat === 'HOUSE' && <Home className="w-5 h-5 mb-0.5 text-indigo-600" />}
                {cat === 'BODY' && <Eye className="w-5 h-5 mb-0.5 text-rose-600" />}
                {cat === 'COMMUNICATION' && (
                  <MessageSquareHeart className="w-5 h-5 mb-0.5 text-pink-600" />
                )}
                <span>
                  {cat === 'ANIMALS'
                    ? 'Животные'
                    : cat === 'PROFESSIONS'
                    ? 'Профессии'
                    : cat === 'EMOTIONS'
                    ? 'Эмоции'
                    : cat === 'NATURE'
                    ? 'Природа'
                    : cat === 'HOUSE'
                    ? 'Дом'
                    : cat === 'BODY'
                    ? 'Тело'
                    : 'Общение'}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Pet Playfield */}
      <div className="flex-1 flex flex-col items-center gap-3">
        {/* Co-op Partner Progress Banner */}
        {isCoopRoomActive && coopPartner && !(isStudyRoomActive && roomRole === 'teacher') && (
          <div
            data-testid="word-reading-coop-banner"
            className="w-full bg-indigo-50 border border-indigo-200 rounded-2xl px-3.5 py-2 flex items-center justify-between gap-2 flex-wrap text-xs font-bold text-indigo-950"
          >
            <span className="flex items-center gap-2">
              <span>🐾 Напарник:</span>
              <b className="text-indigo-700">{coopPartner.name}</b>
              <span className="bg-white px-2 py-0.5 rounded-lg border border-indigo-200">
                Прочитано слов: <b>{coopPartner.wordsCompleted || 0}</b>
              </span>
            </span>
            <span className="bg-indigo-600 text-white px-2.5 py-0.5 rounded-lg font-black">
              Ты: {completedCount} слов
            </span>
          </div>
        )}

        {/* Meters Bar (kept visible in Focus Mode too, matching ClassicPetMode) */}
        <div
          data-testid="pet-reading-stats-grid"
          className="w-full bg-white rounded-2xl p-3 shadow-sm border border-slate-200 flex items-center justify-around gap-2 flex-wrap"
        >
          <div className="flex flex-col items-center">
            <span className="text-xs font-bold text-slate-600 flex items-center gap-1 mb-1">
              <Fish className="w-4 h-4 text-orange-500" /> Сытость
            </span>
            <div className="w-16 sm:w-20 h-2 bg-slate-100 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-500 ${getStatColor(stats.hunger)}`}
                style={{ width: `${stats.hunger}%` }}
              />
            </div>
          </div>

          <div className="flex flex-col items-center">
            <span className="text-xs font-bold text-slate-600 flex items-center gap-1 mb-1">
              <Heart className="w-4 h-4 text-rose-500" /> Радость
            </span>
            <div className="w-16 sm:w-20 h-2 bg-slate-100 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-500 ${getStatColor(stats.happiness)}`}
                style={{ width: `${stats.happiness}%` }}
              />
            </div>
          </div>

          <div className="flex flex-col items-center">
            <span className="text-xs font-bold text-slate-600 flex items-center gap-1 mb-1">
              <BedDouble className="w-4 h-4 text-blue-500" /> Бодрость
            </span>
            <div className="w-16 sm:w-20 h-2 bg-slate-100 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-500 ${getStatColor(stats.sleep)}`}
                style={{ width: `${stats.sleep}%` }}
              />
            </div>
          </div>

          <div className="flex flex-col items-center">
            <span className="text-xs font-bold text-slate-600 flex items-center gap-1 mb-1">
              <ShowerHead className="w-4 h-4 text-cyan-500" /> Чистота
            </span>
            <div className="w-16 sm:w-20 h-2 bg-slate-100 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-500 ${getStatColor(stats.clean)}`}
                style={{ width: `${stats.clean}%` }}
              />
            </div>
          </div>

          <div className="flex flex-col items-center">
            <span className="text-xs font-bold text-slate-600 flex items-center gap-1 mb-1">
              <Brain className="w-4 h-4 text-purple-500" /> Ум
            </span>
            <div className="w-16 sm:w-20 h-2 bg-slate-100 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-500 ${getStatColor(stats.intelligence)}`}
                style={{ width: `${stats.intelligence}%` }}
              />
            </div>
          </div>
        </div>

        {/* Center: Cat + Speech Bubble + Cute Envelope Far Right Above Speech Bubble (100% identical to ClassicPetMode) */}
        <div className="w-full flex flex-col md:flex-row items-center justify-center gap-6 my-1 relative">
          {/* Cat Avatar (hideWordEmoji keeps the picture hint hidden until the word is read!) */}
          <div className="relative flex items-center justify-center">
            <CatAvatar
              mood={stats.happiness > 50 ? 'happy' : 'sad'}
              action={catAction}
              stage={displayLevel}
              currentWord={currentItem.word}
              category={activeCategory}
              hideWordEmoji={!isWordPictureVisible || isRiddleMasked}
              emojiOverride={activeRiddle ? activeRiddle.emoji : undefined}
            />
          </div>

          {/* Speech bubble + Mailbox Envelope Above + 3 Quick Action Buttons: Sport, Math, Riddles */}
          <div className="flex items-center gap-2.5">
            <div className="flex flex-col items-end gap-1.5">
              {/* Cute Mailbox Envelope positioned far right, cleanly above the cat's speech bubble */}
              <div data-testid="cat-mailbox-envelope-container" className="z-30 mr-2">
                <button
                  type="button"
                  data-testid="cat-mailbox-envelope-btn"
                  onClick={() => setShowLetterModal(true)}
                  className={`relative p-1.5 rounded-2xl transition transform active:scale-95 shadow-md flex items-center justify-center select-none cursor-pointer ${
                    pendingLetter
                      ? 'bg-amber-100/95 hover:bg-amber-200 text-amber-950 ring-2 ring-amber-300 animate-bounce'
                      : 'bg-white/90 hover:bg-white text-slate-400 border border-slate-200'
                  }`}
                  title={
                    pendingLetter
                      ? 'Есть новое письмо от котика! Нажми прочитать'
                      : 'Почта пуста'
                  }
                >
                  <img
                    data-testid="cat-mailbox-envelope-img"
                    src={getCharacterEnvelopeSrc(displayLevel)}
                    alt="Почта котика"
                    draggable={false}
                    className={`w-10 h-10 object-contain select-none pointer-events-none transition-opacity ${
                      pendingLetter ? 'opacity-100 scale-105' : 'opacity-55 grayscale-[35%]'
                    }`}
                  />
                </button>
              </div>

              <div className="bg-white rounded-3xl p-5 shadow-lg border-2 border-orange-100 max-w-xs relative flex flex-col justify-between min-h-[90px]">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs font-extrabold uppercase text-orange-500 flex items-center gap-1">
                      {activeCategory === 'SPORT'
                        ? '🏃 Спорт!'
                        : activeCategory === 'RIDDLE'
                        ? '🧩 Загадка!'
                        : activeCategory === 'MATH'
                        ? '🧮 Математика!'
                        : 'Мяу!'}
                    </span>
                    {isDoubleXp && (
                      <span className="text-[10px] bg-amber-100 text-amber-900 border border-amber-300 font-black px-2 py-0.5 rounded-full animate-bounce">
                        2x ОПЫТ!
                      </span>
                    )}
                  </div>
                  {soundEnabled && (
                    <button
                      type="button"
                      onClick={() => speakRussianText(speechBubble)}
                      className="p-1 text-slate-400 hover:text-orange-600 rounded-lg transition ml-auto cursor-pointer"
                      title="Озвучить котика (2)"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <p className="text-slate-700 text-sm font-medium leading-snug">{speechBubble}</p>
              </div>
            </div>

            {/* 3 Quick Action Buttons (clean icon-only with tooltips: спорт, математика, загадки) */}
            <div className="flex flex-col gap-2 self-end mb-1">
              <button
                type="button"
                onClick={() => handleSelectCategory('SPORT')}
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-gradient-to-tr from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 text-white flex items-center justify-center text-lg shadow-sm border border-emerald-300 transition-all transform hover:scale-110 active:scale-95 cursor-pointer"
                title="спорт"
              >
                <span>🏃</span>
              </button>

              <button
                type="button"
                onClick={() => handleSelectCategory('MATH')}
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-gradient-to-tr from-purple-500 to-indigo-500 hover:from-purple-600 hover:to-indigo-600 text-white flex items-center justify-center text-lg shadow-sm border border-purple-300 transition-all transform hover:scale-110 active:scale-95 cursor-pointer"
                title="математика"
              >
                <span>🧮</span>
              </button>

              <button
                type="button"
                onClick={() => handleSelectCategory('RIDDLE')}
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-gradient-to-tr from-amber-400 to-orange-400 hover:from-amber-500 hover:to-orange-500 text-white flex items-center justify-center text-lg shadow-sm border border-amber-300 transition-all transform hover:scale-110 active:scale-95 cursor-pointer"
                title="загадки"
              >
                <span>🧩</span>
              </button>
            </div>
          </div>
        </div>

        {/* Reading Arena Card (replaces the typing keyboard while keeping the pet active!) */}
        <div
          data-testid="pet-reading-arena-card"
          className="w-full bg-white rounded-3xl p-4 sm:p-6 shadow-md border-2 border-slate-200 flex flex-col items-center gap-3 relative"
        >
          {/* 1. Special Mini-Activity Prompt Banners (Sport / Math / Riddle) */}
          {activeSportExercise && (
            <div className="w-full bg-gradient-to-r from-emerald-50 via-teal-50 to-emerald-50 border-2 border-emerald-300 rounded-2xl px-4 py-2 text-center shadow-2xs">
              <div className="text-xs font-black text-emerald-800 uppercase tracking-wider">
                💪 Спорт-минутка (2x ОПЫТ!)
              </div>
              <div className="text-sm sm:text-base font-black text-emerald-950">
                {activeSportExercise.emoji} {activeSportExercise.task}
              </div>
            </div>
          )}

          {activeMathProblem && (
            <div className="w-full bg-gradient-to-r from-indigo-50 via-purple-50 to-indigo-50 border-2 border-indigo-300 rounded-2xl px-4 py-2 text-center shadow-2xs">
              <div className="text-xs font-black text-indigo-700 uppercase tracking-wider">
                🧮 Математическая разминка (2x ОПЫТ!)
              </div>
              <div className="text-lg sm:text-2xl font-black text-indigo-950">
                СКОЛЬКО БУДЕТ: <span className="text-purple-700">{activeMathProblem.question}</span> (прочитай ответ вслух)
              </div>
            </div>
          )}

          {activeRiddle && (
            <div className="w-full bg-gradient-to-r from-purple-50 via-fuchsia-50 to-indigo-50 border-2 border-purple-300 rounded-2xl px-4 py-2 text-center shadow-2xs flex flex-col items-center gap-1.5">
              <div className="flex items-center gap-2 flex-wrap justify-center">
                <span className="text-xs font-black text-purple-800 uppercase tracking-wider">
                  🧩 Загадка от котика (2x ОПЫТ!)
                </span>
                <button
                  type="button"
                  onClick={() => speakRussianText(activeRiddle.question)}
                  className="px-2 py-0.5 rounded-full bg-purple-200/80 hover:bg-purple-300 text-purple-950 text-[11px] font-black transition cursor-pointer"
                >
                  🔊 Послушать загадку
                </button>
                {riddleHintCount < activeRiddle.answer.length && (
                  <button
                    type="button"
                    onClick={() =>
                      setRiddleHintCount((c) => Math.min(activeRiddle.answer.length, c + 1))
                    }
                    className="px-2.5 py-0.5 rounded-full bg-amber-300 hover:bg-amber-400 text-amber-950 text-[11px] font-black transition cursor-pointer"
                  >
                    💡 Открыть букву
                  </button>
                )}
              </div>
              <div className="text-sm sm:text-base font-black text-purple-950">
                «{activeRiddle.question}»
              </div>
            </div>
          )}

          {/* 1. Main Reading Word Stage — placed IMMEDIATELY under the cat, with hidden picture hint */}
          <div className="w-full bg-gradient-to-b from-teal-50/70 via-white to-emerald-50/50 border-2 border-teal-200/90 rounded-2xl p-4 sm:p-5 flex flex-col items-center text-center relative shadow-inner">
            <div className="flex items-center justify-center gap-3 sm:gap-4 flex-wrap">
              {isWordPictureVisible ? (
                <span
                  data-testid="word-reading-emoji-revealed"
                  className="text-4xl sm:text-5xl select-none drop-shadow-xs animate-bounce"
                  title="Картинка открыта!"
                >
                  {currentItem.emoji}
                </span>
              ) : (
                <button
                  type="button"
                  data-testid="word-reading-emoji-hidden"
                  onClick={() => setIsPictureRevealed(true)}
                  className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-slate-100 hover:bg-slate-200/80 border-2 border-dashed border-slate-300 flex flex-col items-center justify-center text-slate-400 hover:text-slate-600 transition cursor-pointer select-none shrink-0"
                  title="Картинка скрыта, чтобы не угадывать по подсказке! Откроется после прочтения (или нажми, чтобы открыть)"
                >
                  <span className="text-xl sm:text-2xl leading-none">❓</span>
                  <span className="text-[9px] font-black uppercase tracking-tighter mt-0.5">
                    Скрыто
                  </span>
                </button>
              )}

              <div
                data-testid="word-reading-target"
                className="text-3xl sm:text-5xl font-black tracking-wider text-slate-900 select-all"
              >
                {displayTargetText}
              </div>
            </div>

            {showSyllables && !isRiddleMasked && currentItem.syllables !== currentItem.word && (
              <div className="mt-1 text-xs font-bold text-slate-500">
                Целиком: <b className="text-slate-700">{currentItem.word}</b>
              </div>
            )}

            {/* Russian Translation for English words */}
            {lang === 'en' && englishTranslation && (
              <div
                data-testid="word-reading-en-translation"
                className="mt-2 inline-flex items-center gap-2 px-3.5 py-1 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-950 text-xs sm:text-sm font-black shadow-2xs"
              >
                <span>🇷🇺 Перевод:</span>
                <span className="text-indigo-700">{englishTranslation}</span>
              </div>
            )}
          </div>

          {/* 2. Pet Care Category Buttons Row (Случайный, Еда, Любовь, Сон, Мыть, Игра, Своё) — right below the word, kept in Focus Mode too */}
          <div
            data-testid="pet-reading-category-buttons"
            className="w-full flex flex-wrap justify-center gap-1.5"
          >
            <button
              type="button"
              onClick={() => handleSelectCategory('RANDOM')}
              className={`px-2.5 py-1 rounded-xl font-bold text-xs transition flex items-center gap-1 cursor-pointer ${
                selectedCategory === 'RANDOM'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'bg-white/80 text-slate-700 hover:bg-white border border-slate-200'
              }`}
            >
              <span>🎲</span> Случайный
            </button>
            <button
              type="button"
              onClick={() => handleSelectCategory('HUNGER')}
              className={`px-2.5 py-1 rounded-xl font-bold text-xs transition flex items-center gap-1 cursor-pointer ${
                selectedCategory === 'HUNGER'
                  ? 'bg-orange-500 text-white shadow-xs'
                  : 'bg-white/80 text-slate-700 hover:bg-white border border-slate-200'
              }`}
            >
              <span>🍖</span> Еда
            </button>
            <button
              type="button"
              onClick={() => handleSelectCategory('LOVE')}
              className={`px-2.5 py-1 rounded-xl font-bold text-xs transition flex items-center gap-1 cursor-pointer ${
                selectedCategory === 'LOVE'
                  ? 'bg-rose-500 text-white shadow-xs'
                  : 'bg-white/80 text-slate-700 hover:bg-white border border-slate-200'
              }`}
            >
              <span>❤️</span> Любовь
            </button>
            <button
              type="button"
              onClick={() => handleSelectCategory('SLEEP')}
              className={`px-2.5 py-1 rounded-xl font-bold text-xs transition flex items-center gap-1 cursor-pointer ${
                selectedCategory === 'SLEEP'
                  ? 'bg-indigo-500 text-white shadow-xs'
                  : 'bg-white/80 text-slate-700 hover:bg-white border border-slate-200'
              }`}
            >
              <span>💤</span> Сон
            </button>
            <button
              type="button"
              onClick={() => handleSelectCategory('CLEAN')}
              className={`px-2.5 py-1 rounded-xl font-bold text-xs transition flex items-center gap-1 cursor-pointer ${
                selectedCategory === 'CLEAN'
                  ? 'bg-sky-500 text-white shadow-xs'
                  : 'bg-white/80 text-slate-700 hover:bg-white border border-slate-200'
              }`}
            >
              <span>🚿</span> Мыть
            </button>
            <button
              type="button"
              onClick={() => handleSelectCategory('HAPPINESS')}
              className={`px-2.5 py-1 rounded-xl font-bold text-xs transition flex items-center gap-1 cursor-pointer ${
                selectedCategory === 'HAPPINESS'
                  ? 'bg-amber-500 text-white shadow-xs'
                  : 'bg-white/80 text-slate-700 hover:bg-white border border-slate-200'
              }`}
            >
              <span>⚽</span> Игра
            </button>
            <button
              type="button"
              onClick={() => setShowCustomInput((prev) => !prev)}
              className={`px-2.5 py-1 rounded-xl font-bold text-xs transition flex items-center gap-1 cursor-pointer ${
                selectedCategory === 'CUSTOM' || showCustomInput
                  ? 'bg-purple-600 text-white shadow-xs'
                  : 'bg-white/80 text-slate-700 hover:bg-white border border-slate-200'
              }`}
            >
              <span>✍️</span> Своё
            </button>
          </div>

          {/* Custom Word Input Modal / Inline Form */}
          {showCustomInput && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (customWordInput.trim()) {
                  setSelectedCategory('CUSTOM');
                  pickWordForPet('CUSTOM', customWordInput);
                  if (isCoopRoomActive && isCoopHost) {
                    onPublishCoopConfig?.(
                      {
                        mode: 'reading',
                        readingSubMode: 'words',
                        readingLang: lang,
                        readingCustomText: customWordInput.trim().toUpperCase(),
                      },
                      false
                    );
                  }
                  setShowCustomInput(false);
                }
              }}
              className="w-full max-w-md flex gap-2 bg-purple-50 p-2 rounded-2xl border border-purple-200"
            >
              <input
                type="text"
                value={customWordInput}
                onChange={(e) => setCustomWordInput(e.target.value)}
                placeholder="Введи своё слово или фразу для чтения..."
                maxLength={35}
                className="flex-1 px-3 py-1.5 rounded-xl border border-purple-300 bg-white font-bold text-slate-800 text-xs uppercase focus:outline-none focus:ring-2 focus:ring-purple-500"
                autoFocus
              />
              <button
                type="submit"
                className="bg-purple-600 hover:bg-purple-700 text-white font-black px-4 py-1.5 rounded-xl text-xs transition cursor-pointer"
              >
                ОК
              </button>
            </form>
          )}

          {/* 3. Primary Voice Reading Controls Row */}
          <div className="w-full flex flex-wrap items-center justify-center gap-2">
            {/* 1. Listen to Word */}
            <button
              type="button"
              data-testid="word-reading-listen-btn"
              onClick={handleListenWord}
              className="px-3.5 py-2.5 rounded-2xl bg-amber-100 hover:bg-amber-200 text-amber-950 border border-amber-300 font-black text-xs sm:text-sm flex items-center gap-1.5 transition active:scale-95 cursor-pointer shadow-2xs"
              title="Клавиша 1 — послушать, как произносится слово"
            >
              <Volume2 className="w-4 h-4 text-amber-700 shrink-0" />
              <span>Послушать (1)</span>
            </button>

            {/* 3. Big Microphone Button (Click or Walkie-Talkie PTT Hold) */}
            {speechSupported &&
              (micMode === 'ptt' ? (
                <button
                  type="button"
                  data-testid="word-reading-mic-btn"
                  onMouseDown={() => {
                    if (!isListening) startVoiceRecognition();
                  }}
                  onMouseUp={() => {
                    if (recognitionRef.current) {
                      recognitionRef.current.stop();
                    }
                  }}
                  onMouseLeave={() => {
                    if (isListening && recognitionRef.current) {
                      recognitionRef.current.stop();
                    }
                  }}
                  onTouchStart={(e) => {
                    e.preventDefault();
                    if (!isListening) startVoiceRecognition();
                  }}
                  onTouchEnd={(e) => {
                    e.preventDefault();
                    if (recognitionRef.current) {
                      recognitionRef.current.stop();
                    }
                  }}
                  className={`px-5 py-2.5 rounded-2xl font-black text-xs sm:text-sm flex items-center gap-2 transition active:scale-95 cursor-pointer shadow-md select-none ${
                    isListening
                      ? 'bg-rose-600 hover:bg-rose-700 text-white ring-4 ring-rose-200 animate-pulse'
                      : 'bg-amber-500 hover:bg-amber-600 text-slate-950 border border-amber-600'
                  }`}
                >
                  {isListening ? (
                    <>
                      <MicOff className="w-4 h-4 shrink-0" />
                      <span>Отпусти 3 для проверки...</span>
                    </>
                  ) : (
                    <>
                      <Mic className="w-4 h-4 shrink-0" />
                      <span>📻 Зажми и читай (держи 3)</span>
                    </>
                  )}
                </button>
              ) : (
                <button
                  type="button"
                  data-testid="word-reading-mic-btn"
                  onClick={handleToggleListening}
                  className={`px-5 py-2.5 rounded-2xl font-black text-xs sm:text-sm flex items-center gap-2 transition active:scale-95 cursor-pointer shadow-md ${
                    isListening
                      ? 'bg-rose-600 hover:bg-rose-700 text-white ring-4 ring-rose-200 animate-pulse'
                      : 'bg-teal-600 hover:bg-teal-700 text-white'
                  }`}
                >
                  {isListening ? (
                    <>
                      <MicOff className="w-4 h-4 shrink-0" />
                      <span>Слушаю... (3 — стоп)</span>
                    </>
                  ) : (
                    <>
                      <Mic className="w-4 h-4 shrink-0" />
                      <span>Нажми и читай вслух (3)</span>
                    </>
                  )}
                </button>
              ))}

            {/* 4. Repeat / Reset Attempt */}
            <button
              type="button"
              data-testid="word-reading-repeat-btn"
              onClick={() => {
                stopListening();
                clearTimers();
                isAdvancingRef.current = false;
                isCompletedWordRef.current = false;
                setEvaluation(null);
                setIsPictureRevealed(false);
                setMicError(null);
                updateCatAction('idle');
              }}
              className="px-3 py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-black text-xs sm:text-sm flex items-center gap-1 transition active:scale-95 cursor-pointer"
              title="Клавиша 4 — сбросить попытку и прочитать это слово ещё раз"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Повтор (4)</span>
            </button>

            {/* 5. Next Word */}
            <button
              type="button"
              data-testid="word-reading-next-btn"
              onClick={() => handleNextWord(false)}
              className="px-3.5 py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-black text-xs sm:text-sm flex items-center gap-1 transition active:scale-95 cursor-pointer"
              title="Клавиша 5 или Enter — следующее слово"
            >
              <span>Дальше (5)</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            {/* Manual Parent Pass Button */}
            <button
              type="button"
              data-testid="word-reading-manual-pass-btn"
              onClick={handleManualParentPass}
              className="px-3.5 py-2.5 rounded-2xl bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-300 font-black text-xs flex items-center gap-1.5 transition active:scale-95 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Прочитал(а) вслух (проверка с родителем)</span>
            </button>
          </div>

          {/* Microphone Error Notice */}
          {micError && (
            <div className="w-full bg-amber-50 border border-amber-300 text-amber-950 rounded-2xl px-3.5 py-2 text-xs font-bold text-center">
              {micError}
            </div>
          )}

          {/* Live Voice Recognition Result & Letter-by-Letter Match Card */}
          {evaluation && (
            <div
              data-testid="word-reading-feedback-box"
              className={`w-full rounded-2xl p-3 border-2 transition-all animate-fade-in ${
                evaluation.status === 'correct'
                  ? 'bg-emerald-50/90 border-emerald-300 text-emerald-950'
                  : evaluation.status === 'close'
                  ? 'bg-amber-50/90 border-amber-300 text-amber-950'
                  : 'bg-rose-50/90 border-rose-200 text-rose-950'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2">
                <div className="text-xs sm:text-sm font-black flex items-center gap-2 flex-wrap">
                  <span>
                    {evaluation.status === 'correct'
                      ? '🌟 Умница! Котик покормлен и доволен!'
                      : evaluation.status === 'close'
                      ? '🐾 Почти получилось!'
                      : '💡 Попробуем ещё раз по слогам!'}
                  </span>
                  {evaluation.heard && (
                    <span className="text-xs font-bold bg-white/90 px-2.5 py-0.5 rounded-lg border border-black/10">
                      Котик услышал: <b>«{evaluation.heard}»</b>
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2 self-start sm:self-auto">
                  <span className="text-xs font-black bg-white/90 px-2.5 py-0.5 rounded-lg border border-black/10">
                    Совпадение: {evaluation.score}%
                  </span>
                  <button
                    type="button"
                    data-testid="word-reading-feedback-tts-btn"
                    onClick={handleSpeakFeedback}
                    className="px-2.5 py-0.5 rounded-lg bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-xs font-black flex items-center gap-1 cursor-pointer shadow-2xs"
                    title="Клавиша 2 — озвучить подсказку котика"
                  >
                    <Volume2 className="w-3.5 h-3.5 text-teal-700" />
                    <span>Озвучить (2)</span>
                  </button>
                </div>
              </div>

              {/* Per-Letter Highlight Row */}
              <div className="flex flex-wrap items-center justify-center gap-1 my-1.5 bg-white/80 rounded-xl p-2 border border-black/5">
                {evaluation.charMatches.map((item, idx) => (
                  <span
                    key={`${item.char}-${idx}`}
                    className={`inline-flex items-center justify-center min-w-[1.6rem] h-7 px-1.5 rounded-lg text-sm font-black border ${
                      item.matched
                        ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                        : 'bg-amber-100 text-amber-900 border-amber-300'
                    }`}
                  >
                    {item.char}
                  </span>
                ))}
              </div>

              <p className="text-xs font-bold leading-relaxed text-center">{evaluation.feedback}</p>
            </div>
          )}

          {/* 4. Bottom Reading Controls Bar inside Arena (swapped to the bottom per user screenshot) */}
          {!isFocusMode && (
            <div
              data-testid="word-reading-top-controls"
              className="w-full flex items-center justify-between gap-2 flex-wrap pt-2 border-t border-slate-100"
            >
              {/* Left: Cat Age Progression Badge + Words Read Counter */}
              <div className="flex items-center gap-1.5 flex-wrap">
                <span
                  data-testid="pet-reading-stage-badge"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-teal-50 text-teal-900 border border-teal-200 text-xs font-black"
                  title="Сложность слов автоматически растёт вместе с уровнем твоего котика!"
                >
                  <span>🐾</span>
                  <span>{stageLabel}</span>
                </span>
                <span className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-800 border border-emerald-200 px-2.5 py-1 rounded-xl text-xs font-black">
                  <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Прочитано: {completedCount}</span>
                </span>
              </div>

              {/* Right: Walkie-Talkie / Click Mic Mode + Syllables + Auto-Listen + RU/EN */}
              <div className="flex items-center gap-1.5 flex-wrap">
                {/* Microphone Mode Switcher: Click vs Walkie-Talkie (Рация) */}
                <div
                  data-testid="reading-mic-mode-switcher"
                  className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl"
                >
                  <button
                    type="button"
                    data-testid="reading-mic-mode-click"
                    onClick={() => onChangeMicMode?.('click')}
                    title="Клик (3): нажми 3 — микрофон слушает, нажми ещё раз — выключается"
                    className={`px-2 py-1 rounded-lg text-xs font-black transition cursor-pointer whitespace-nowrap ${
                      micMode === 'click'
                        ? 'bg-white text-teal-800 shadow-2xs border border-teal-200'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    🎙️ Клик (3)
                  </button>
                  <button
                    type="button"
                    data-testid="reading-mic-mode-ptt"
                    onClick={() => onChangeMicMode?.('ptt')}
                    title="Рация: пока держишь клавишу 3 (или кнопку микрофона) — котик слушает"
                    className={`px-2 py-1 rounded-lg text-xs font-black transition cursor-pointer whitespace-nowrap ${
                      micMode === 'ptt'
                        ? 'bg-amber-100 text-amber-950 shadow-2xs border border-amber-400'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    📻 Рация (держи 3)
                  </button>
                </div>

                {/* Syllables Toggle */}
                <button
                  type="button"
                  data-testid="word-reading-syllables-toggle"
                  onClick={() => setShowSyllables((prev) => !prev)}
                  className={`px-2.5 py-1 rounded-xl text-xs font-black border transition cursor-pointer ${
                    showSyllables
                      ? 'bg-teal-50 text-teal-900 border-teal-300'
                      : 'bg-slate-100 text-slate-600 border-slate-200'
                  }`}
                >
                  {showSyllables ? '✓ По слогам' : 'Целиком'}
                </button>

                {/* Auto-listen Toggle */}
                {speechSupported && micMode === 'click' && (
                  <button
                    type="button"
                    data-testid="word-reading-auto-listen-toggle"
                    onClick={handleToggleAutoListen}
                    className={`px-2.5 py-1 rounded-xl text-xs font-black border transition cursor-pointer flex items-center gap-1 ${
                      autoListenMode
                        ? 'bg-rose-600 text-white border-rose-700 shadow-xs'
                        : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-teal-50'
                    }`}
                  >
                    <Radio className={`w-3.5 h-3.5 ${autoListenMode ? 'animate-spin' : ''}`} />
                    <span>{autoListenMode ? 'Авто: ВКЛ' : 'Авто-микрофон'}</span>
                  </button>
                )}

                {/* Language Switcher (RU / EN) */}
                <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
                  <button
                    type="button"
                    data-testid="reading-lang-ru"
                    onClick={() => onChangeLang?.('ru')}
                    className={`px-2 py-1 rounded-lg text-xs font-black transition cursor-pointer ${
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
                    onClick={() => onChangeLang?.('en')}
                    className={`px-2 py-1 rounded-lg text-xs font-black transition cursor-pointer ${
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
        </div>
      </div>
    </div>
  );
};
