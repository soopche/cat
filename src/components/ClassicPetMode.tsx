import React, { useState, useEffect, useRef, useCallback } from 'react';
import { 
  Heart, 
  BedDouble, 
  Dribbble, 
  ShowerHead, 
  Brain, 
  Fish, 
  Volume2, 
  ArrowRight, 
  Mic, 
  Square, 
  PenTool, 
  Dog, 
  Briefcase, 
  Smile, 
  Trees, 
  Home, 
  Eye, 
  Calculator,
  Mail,
  X,
  Sparkles,
  MessageSquareHeart,
  VolumeX,
  RotateCcw
} from 'lucide-react';
import { 
  WORD_DATABASE, 
  CATEGORY_ORDER, 
  CABINET_CATEGORIES, 
  BRAIN_CATEGORIES, 
  generateMathProblem, 
  MOTIVATIONS, 
  formatSyllables,
  RIDDLES_DATA,
  RiddleItem,
  pickNextNonRepeatingRiddle,
  SPORT_EXERCISES,
  SportExercise,
  getSportExerciseGrammar,
  isYoungCat,
  countWordsInPhrase
} from '../data/words';
import { CatAvatar, getCharacterEnvelopeSrc } from './CatAvatar';
import { VirtualKeyboard } from './VirtualKeyboard';
import { PetStats, CatLevel, CatAction, CatLetter } from '../types';
import {
  CoopGameConfig,
  CoopPlayerState,
  PetActivityType,
  PetDictationFormat,
  RoomParticipantRole,
} from '../utils/mqttCoopRoom';
import { createPetSyncNonce, shouldApplyPartnerPetMirror } from '../utils/studyPetSync';
import { 
  playCorrectBeep, 
  playErrorTone, 
  playSuccessFanfare, 
  playMailChime,
  playCustomOrSpeech, 
  speakRussianText,
  saveAudioBlob,
  playCatMeow,
  playCatPurr,
  stopCatPurr,
  preloadCatPurrAudio,
  resolveCompletionCatAudio
} from '../utils/soundAndEffects';
import {
  evaluateFreeDictation,
  calculateDictationXpReward,
  buildGuidedDictationPraise,
  DictationEvaluationResult
} from '../utils/dictationEvaluator';

interface ClassicPetModeProps {
  stats: PetStats;
  onUpdateStats: (updater: (prev: PetStats) => PetStats) => void;
  xp: number;
  level: CatLevel;
  displayLevel: CatLevel;
  onAddXp: (amount: number) => void;
  wordsTypedCount: number;
  onIncrementWordsCount: () => void;
  soundEnabled: boolean;
  kbScale: number;
  onSetKbScale: (s: number) => void;
  isMobileMode: boolean;
  onToggleMobileMode: () => void;
  isRewardMode: boolean;
  onAddRewardSeconds: (seconds: number) => void;
  rewardSeconds: number;
  sessionWordCount: number;
  onIncrementSessionWordCount: () => void;
  onWordCompleted?: (wordsCount?: number, charLength?: number, meta?: { category?: string; activityType?: string; completedWord?: string; isPerfect?: boolean }) => void;
  questAnnounceMessage?: string | null;
  onClearQuestAnnounce?: () => void;
  onUnlockAchievement?: (id: string) => void;
  isStudyRoomActive?: boolean;
  roomRole?: RoomParticipantRole;
  coopPartner?: CoopPlayerState | null;
  coopSharedConfig?: CoopGameConfig | null;
  onPublishCoopConfig?: (partialConfig: Partial<CoopGameConfig>, startRound?: boolean) => void;
  onUpdateCoopSelfProgress?: (patch: Partial<CoopPlayerState>) => void;
  onDictationFormatChange?: (format: PetDictationFormat) => void;
}

export const ClassicPetMode: React.FC<ClassicPetModeProps> = ({
  stats,
  onUpdateStats,
  xp,
  level,
  displayLevel,
  onAddXp,
  wordsTypedCount,
  onIncrementWordsCount,
  soundEnabled,
  kbScale,
  onSetKbScale,
  isMobileMode,
  onToggleMobileMode,
  isRewardMode,
  onAddRewardSeconds,
  rewardSeconds,
  sessionWordCount,
  onIncrementSessionWordCount,
  onWordCompleted,
  questAnnounceMessage,
  onClearQuestAnnounce,
  onUnlockAchievement,
  isStudyRoomActive = false,
  roomRole = 'player',
  coopPartner = null,
  coopSharedConfig = null,
  onPublishCoopConfig,
  onUpdateCoopSelfProgress,
  onDictationFormatChange
}) => {
  const isStudyTeacher = Boolean(isStudyRoomActive && roomRole === 'teacher');
  const isStudyStudent = Boolean(isStudyRoomActive && roomRole === 'student');
  const isMirroringStudent = Boolean(isStudyTeacher && coopPartner && coopPartner.mode === 'classic_pet');
  const displayedStats: PetStats =
    isMirroringStudent && coopPartner?.petStats ? coopPartner.petStats : stats;
  const lastTeacherCommandAtRef = useRef<number>(0);
  const lastAppliedPetSyncNonceRef = useRef<string | null>(null);
  const suppressTeacherPublishRef = useRef<boolean>(false);
  const [currentWord, setCurrentWord] = useState<string>('');
  const [currentCategory, setCurrentCategory] = useState<string>('COMMANDS');
  const [currentCategoryIndex, setCurrentCategoryIndex] = useState<number>(0);
  const [isRandomMode, setIsRandomMode] = useState<boolean>(true);
  const [randomWordCounter, setRandomWordCounter] = useState<number>(0);
  const [typedChars, setTypedChars] = useState<string>('');
  const [catAction, setCatAction] = useState<CatAction>('idle');
  const [hintKey, setHintKey] = useState<string | null>(null);
  const [hintTimerResetTick, setHintTimerResetTick] = useState<number>(0);
  const [message, setMessage] = useState<string>("Напечатай слово, чтобы позаботиться о котике!");
  const [showCustomInput, setShowCustomInput] = useState<boolean>(false);
  const [customInputValue, setCustomInputValue] = useState<string>('');
  const [waitingForConfirmation, setWaitingForConfirmation] = useState<boolean>(false);
  const [isQuizMode, setIsQuizMode] = useState<boolean>(false);
  const [isRecording, setIsRecording] = useState<boolean>(false);

  // Activities: Standard, Riddle, Math, Sport, Dictation Guided (blind stars), Dictation Free (free writing + error check)
  const [activityType, setActivityType] = useState<'standard' | 'riddle' | 'math' | 'sport' | 'dictation_guided' | 'dictation_free'>('standard');
  const [dictationFormat, setDictationFormat] = useState<'off' | 'guided' | 'free'>('off');
  const dictationFormatRef = useRef<'off' | 'guided' | 'free'>('off');
  const [dictationRevealedCount, setDictationRevealedCount] = useState<number>(0);
  const consecutiveMissesRef = useRef<number>(0);
  const dictationHintsUsedRef = useRef<number>(0);
  const [freeDictationText, setFreeDictationText] = useState<string>('');
  const freeDictationTextRef = useRef<string>('');
  freeDictationTextRef.current = freeDictationText;
  const [freeDictationResult, setFreeDictationResult] = useState<DictationEvaluationResult | null>(null);
  const freeDictationRewardedRef = useRef<boolean>(false);
  const [isDoubleXp, setIsDoubleXp] = useState<boolean>(false);
  const [activeRiddle, setActiveRiddle] = useState<RiddleItem | null>(null);
  const [riddleHintCount, setRiddleHintCount] = useState<number>(1);
  const [activeSportExercise, setActiveSportExercise] = useState<{
    name: string;
    count: number;
    text: string;
    exercise: SportExercise;
  } | null>(null);

  // Mailbox & Cat Letters: non-intrusive envelope by the cat, rate-limited to max once every 60s
  const [pendingLetter, setPendingLetter] = useState<CatLetter | null>(null);
  const [isMailboxOpen, setIsMailboxOpen] = useState<boolean>(false);
  const lastLetterTimeRef = useRef<number>(0);

  const wordStartTimeRef = useRef<number>(Date.now());
  const wordHadErrorRef = useRef<boolean>(false);
  const currentWordRef = useRef<string>('');
  currentWordRef.current = currentWord;
  const typedCharsRef = useRef<string>('');
  typedCharsRef.current = typedChars;
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const customInputRef = useRef<HTMLInputElement | null>(null);
  const petReactionTimerRef = useRef<number | null>(null);
  const catMeowTimerRef = useRef<number | null>(null);
  const dictationSpeechTimerRef = useRef<number | null>(null);
  const perfectDictationStreakRef = useRef<number>(0);
  const freeFeedbackCounterRef = useRef<number>(Math.floor(Math.random() * 11));
  const guidedPraiseCounterRef = useRef<number>(Math.floor(Math.random() * 8));
  const lastMotivationIdxRef = useRef<number>(-1);
  const [petReactionKey, setPetReactionKey] = useState<number>(0);
  const [petReactionText, setPetReactionText] = useState<string>('Мур-мяу! 💛');

  const clearDictationSpeechTimer = useCallback(() => {
    if (dictationSpeechTimerRef.current !== null) {
      window.clearTimeout(dictationSpeechTimerRef.current);
      dictationSpeechTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!soundEnabled) {
      stopCatPurr();
      clearDictationSpeechTimer();
    }
  }, [soundEnabled, clearDictationSpeechTimer]);

  useEffect(() => {
    const primeAudio = () => {
      preloadCatPurrAudio();
    };
    window.addEventListener('pointerdown', primeAudio, { once: true });
    window.addEventListener('keydown', primeAudio, { once: true });
    return () => {
      window.removeEventListener('pointerdown', primeAudio);
      window.removeEventListener('keydown', primeAudio);
      stopCatPurr();
      if (petReactionTimerRef.current !== null) {
        window.clearTimeout(petReactionTimerRef.current);
      }
      if (catMeowTimerRef.current !== null) {
        window.clearTimeout(catMeowTimerRef.current);
      }
      if (dictationSpeechTimerRef.current !== null) {
        window.clearTimeout(dictationSpeechTimerRef.current);
      }
    };
  }, []);

  const handlePetCatClick = useCallback(() => {
    const reactions = ['Мур-мяу! 💛', 'Мяу~ 🐾', 'Муррр! 💕', 'Мяу-мяу! ✨'];
    const chosenReaction = reactions[Math.floor(Math.random() * reactions.length)];
    setPetReactionText(chosenReaction);
    setPetReactionKey((prev) => prev + 1);

    if (soundEnabled) {
      const petVariants = ['pet', 'love', 'chat'] as const;
      const chosenMeow = petVariants[Math.floor(Math.random() * petVariants.length)];
      playCatMeow(chosenMeow, displayLevel);
      playCatPurr({ durationMs: 2600, peakVolume: 0.68, mood: 'any', stage: displayLevel });
    }

    setCatAction('love');
    if (petReactionTimerRef.current !== null) {
      window.clearTimeout(petReactionTimerRef.current);
    }
    petReactionTimerRef.current = window.setTimeout(() => {
      setPetReactionKey(0);
      setCatAction((prev) => (prev === 'love' ? 'idle' : prev));
    }, 1900);
  }, [soundEnabled, displayLevel]);

  useEffect(() => {
    if (!showCustomInput) return;
    customInputRef.current?.focus();
    const rafId = window.requestAnimationFrame(() => {
      customInputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [showCustomInput]);

  const publishTeacherPetCommand = useCallback(
    (payload: Partial<CoopGameConfig>) => {
      if (!isStudyTeacher || !onPublishCoopConfig || suppressTeacherPublishRef.current) return;
      const nonce = createPetSyncNonce('tpet');
      lastAppliedPetSyncNonceRef.current = nonce;
      lastTeacherCommandAtRef.current = Date.now();
      onPublishCoopConfig(
        {
          mode: 'classic_pet',
          petDisplayLevel: displayLevel,
          ...payload,
          petSyncNonce: nonce,
        },
        false
      );
    },
    [isStudyTeacher, onPublishCoopConfig, displayLevel]
  );

  // Keep parent StudyBar aware of active dictation format
  useEffect(() => {
    onDictationFormatChange?.(dictationFormat);
  }, [dictationFormat, onDictationFormatChange]);

  // Pick word logic - filters word difficulty strictly by cat appearance (displayLevel)
  const pickWord = useCallback((
    category: string,
    customWord: string | null = null,
    overrideDictationFormat?: 'off' | 'guided' | 'free',
    options?: { skipPublish?: boolean; forceRandomMode?: boolean }
  ) => {
    const effectiveDictation = overrideDictationFormat ?? dictationFormatRef.current;
    let nextWord = '';
    if (customWord) {
      nextWord = customWord.toUpperCase().trim().replace(/\s+/g, ' ');
      setCurrentCategory('CUSTOM');
    } else {
      const safeCategory = WORD_DATABASE[category] ? category : 'COMMANDS';
      const allWords = WORD_DATABASE[safeCategory] || WORD_DATABASE['COMMANDS'];
      const getWordCount = (s: string) => s.trim().split(/\s+/).length;
      
      let filtered: string[] = [];

      if (displayLevel === 'baby') {
        // Малыш: строго 1 слово, БЕЗ пробелов, до 3 букв
        const words3 = allWords.filter(w => !w.includes(' ') && w.length <= 3);
        if (words3.length >= 3) {
          filtered = words3;
        } else {
          filtered = allWords.filter(w => !w.includes(' ') && w.length <= 4);
        }
      } else if (displayLevel === 'kitten') {
        // Котёнок: строго 1 слово, БЕЗ пробелов, 4-5 букв
        const words45 = allWords.filter(w => !w.includes(' ') && w.length >= 4 && w.length <= 5);
        if (words45.length >= 3) {
          filtered = words45;
        } else {
          filtered = allWords.filter(w => !w.includes(' ') && w.length <= 6);
        }
      } else if (displayLevel === 'teen') {
        // Подросток: строго 1 слово, БЕЗ пробелов, 5-7 букв
        const words57 = allWords.filter(w => !w.includes(' ') && w.length >= 5 && w.length <= 7);
        if (words57.length >= 3) {
          filtered = words57;
        } else {
          filtered = allWords.filter(w => !w.includes(' ') && w.length >= 4 && w.length <= 8);
        }
      } else if (displayLevel === 'adult') {
        // Кот-путешественник: строго 1 слово, БЕЗ пробелов, 6-8 букв
        const words68 = allWords.filter(w => !w.includes(' ') && w.length >= 6 && w.length <= 8);
        if (words68.length >= 3) {
          filtered = words68;
        } else {
          filtered = allWords.filter(w => !w.includes(' ') && w.length >= 5 && w.length <= 9);
        }
      } else if (displayLevel === 'grown') {
        // Взрослый кот: строго 1 слово, БЕЗ пробелов, 8-12 букв
        const words812 = allWords.filter(w => !w.includes(' ') && w.length >= 8);
        if (words812.length >= 3) {
          filtered = words812;
        } else {
          filtered = allWords.filter(w => !w.includes(' ') && w.length >= 6);
        }
      } else if (displayLevel === 'smart') {
        // Учёный профессор: длинные слова (8+ букв) или простые короткие фразы из 2 слов
        const wordsSmart = allWords.filter(
          w => (!w.includes(' ') && w.length >= 8) || (getWordCount(w) === 2 && w.length <= 15)
        );
        if (wordsSmart.length >= 3) {
          filtered = wordsSmart;
        } else {
          filtered = allWords.filter(w => getWordCount(w) <= 2 && w.length >= 6);
        }
      } else if (displayLevel === 'master') {
        // Великий Магистр: фразы из 2 слов
        const wordsMaster = allWords.filter(w => getWordCount(w) === 2);
        if (wordsMaster.length >= 3) {
          filtered = wordsMaster;
        } else {
          filtered = allWords.filter(w => w.includes(' '));
        }
      } else {
        // Космический Император ('cosmic'): новая сложность — связные фразы из 3 слов!
        const wordsCosmic = allWords.filter(w => getWordCount(w) === 3);
        if (wordsCosmic.length >= 3) {
          filtered = wordsCosmic;
        } else {
          filtered = allWords.filter(w => getWordCount(w) >= 2);
        }
      }

      // Защита: для baby, kitten, teen, adult, grown никогда не допускать пробелов
      if (filtered.length === 0) {
        if (
          displayLevel === 'baby' ||
          displayLevel === 'kitten' ||
          displayLevel === 'teen' ||
          displayLevel === 'adult' ||
          displayLevel === 'grown'
        ) {
          filtered = allWords.filter(w => !w.includes(' '));
        } else {
          filtered = allWords;
        }
      }

      const nonRepeating =
        filtered.length > 1 && currentWordRef.current
          ? filtered.filter(w => w !== currentWordRef.current)
          : filtered;
      const pool = nonRepeating.length > 0 ? nonRepeating : filtered;
      nextWord = pool[Math.floor(Math.random() * pool.length)] || allWords[0];
      setCurrentCategory(WORD_DATABASE[category] ? category : 'COMMANDS');
    }

    clearDictationSpeechTimer();

    const nextActivity: 'standard' | 'dictation_guided' | 'dictation_free' =
      effectiveDictation === 'guided'
        ? 'dictation_guided'
        : effectiveDictation === 'free'
        ? 'dictation_free'
        : 'standard';

    setActivityType(nextActivity);
    setIsDoubleXp(false);
    setActiveRiddle(null);
    setRiddleHintCount(1);
    setActiveSportExercise(null);
    setDictationRevealedCount(0);
    consecutiveMissesRef.current = 0;
    dictationHintsUsedRef.current = 0;
    freeDictationTextRef.current = '';
    setFreeDictationText('');
    setFreeDictationResult(null);
    freeDictationRewardedRef.current = false;
    currentWordRef.current = nextWord;
    setCurrentWord(nextWord);
    typedCharsRef.current = '';
    setTypedChars('');
    setHintKey(null);
    setHintTimerResetTick(t => t + 1);
    wordStartTimeRef.current = Date.now();
    wordHadErrorRef.current = false;
    const effectiveCat = customWord ? 'CUSTOM' : category;
    if (nextActivity !== 'standard') {
      setCatAction('smart');
    } else if (effectiveCat === 'HAPPINESS') {
      setCatAction('playing');
    } else if (effectiveCat === 'COMMUNICATION') {
      setCatAction('talk');
    } else {
      setCatAction('idle');
    }
    setIsQuizMode(false);
    setWaitingForConfirmation(false);

    let nextMessage = "Печатай слово!";
    if (nextActivity === 'dictation_guided') {
      nextMessage = "Диктант на слух! Послушай фразу и напечатай по буквам 🎧";
      setMessage(nextMessage);
      if (catMeowTimerRef.current !== null) {
        window.clearTimeout(catMeowTimerRef.current);
        catMeowTimerRef.current = null;
      }
      stopCatPurr();
      if (soundEnabled && nextWord && !isMirroringStudent) {
        playCustomOrSpeech(nextWord);
      }
    } else if (nextActivity === 'dictation_free') {
      nextMessage = "Свободный диктант! Послушай, напиши как слышишь и нажми Enter 📝";
      setMessage(nextMessage);
      if (catMeowTimerRef.current !== null) {
        window.clearTimeout(catMeowTimerRef.current);
        catMeowTimerRef.current = null;
      }
      stopCatPurr();
      if (soundEnabled && nextWord && !isMirroringStudent) {
        playCustomOrSpeech(nextWord);
      }
    } else {
      setMessage(nextMessage);
    }

    if (!options?.skipPublish) {
      publishTeacherPetCommand({
        petActivityType: nextActivity,
        petDictationFormat: effectiveDictation,
        petCategory: customWord ? 'CUSTOM' : (WORD_DATABASE[category] ? category : 'COMMANDS'),
        petIsRandomMode: options?.forceRandomMode ?? isRandomMode,
        petCurrentWord: nextWord,
        petMessage: nextMessage,
        petRiddleHintCount: 1,
        petDictationRevealedCount: 0,
        petIsDoubleXp: false,
      });
    }
  }, [displayLevel, soundEnabled, clearDictationSpeechTimer, isMirroringStudent, publishTeacherPetCommand, isRandomMode]);

  // Смена облика/роста котика (включая ручной выбор в гардеробе): мгновенно адаптируем слово под выбранный возраст!
  const prevDisplayLevelRef = useRef(displayLevel);
  const prevLevelRef = useRef(level);
  useEffect(() => {
    if (prevDisplayLevelRef.current !== displayLevel || prevLevelRef.current !== level) {
      prevDisplayLevelRef.current = displayLevel;
      prevLevelRef.current = level;
      setRandomWordCounter(0);
      // In Study Mode: Teacher stage changes are handled cleanly by the StudyBar sync effect (so joining a Student never overwrites their word),
      // and Student stage changes that arrive with an exact Teacher word must keep that exact word.
      if (isStudyTeacher || (isStudyStudent && Boolean(coopSharedConfig?.petCurrentWord))) {
        return;
      }
      if (currentCategory && currentCategory !== 'CUSTOM') {
        pickWord(currentCategory, null, undefined, { skipPublish: isStudyStudent });
      }
    }
  }, [displayLevel, level, currentCategory, pickWord, isStudyTeacher, isStudyStudent, coopSharedConfig?.petCurrentWord]);

  // Dedicated selection helpers ensuring clean state and counter reset
  const selectRandomMode = useCallback(() => {
    setIsRandomMode(true);
    setRandomWordCounter(0);
    setActiveRiddle(null);
    setActiveSportExercise(null);
    setIsDoubleXp(false);
    setIsQuizMode(false);
    setWaitingForConfirmation(false);
    const nextCat = CATEGORY_ORDER[Math.floor(Math.random() * CATEGORY_ORDER.length)];
    pickWord(nextCat, null, undefined, { forceRandomMode: true });
  }, [pickWord]);

  const selectSingleCategory = useCallback((cat: string) => {
    setIsRandomMode(false);
    setRandomWordCounter(0);
    setActiveRiddle(null);
    setActiveSportExercise(null);
    setIsDoubleXp(false);
    setIsQuizMode(false);
    setWaitingForConfirmation(false);
    pickWord(cat, null, undefined, { forceRandomMode: false });
  }, [pickWord]);

  const startDictationMode = useCallback((format: 'guided' | 'free') => {
    clearDictationSpeechTimer();
    dictationFormatRef.current = format;
    setDictationFormat(format);
    if (isRandomMode) {
      const nextIndex = (currentCategoryIndex + 1) % CATEGORY_ORDER.length;
      setCurrentCategoryIndex(nextIndex);
      pickWord(CATEGORY_ORDER[nextIndex], null, format);
    } else {
      const validCat = WORD_DATABASE[currentCategory]
        ? currentCategory
        : CATEGORY_ORDER[currentCategoryIndex] || 'COMMANDS';
      pickWord(validCat, null, format);
    }
  }, [isRandomMode, currentCategory, currentCategoryIndex, pickWord, clearDictationSpeechTimer]);

  const exitDictationMode = useCallback(() => {
    clearDictationSpeechTimer();
    dictationFormatRef.current = 'off';
    setDictationFormat('off');
    const validCat = WORD_DATABASE[currentCategory]
      ? currentCategory
      : CATEGORY_ORDER[currentCategoryIndex] || 'COMMANDS';
    pickWord(validCat, null, 'off');
  }, [currentCategory, currentCategoryIndex, pickWord, clearDictationSpeechTimer]);

  // Initial load (skip publishing when first mounting so Teacher mirrors a joining Student cleanly)
  useEffect(() => {
    if (!currentWord && !waitingForConfirmation) {
      pickWord('COMMANDS', null, undefined, { skipPublish: true });
    }
  }, [currentWord, waitingForConfirmation, pickWord]);


  // Check if a letter from the cat should arrive:
  // Arrives ONLY when a stat is very low (<= 12) AND strictly no more often than once per 60 seconds
  useEffect(() => {
    const now = Date.now();
    if (pendingLetter) return; // Already has an unread letter in the mailbox
    if (now - lastLetterTimeRef.current < 60000) return; // Cooldown 1 minute

    let newLetter: CatLetter | null = null;

    if (stats.hunger <= 12) {
      newLetter = {
        id: 'hunger_letter',
        statType: 'hunger',
        title: 'Хочу кушать! 🍖',
        text: 'Мяу! Мой животик громко урчит, я так проголодался! Пожалуйста, покорми меня вкусной рыбкой или молочком!',
        actionText: 'Покормить 🐟',
        categoryToOpen: 'HUNGER'
      };
    } else if (stats.clean <= 12) {
      newLetter = {
        id: 'clean_letter',
        statType: 'clean',
        title: 'Я испачкался! 🚿',
        text: 'Ой-ой! Мои лапки и шёрстка совсем запылились! Давай искупаемся с тёплой водичкой и ароматным мылом!',
        actionText: 'Помыть котика 🧼',
        categoryToOpen: 'CLEAN'
      };
    } else if (stats.happiness <= 12) {
      newLetter = {
        id: 'happiness_letter',
        statType: 'happiness',
        title: 'Может, поиграем? ⚽',
        text: 'Мурр... Мне немного грустно сидеть одному. Давай весело поиграем в мячик, догонялки или прятки!',
        actionText: 'Поиграть в мячик 🎾',
        categoryToOpen: 'HAPPINESS'
      };
    } else if (stats.sleep <= 12) {
      newLetter = {
        id: 'sleep_letter',
        statType: 'sleep',
        title: 'Хочу спать... 💤',
        text: 'Зееев... Глазки слипаются. Мне нужна мягкая подушечка и одеяло, чтобы сладко вздремнуть. Баю-бай!',
        actionText: 'Уложить спать 🛏️',
        categoryToOpen: 'SLEEP'
      };
    } else if (stats.intelligence <= 12) {
      newLetter = {
        id: 'intelligence_letter',
        statType: 'intelligence',
        title: 'Хочу учиться! 🧠',
        text: 'Мой кошачий ум хочет новых знаний! Давай попечатаем умные слова про природу и животных или решим задачку!',
        actionText: 'Развивать ум 🎓',
        categoryToOpen: 'ANIMALS'
      };
    }

    if (newLetter) {
      lastLetterTimeRef.current = now;
      setPendingLetter(newLetter);
      if (soundEnabled) {
        playMailChime(); // Gentle notification chime
      }
    }
  }, [stats, pendingLetter, soundEnabled]);

  const handleOpenMailbox = () => {
    setIsMailboxOpen(true);
  };

  const handleCloseMailbox = () => {
    setIsMailboxOpen(false);
  };

  const handleFulfillLetter = (letter: CatLetter) => {
    pickWord(letter.categoryToOpen);
    setPendingLetter(null);
    setIsMailboxOpen(false);
    if (soundEnabled) playSuccessFanfare();
  };

  // Automatic yellow key highlight on the virtual keyboard after 3 seconds (3000ms) of inactivity
  // Disabled in dictation modes so hidden words are never spoiled automatically
  useEffect(() => {
    setHintKey(null);
    if (
      !currentWord ||
      waitingForConfirmation ||
      showCustomInput ||
      isMailboxOpen ||
      activityType === 'dictation_guided' ||
      activityType === 'dictation_free'
    ) {
      return;
    }
    const nextChar = currentWord[typedChars.length];
    if (!nextChar) return;
    const hintTimer = setTimeout(() => {
      setHintKey(nextChar);
    }, 3000);
    return () => clearTimeout(hintTimer);
  }, [typedChars, currentWord, waitingForConfirmation, showCustomInput, isMailboxOpen, hintTimerResetTick, activityType]);

  // Track seen riddle indices in localStorage so riddles don't repeat until all 90 have been shown
  const seenRiddleIndicesRef = useRef<number[] | null>(null);
  if (seenRiddleIndicesRef.current === null) {
    try {
      const raw = localStorage.getItem('typecat_seen_riddles_v1');
      const parsed = raw ? JSON.parse(raw) : null;
      seenRiddleIndicesRef.current = Array.isArray(parsed) ? parsed : [];
    } catch {
      seenRiddleIndicesRef.current = [];
    }
  }

  // Activity 1: Riddle (Загадки - каждое 6-е слово или по кнопке)
  const triggerRiddle = useCallback(() => {
    const { riddle, updatedSeenIndices } = pickNextNonRepeatingRiddle(
      seenRiddleIndicesRef.current || [],
      RIDDLES_DATA.length
    );
    seenRiddleIndicesRef.current = updatedSeenIndices;
    try {
      localStorage.setItem('typecat_seen_riddles_v1', JSON.stringify(updatedSeenIndices));
    } catch {
      // ignore
    }

    clearDictationSpeechTimer();
    dictationFormatRef.current = 'off';
    setDictationFormat('off');
    setFreeDictationResult(null);
    setActivityType('riddle');
    setActiveRiddle(riddle);
    setRiddleHintCount(1);
    setActiveSportExercise(null);
    setIsQuizMode(false);
    setIsDoubleXp(true);
    currentWordRef.current = riddle.answer;
    setCurrentWord(riddle.answer);
    const msg = `Загадка: ${riddle.question} (${riddle.hint})`;
    setMessage(msg);
    setCurrentCategory('RIDDLE');
    typedCharsRef.current = '';
    setTypedChars('');
    setHintKey(null);
    setHintTimerResetTick(t => t + 1);
    wordStartTimeRef.current = Date.now();
    setWaitingForConfirmation(false);
    setCatAction('smart');
    if (catMeowTimerRef.current !== null) {
      window.clearTimeout(catMeowTimerRef.current);
      catMeowTimerRef.current = null;
    }
    stopCatPurr();
    if (soundEnabled && !isMirroringStudent) {
      speakRussianText(`Загадка! ${riddle.question}`);
    }
    publishTeacherPetCommand({
      petActivityType: 'riddle',
      petDictationFormat: 'off',
      petCategory: 'RIDDLE',
      petIsRandomMode: isRandomMode,
      petCurrentWord: riddle.answer,
      petMessage: msg,
      petRiddleQuestion: riddle.question,
      petRiddleHint: riddle.hint,
      petRiddleEmoji: riddle.emoji,
      petRiddleHintCount: 1,
      petIsDoubleXp: true,
    });
  }, [soundEnabled, clearDictationSpeechTimer, isMirroringStudent, publishTeacherPetCommand, isRandomMode]);

  // Activity 2: Math (Математика - каждое 8-е слово или по кнопке)
  const triggerMath = useCallback(() => {
    const isYoung = isYoungCat(displayLevel);
    const problem = generateMathProblem(displayLevel);
    clearDictationSpeechTimer();
    dictationFormatRef.current = 'off';
    setDictationFormat('off');
    setFreeDictationResult(null);
    setActivityType('math');
    setActiveRiddle(null);
    setActiveSportExercise(null);
    setIsQuizMode(true);
    setIsDoubleXp(true);
    currentWordRef.current = problem.answer;
    setCurrentWord(problem.answer);
    
    // Вопрос без подсказки ответа (ребёнок решает и пишет ответ сам)
    const spokenEquation = problem.q.replace(/\+/g, 'плюс').replace(/-/g, 'минус');
    const msg = `Математика: сколько будет ${problem.q}?`;
    setMessage(msg);
    setCurrentCategory('QUIZ');
    typedCharsRef.current = '';
    setTypedChars('');
    setHintKey(null);
    wordStartTimeRef.current = Date.now();
    setWaitingForConfirmation(false);
    setCatAction('smart');
    if (catMeowTimerRef.current !== null) {
      window.clearTimeout(catMeowTimerRef.current);
      catMeowTimerRef.current = null;
    }
    stopCatPurr();
    if (soundEnabled && !isMirroringStudent) {
      speakRussianText(`Математика! Сколько будет ${spokenEquation}?`);
    }
    publishTeacherPetCommand({
      petActivityType: 'math',
      petDictationFormat: 'off',
      petCategory: 'QUIZ',
      petIsRandomMode: isRandomMode,
      petCurrentWord: problem.answer,
      petMessage: msg,
      petIsDoubleXp: true,
    });
  }, [displayLevel, soundEnabled, clearDictationSpeechTimer, isMirroringStudent, publishTeacherPetCommand, isRandomMode]);

  // Activity 3: Sport (Спорт - каждое 10-е слово или по кнопке)
  // 5 упражнений: отжимания, приседания, подтягивания, прыжки на месте, кувырки
  const triggerSport = useCallback(() => {
    const exercise = SPORT_EXERCISES[Math.floor(Math.random() * SPORT_EXERCISES.length)];
    const isYoung = isYoungCat(displayLevel);
    const count = displayLevel === 'cosmic'
      ? Math.floor(Math.random() * 11) + 15  // 15..25 раз (повышенная сложность для Космического Императора)
      : isYoung
      ? Math.floor(Math.random() * 6) + 5    // 5..10 раз
      : Math.floor(Math.random() * 8) + 8;   // 8..15 раз

    const sportPhrases = [
      `Давай сделаем ${count} ${exercise.genitiveSingular}, я засиделся!`,
      `Разминка! Сделай ${count} ${exercise.genitiveSingular} для бодрости!`,
      `Время спорта! Сделай ${count} ${exercise.genitiveSingular}!`
    ];
    const phrase = sportPhrases[Math.floor(Math.random() * sportPhrases.length)];

    // Целевой ответ для ребёнка:
    // До котика подростка: пишем только цифру: 10
    // Кот-путешественник и старше: пишем полностью: ПРИСЕДАНИЯ 10
    const sportTarget = isYoung ? String(count) : `${exercise.name.toUpperCase()} ${count}`;

    clearDictationSpeechTimer();
    dictationFormatRef.current = 'off';
    setDictationFormat('off');
    setFreeDictationResult(null);
    setActivityType('sport');
    setActiveRiddle(null);
    setActiveSportExercise({ name: exercise.name, count, text: phrase, exercise });
    setIsQuizMode(false);
    setIsDoubleXp(true);
    currentWordRef.current = sportTarget;
    setCurrentWord(sportTarget);
    // Никакого лишнего текста "(напиши: прыжки 9)" — только сама фраза задания!
    setMessage(phrase);
    setCurrentCategory('SPORT');
    typedCharsRef.current = '';
    setTypedChars('');
    setHintKey(null);
    wordStartTimeRef.current = Date.now();
    setWaitingForConfirmation(false);
    setCatAction('jump');
    if (catMeowTimerRef.current !== null) {
      window.clearTimeout(catMeowTimerRef.current);
      catMeowTimerRef.current = null;
    }
    stopCatPurr();
    if (soundEnabled && !isMirroringStudent) {
      speakRussianText(phrase);
    }
    publishTeacherPetCommand({
      petActivityType: 'sport',
      petDictationFormat: 'off',
      petCategory: 'SPORT',
      petIsRandomMode: isRandomMode,
      petCurrentWord: sportTarget,
      petMessage: phrase,
      petSportName: exercise.name,
      petSportCount: count,
      petIsDoubleXp: true,
    });
  }, [displayLevel, soundEnabled, clearDictationSpeechTimer, isMirroringStudent, publishTeacherPetCommand, isRandomMode]);

  const handleNextWord = useCallback(() => {
    if (!onWordCompleted) {
      onIncrementWordsCount();
    }

    // In Dictation mode, stay in dictation and pull words from the full cat database
    if (dictationFormatRef.current !== 'off') {
      if (isRandomMode) {
        const nextIndex = (currentCategoryIndex + 1) % CATEGORY_ORDER.length;
        setCurrentCategoryIndex(nextIndex);
        pickWord(CATEGORY_ORDER[nextIndex]);
      } else {
        const safeCat = WORD_DATABASE[currentCategory] ? currentCategory : 'COMMANDS';
        pickWord(safeCat);
      }
      return;
    }

    // Automated periodic sports, math, and riddles are STRICTLY limited to Random mode (Случайный режим)
    if (isRandomMode) {
      const nextStep = randomWordCounter + 1;
      setRandomWordCounter(nextStep);

      // In Random mode:
      // Word 6: Riddle (Загадки)
      // Word 8: Math (Примеры)
      // Word 10: Sport (Спорт) and resets counter to start from 1 again
      if (nextStep === 6) {
        triggerRiddle();
        return;
      }
      if (nextStep === 8) {
        triggerMath();
        return;
      }
      if (nextStep === 10) {
        triggerSport();
        setRandomWordCounter(0);
        return;
      }

      let nextIndex = (currentCategoryIndex + 1) % CATEGORY_ORDER.length;
      setCurrentCategoryIndex(nextIndex);
      pickWord(CATEGORY_ORDER[nextIndex]);
    } else {
      // In single category mode (e.g. "Еда" / HUNGER), stay strictly within this category!
      // Do NOT trigger sport, math, or riddles.
      pickWord(currentCategory);
    }
  }, [
    onIncrementWordsCount, 
    onWordCompleted, 
    isRandomMode, 
    randomWordCounter,
    currentCategory, 
    currentCategoryIndex, 
    pickWord, 
    triggerSport, 
    triggerMath, 
    triggerRiddle
  ]);

  // Complete Word with increased XP reward and 2x XP for Riddles, Math, and Sport
  const completeWord = useCallback(() => {
    const duration = (Date.now() - wordStartTimeRef.current) / 1000;
    const lengthBonus = Math.max(0, (currentWord.length - 3) * 7);
    let baseBonus = 18 + lengthBonus;

    if (duration < 5 && !hintKey) {
      baseBonus += 7;
    }

    let gainedXp = isDoubleXp ? baseBonus * 2 : baseBonus;

    const completedWordsCount = countWordsInPhrase(currentWord);
    const isPerfectCompletion =
      activityType === 'dictation_guided'
        ? !wordHadErrorRef.current && dictationHintsUsedRef.current === 0
        : !wordHadErrorRef.current && !hintKey;

    let guidedPraiseText = '';
    if (activityType === 'dictation_guided') {
      gainedXp = calculateDictationXpReward({
        mode: 'dictation_guided',
        wordLength: currentWord.length,
        accuracyPercent: 100,
        hintsUsed: dictationHintsUsedRef.current,
        hadErrors: wordHadErrorRef.current,
      });
      const nextGuidedVariant = guidedPraiseCounterRef.current;
      guidedPraiseCounterRef.current += 1;
      guidedPraiseText = buildGuidedDictationPraise({
        hintsUsed: dictationHintsUsedRef.current,
        hadErrors: wordHadErrorRef.current,
        variantIndex: nextGuidedVariant,
      });
      setMessage(guidedPraiseText);
    } else if (activityType === 'sport') {
      gainedXp = Math.max(gainedXp, 50);
      setMessage(`ОТЛИЧНАЯ РАЗМИНКА! +${gainedXp} XP 🏆 (2x ОПЫТ!)`);
      if (onUnlockAchievement) onUnlockAchievement('sport_hero');
    } else if (activityType === 'riddle') {
      gainedXp = Math.max(gainedXp, 45);
      setMessage(`ЗАГАДКА РАЗГАДАНА! +${gainedXp} XP 🌟 (2x ОПЫТ!)`);
      if (onUnlockAchievement) onUnlockAchievement('riddle_genius');
    } else if (activityType === 'math') {
      gainedXp = Math.max(gainedXp, 45);
      setMessage(`ВЕРНЫЙ РАСЧЁТ! +${gainedXp} XP 🧮 (2x ОПЫТ!)`);
    } else if (duration < 5 && !hintKey) {
      setMessage(`СУПЕР БЫСТРО! +${gainedXp} XP 🌟`);
    } else {
      setMessage(`МОЛОДЕЦ! +${gainedXp} XP ✨`);
    }

    if (soundEnabled) {
      playSuccessFanfare();
      clearDictationSpeechTimer();
      if (catMeowTimerRef.current !== null) {
        window.clearTimeout(catMeowTimerRef.current);
        catMeowTimerRef.current = null;
      }

      if (activityType === 'dictation_guided') {
        // In guided dictation, do not auto-read every praise (user can click speaker icon to hear it).
        // Only occasionally praise aloud when 100% perfect (0 hints, 0 errors); otherwise occasionally purr softly.
        let spokePerfectPraise = false;
        if (isPerfectCompletion) {
          perfectDictationStreakRef.current += 1;
          if (perfectDictationStreakRef.current % 4 === 0 && guidedPraiseText) {
            spokePerfectPraise = true;
            stopCatPurr();
            dictationSpeechTimerRef.current = window.setTimeout(() => {
              speakRussianText(guidedPraiseText);
            }, 160);
          }
        }

        if (!spokePerfectPraise) {
          const catAudio = resolveCompletionCatAudio({
            category: currentCategory,
            activityType: 'dictation_guided',
            willNarratorPraise: false,
          });
          if (catAudio.type === 'purr_only') {
            catMeowTimerRef.current = window.setTimeout(() => {
              playCatPurr({
                durationMs: catAudio.purrDurationMs,
                peakVolume: catAudio.purrVolume,
                mood: catAudio.purrMood,
                stage: displayLevel,
              });
            }, 220);
          } else {
            stopCatPurr();
          }
        }
      } else {
        const willNarratorPraise = (wordsTypedCount + 1) % 12 === 0 && activityType === 'standard';
        if (willNarratorPraise) {
          stopCatPurr();
          let idx = Math.floor(Math.random() * MOTIVATIONS.length);
          if (MOTIVATIONS.length > 1 && idx === lastMotivationIdxRef.current) {
            idx = (idx + 1) % MOTIVATIONS.length;
          }
          lastMotivationIdxRef.current = idx;
          const randMotiv = MOTIVATIONS[idx];
          setMessage(randMotiv);
          playCustomOrSpeech(randMotiv);
        } else {
          const catAudio = resolveCompletionCatAudio({
            category: currentCategory,
            activityType,
            willNarratorPraise: false,
          });

          if (catAudio.type === 'meow_and_purr') {
            catMeowTimerRef.current = window.setTimeout(() => {
              playCatMeow(catAudio.meowVariant, displayLevel);
              playCatPurr({
                durationMs: catAudio.purrDurationMs,
                peakVolume: catAudio.purrVolume,
                mood: catAudio.purrMood,
                stage: displayLevel,
              });
            }, 220);
          } else if (catAudio.type === 'purr_only') {
            catMeowTimerRef.current = window.setTimeout(() => {
              playCatPurr({
                durationMs: catAudio.purrDurationMs,
                peakVolume: catAudio.purrVolume,
                mood: catAudio.purrMood,
                stage: displayLevel,
              });
            }, 220);
          } else {
            stopCatPurr();
          }
        }
      }
    }

    // Notify word completion for reward timer and achievements (counts 2+ words when phrase has spaces)
    if (onWordCompleted) {
      onWordCompleted(completedWordsCount, currentWord.length, {
        category: currentCategory,
        activityType,
        completedWord: currentWord,
        isPerfect: isPerfectCompletion,
      });
    } else if (isRewardMode) {
      const rewardBonus = (currentWord.length >= 6 ? 15 : 12) * completedWordsCount;
      onAddRewardSeconds(rewardBonus);
      for (let i = 0; i < completedWordsCount; i++) {
        onIncrementSessionWordCount();
      }
    }

    onAddXp(gainedXp);
    updateCatMoodAndState(
      currentCategory,
      currentWord,
      duration,
      isPerfectCompletion,
      activityType === 'dictation_guided'
    );
    setWaitingForConfirmation(true);
  }, [
    currentWord, 
    hintKey, 
    soundEnabled, 
    displayLevel,
    wordsTypedCount, 
    isRewardMode, 
    onAddRewardSeconds, 
    onIncrementSessionWordCount, 
    onWordCompleted,
    onAddXp, 
    currentCategory,
    isDoubleXp,
    activityType,
    onUnlockAchievement,
    clearDictationSpeechTimer
  ]);

  const updateCatMoodAndState = (
    category: string,
    word: string,
    durationSec: number = 5,
    isErrorFree: boolean = true,
    isDictationBonus: boolean = false
  ) => {
    let action: CatAction = isErrorFree ? 'love' : 'dance';
    // Exactly 8 words to raise indicator from 0% to maximum 100% (100 / 8 = 12.5%)
    const STAT_PER_WORD = 100 / 8;

    if (category === 'SPORT') {
      action = 'jump';
      onUpdateStats(s => ({
        ...s,
        happiness: Math.min(100, Number((s.happiness + STAT_PER_WORD * 1.5).toFixed(1))),
        sleep: Math.min(100, Number((s.sleep + STAT_PER_WORD).toFixed(1))),
        hunger: Math.max(0, Number((s.hunger - 3).toFixed(1)))
      }));
    } else if (category === 'RIDDLE' || category === 'MATH') {
      action = 'smart';
      onUpdateStats(s => ({
        ...s,
        intelligence: Math.min(100, Number((s.intelligence + STAT_PER_WORD * 1.5).toFixed(1)))
      }));
    } else if (category === 'HUNGER') {
      action = 'eating';
      onUpdateStats(s => ({ ...s, hunger: Math.min(100, Number((s.hunger + STAT_PER_WORD).toFixed(1))) }));
    } else if (category === 'SLEEP') {
      action = 'sleeping';
      onUpdateStats(s => ({ ...s, sleep: Math.min(100, Number((s.sleep + STAT_PER_WORD).toFixed(1))) }));
    } else if (category === 'CLEAN' || category === 'HOUSE') {
      action = isErrorFree ? 'love' : 'bow';
      onUpdateStats(s => ({ ...s, clean: Math.min(100, Number((s.clean + STAT_PER_WORD).toFixed(1))) }));
    } else if (category === 'HAPPINESS') {
      action = 'playing';
      onUpdateStats(s => ({ 
        ...s, 
        happiness: Math.min(100, Number((s.happiness + STAT_PER_WORD).toFixed(1)))
      }));
    } else if (category === 'COMMUNICATION') {
      action = 'talk';
      onUpdateStats(s => ({ 
        ...s, 
        happiness: Math.min(100, Number((s.happiness + STAT_PER_WORD).toFixed(1)))
      }));
    } else if (category === 'LOVE' || category === 'EMOTIONS') {
      action = 'love';
      onUpdateStats(s => ({ 
        ...s, 
        happiness: Math.min(100, Number((s.happiness + STAT_PER_WORD).toFixed(1)))
      }));
    } else if (BRAIN_CATEGORIES.includes(category) || category === 'QUIZ') {
      action = 'smart';
      onUpdateStats(s => ({ ...s, intelligence: Math.min(100, Number((s.intelligence + STAT_PER_WORD).toFixed(1))) }));
    } else if (category === 'COMMANDS') {
      if (word === 'СИДЕТЬ') action = 'idle';
      else if (word === 'ЛЕЖАТЬ') action = 'lying';
      else if (word === 'ТАНЕЦ') action = 'dance';
      else if (word === 'КУВЫРОК' || word === 'ОБОРОТ') action = 'spin';
      else if (word === 'РЯДОМ') action = 'sway';
      else if (word.length >= 7) action = 'eating';
      else if (durationSec < 4 && isErrorFree) action = 'jump';
      else if (isErrorFree) action = 'love';
      else action = 'jump';
      onUpdateStats(s => ({ ...s, happiness: Math.min(100, Number((s.happiness + STAT_PER_WORD).toFixed(1))) }));
    } else if (category === 'CUSTOM') {
      if (word.length >= 7) action = 'eating';
      else if (durationSec < 4 && isErrorFree) action = 'jump';
      else if (isErrorFree) action = 'love';
      onUpdateStats(s => ({ 
        ...s, 
        happiness: Math.min(100, Number((s.happiness + STAT_PER_WORD).toFixed(1))),
        intelligence: Math.min(100, Number((s.intelligence + STAT_PER_WORD).toFixed(1)))
      }));
    }

    // Dictation always develops the cat's Intelligence as well!
    if (isDictationBonus) {
      onUpdateStats(s => ({
        ...s,
        intelligence: Math.min(100, Number((s.intelligence + STAT_PER_WORD * 0.85).toFixed(1))),
      }));
    }

    if (word === 'ТЫГЫДЫК') action = 'run';
    if (word === 'МЯУ') action = 'talk';

    setCatAction(action);
  };

  const handleRevealNextDictationLetter = useCallback(() => {
    if (activityType !== 'dictation_guided' || waitingForConfirmation || !currentWord) return;
    const activeTypedLen = typedCharsRef.current.length;
    const baseRevealed = Math.max(dictationRevealedCount, activeTypedLen);
    if (baseRevealed >= currentWord.length) return;
    let nextReveal = baseRevealed + 1;
    // Skip revealing just a space by itself if the next char is space and there's a letter after it
    if (currentWord[baseRevealed] === ' ' && nextReveal < currentWord.length) {
      nextReveal += 1;
    }
    const clampedReveal = Math.min(currentWord.length, nextReveal);
    dictationHintsUsedRef.current += 1;
    setDictationRevealedCount(clampedReveal);
    const letterToType = currentWord[activeTypedLen];
    if (letterToType) {
      setHintKey(letterToType);
    }
    publishTeacherPetCommand({
      petActivityType: 'dictation_guided',
      petDictationFormat: 'guided',
      petCategory: currentCategory,
      petIsRandomMode: isRandomMode,
      petCurrentWord: currentWord,
      petDictationRevealedCount: clampedReveal,
    });
  }, [activityType, waitingForConfirmation, currentWord, dictationRevealedCount, publishTeacherPetCommand, currentCategory, isRandomMode]);

  const submitFreeDictation = useCallback(() => {
    if (activityType !== 'dictation_free' || !currentWord) return;
    const typed = freeDictationTextRef.current.trim();
    if (!typed) {
      setMessage("Сначала напиши слово или фразу, которую услышал! 🎧");
      if (soundEnabled) {
        playCustomOrSpeech(currentWord);
      }
      return;
    }

    const nextFreeVariant = freeFeedbackCounterRef.current;
    freeFeedbackCounterRef.current += 1;
    const result = evaluateFreeDictation(currentWord, typed, nextFreeVariant);
    setFreeDictationResult(result);
    setMessage(result.spokenFeedback);

    clearDictationSpeechTimer();
    if (catMeowTimerRef.current !== null) {
      window.clearTimeout(catMeowTimerRef.current);
      catMeowTimerRef.current = null;
    }

    if (result.isPassed) {
      const gainedXp = calculateDictationXpReward({
        mode: 'dictation_free',
        wordLength: currentWord.length,
        accuracyPercent: result.accuracyPercent,
        hintsUsed: 0,
        hadErrors: !result.isPerfect,
      });

      if (!freeDictationRewardedRef.current) {
        freeDictationRewardedRef.current = true;
        const duration = (Date.now() - wordStartTimeRef.current) / 1000;
        const completedWordsCount = countWordsInPhrase(currentWord);

        if (onWordCompleted) {
          onWordCompleted(completedWordsCount, currentWord.length, {
            category: currentCategory,
            activityType: 'dictation_free',
            completedWord: currentWord,
            isPerfect: result.isPerfect,
          });
        } else if (isRewardMode) {
          const rewardBonus = (currentWord.length >= 6 ? 15 : 12) * completedWordsCount;
          onAddRewardSeconds(rewardBonus);
          for (let i = 0; i < completedWordsCount; i++) {
            onIncrementSessionWordCount();
          }
        }

        onAddXp(gainedXp);
        updateCatMoodAndState(currentCategory, currentWord, duration, result.isPerfect, true);
      }
    } else {
      setCatAction('smart');
    }

    if (soundEnabled) {
      if (!result.isPerfect) {
        // Any mistake: narrator immediately explains what to fix (1-word praise if >= 60%, no XP, no %)
        if (result.isPassed) {
          playSuccessFanfare();
        } else {
          playErrorTone();
        }
        stopCatPurr();
        dictationSpeechTimerRef.current = window.setTimeout(() => {
          speakRussianText(result.spokenFeedback);
        }, 160);
      } else {
        // 100% perfect: play chime, occasionally praise aloud (every 4th perfect), otherwise occasionally purr softly
        playSuccessFanfare();
        perfectDictationStreakRef.current += 1;
        if (perfectDictationStreakRef.current % 4 === 0) {
          stopCatPurr();
          dictationSpeechTimerRef.current = window.setTimeout(() => {
            speakRussianText(result.spokenFeedback);
          }, 160);
        } else {
          const catAudio = resolveCompletionCatAudio({
            category: currentCategory,
            activityType: 'dictation_free',
            willNarratorPraise: false,
          });
          if (catAudio.type === 'purr_only') {
            catMeowTimerRef.current = window.setTimeout(() => {
              playCatPurr({
                durationMs: catAudio.purrDurationMs,
                peakVolume: catAudio.purrVolume,
                mood: catAudio.purrMood,
                stage: displayLevel,
              });
            }, 220);
          } else {
            stopCatPurr();
          }
        }
      }
    }
  }, [
    activityType,
    currentWord,
    soundEnabled,
    onWordCompleted,
    currentCategory,
    isRewardMode,
    onAddRewardSeconds,
    onIncrementSessionWordCount,
    onAddXp,
    displayLevel,
    clearDictationSpeechTimer,
  ]);

  const retryFreeDictation = useCallback(() => {
    clearDictationSpeechTimer();
    freeDictationTextRef.current = '';
    setFreeDictationText('');
    setFreeDictationResult(null);
    const retryMsg = "Послушай ещё раз и попробуй написать снова! 🎧";
    setMessage(retryMsg);
    if (soundEnabled && currentWord && !isMirroringStudent) {
      playCustomOrSpeech(currentWord);
    }
    publishTeacherPetCommand({
      petActivityType: 'dictation_free',
      petDictationFormat: 'free',
      petCategory: currentCategory,
      petIsRandomMode: isRandomMode,
      petCurrentWord: currentWord,
      petMessage: retryMsg,
    });
  }, [soundEnabled, currentWord, clearDictationSpeechTimer, isMirroringStudent, publishTeacherPetCommand, currentCategory, isRandomMode]);

  const handleFreeDictationChar = useCallback((char: string) => {
    if (freeDictationResult || !currentWord) return;
    const prev = freeDictationTextRef.current;
    const maxLen = Math.max(40, currentWord.length + 14);
    if (prev.length >= maxLen) return;
    if (char === ' ') {
      if (prev.length === 0 || prev.endsWith(' ')) return;
    }
    const next = prev + (char === ' ' ? ' ' : char.toUpperCase());
    freeDictationTextRef.current = next;
    setFreeDictationText(next);
    if (soundEnabled) playCorrectBeep();
  }, [freeDictationResult, currentWord, soundEnabled]);

  const handleFreeDictationBackspace = useCallback(() => {
    if (freeDictationResult) return;
    const prev = freeDictationTextRef.current;
    if (!prev) return;
    const next = prev.slice(0, -1);
    freeDictationTextRef.current = next;
    setFreeDictationText(next);
  }, [freeDictationResult]);

  const handleCharInput = useCallback((char: string) => {
    if (activityType === 'dictation_free') {
      handleFreeDictationChar(char);
      return;
    }
    if (waitingForConfirmation || !currentWord) return;
    const activeTyped = typedCharsRef.current;
    if (activeTyped.length >= currentWord.length) return;

    const nextChar = currentWord[activeTyped.length];
    const upper = char.toUpperCase();

    if (
      upper === nextChar ||
      (upper === 'Е' && nextChar === 'Ё') ||
      (upper === 'Ё' && nextChar === 'Е') ||
      (nextChar === ' ' && char === ' ')
    ) {
      if (soundEnabled) playCorrectBeep();
      setHintKey(null);
      consecutiveMissesRef.current = 0;
      const newTyped = activeTyped + nextChar;
      typedCharsRef.current = newTyped;
      setTypedChars(newTyped);

      if (newTyped === currentWord) {
        completeWord();
      }
    } else {
      wordHadErrorRef.current = true;
      if (soundEnabled) playErrorTone();

      if (activityType === 'dictation_guided') {
        consecutiveMissesRef.current += 1;
        if (consecutiveMissesRef.current >= 2) {
          const neededReveal = activeTyped.length + 1;
          setDictationRevealedCount((prev) => Math.max(prev, Math.min(currentWord.length, neededReveal)));
          setHintKey(nextChar);
          dictationHintsUsedRef.current += 1;
          setMessage(
            nextChar === ' '
              ? "Подсказка! Здесь нужен ПРОБЕЛ между словами!"
              : `Подсказка! Следующая буква — «${nextChar}» 💡`
          );
        }
      }
    }
  }, [activityType, handleFreeDictationChar, waitingForConfirmation, currentWord, soundEnabled, completeWord]);

  // Audio recording
  const handleRecordToggle = useCallback(async () => {
    if (isRecording) {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      setIsRecording(false);
    } else {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaRecorderRef.current = new MediaRecorder(stream);
        chunksRef.current = [];

        mediaRecorderRef.current.ondataavailable = (e) => {
          if (e.data.size > 0) chunksRef.current.push(e.data);
        };

        mediaRecorderRef.current.onstop = () => {
          const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
          saveAudioBlob(currentWord, blob);
          if (soundEnabled) playCustomOrSpeech(currentWord);
          setMessage("Твой голос записан! Котик запомнил это слово!");
        };

        mediaRecorderRef.current.start();
        setIsRecording(true);
        setMessage("Идёт запись твоего голоса...");
      } catch (err) {
        console.warn("Microphone not available", err);
        setMessage("Разреши микрофон, чтобы записать голос!");
      }
    }
  }, [isRecording, currentWord, soundEnabled]);

  // Sync FULL live Cat Pet & Dictation state from Student to Teacher in Study Mode
  useEffect(() => {
    if (!onUpdateCoopSelfProgress || !currentWord || isStudyTeacher) return;
    const activeTyped = activityType === 'dictation_free' ? freeDictationText : typedChars;
    const pct =
      activityType === 'dictation_free'
        ? freeDictationResult
          ? freeDictationResult.accuracyPercent
          : Math.min(99, Math.round((freeDictationText.length / Math.max(1, currentWord.length)) * 100))
        : Math.min(100, Math.round((typedChars.length / Math.max(1, currentWord.length)) * 100));
    onUpdateCoopSelfProgress({
      mode: 'classic_pet',
      catDisplayLevel: displayLevel,
      petStats: stats,
      petAction: catAction,
      petCategory: currentCategory,
      petIsRandomMode: isRandomMode,
      petActivityType: activityType,
      petDictationFormat: dictationFormat,
      currentTargetWord: currentWord,
      currentTypedText: activeTyped,
      petMessage: message,
      petRiddleHintCount: riddleHintCount,
      petRiddleEmoji: activeRiddle?.emoji,
      petDictationRevealedCount: dictationRevealedCount,
      petWaitingForConfirmation: waitingForConfirmation,
      petFreeDictationText: freeDictationText,
      petFreeDictationSubmitted: Boolean(freeDictationResult),
      petFreeDictationAccuracy: freeDictationResult?.accuracyPercent,
      petHintKey: hintKey,
      petIsDoubleXp: isDoubleXp,
      progressPercent: pct,
    });
  }, [
    isStudyTeacher,
    onUpdateCoopSelfProgress,
    displayLevel,
    stats,
    catAction,
    currentCategory,
    isRandomMode,
    activityType,
    dictationFormat,
    currentWord,
    typedChars,
    freeDictationText,
    freeDictationResult,
    message,
    riddleHintCount,
    activeRiddle?.emoji,
    dictationRevealedCount,
    waitingForConfirmation,
    hintKey,
    isDoubleXp,
  ]);

  // Apply Teacher's remote commands on Student AND StudyBar commands (dictation / growth stage) on Teacher
  useEffect(() => {
    if (!isStudyRoomActive || !coopSharedConfig || coopSharedConfig.mode !== 'classic_pet') return;
    const nonce = coopSharedConfig.petSyncNonce;
    if (!nonce || nonce === lastAppliedPetSyncNonceRef.current) return;
    lastAppliedPetSyncNonceRef.current = nonce;

    // 1. Teacher triggered a mode / stage switch from StudyBar -> pick a matching word and broadcast exact task to Student
    if (isStudyTeacher) {
      if (nonce.startsWith('bar_')) {
        const requestedFormat = coopSharedConfig.petDictationFormat;
        if (requestedFormat) {
          dictationFormatRef.current = requestedFormat;
          setDictationFormat(requestedFormat);
        }
        const safeCat =
          currentCategory && WORD_DATABASE[currentCategory]
            ? currentCategory
            : CATEGORY_ORDER[currentCategoryIndex] || 'COMMANDS';
        pickWord(safeCat, null, requestedFormat ?? dictationFormatRef.current);
      }
      return;
    }

    // 2. Student receives Teacher's exact ClassicPet / Dictation / Activity command
    if (isStudyStudent) {
      const cfg = coopSharedConfig;
      const incomingFormat: PetDictationFormat = cfg.petDictationFormat ?? 'off';
      const incomingActivity: PetActivityType =
        cfg.petActivityType ??
        (incomingFormat === 'guided'
          ? 'dictation_guided'
          : incomingFormat === 'free'
          ? 'dictation_free'
          : 'standard');

      // Special mid-word hint bump (Teacher clicked "Открыть букву" for the same word without resetting typed letters)
      if (
        cfg.petCurrentWord &&
        cfg.petCurrentWord === currentWordRef.current &&
        incomingActivity === activityType &&
        ((incomingActivity === 'dictation_guided' &&
          typeof cfg.petDictationRevealedCount === 'number' &&
          cfg.petDictationRevealedCount > dictationRevealedCount) ||
          (incomingActivity === 'riddle' &&
            typeof cfg.petRiddleHintCount === 'number' &&
            cfg.petRiddleHintCount > riddleHintCount))
      ) {
        if (incomingActivity === 'dictation_guided' && typeof cfg.petDictationRevealedCount === 'number') {
          setDictationRevealedCount(cfg.petDictationRevealedCount);
          const nextLetter = currentWordRef.current[typedCharsRef.current.length];
          if (nextLetter) setHintKey(nextLetter);
        }
        if (incomingActivity === 'riddle' && typeof cfg.petRiddleHintCount === 'number') {
          setRiddleHintCount(cfg.petRiddleHintCount);
        }
        return;
      }

      clearDictationSpeechTimer();
      dictationFormatRef.current = incomingFormat;
      setDictationFormat(incomingFormat);

      if (typeof cfg.petIsRandomMode === 'boolean') {
        setIsRandomMode(cfg.petIsRandomMode);
      }

      if (!cfg.petCurrentWord) {
        // Teacher switched mode/stage via StudyBar before picking a specific word -> wait or adapt cleanly
        if (nonce.startsWith('bar_')) {
          const safeCat =
            cfg.petCategory && WORD_DATABASE[cfg.petCategory]
              ? cfg.petCategory
              : WORD_DATABASE[currentCategory]
              ? currentCategory
              : 'COMMANDS';
          pickWord(safeCat, null, incomingFormat, { skipPublish: true });
        }
        return;
      }

      const nextWord = cfg.petCurrentWord;
      setActivityType(incomingActivity);
      setCurrentCategory(cfg.petCategory || 'COMMANDS');
      setIsDoubleXp(Boolean(cfg.petIsDoubleXp));
      setIsQuizMode(incomingActivity === 'math');

      if (incomingActivity === 'riddle') {
        setActiveRiddle({
          question: cfg.petRiddleQuestion || cfg.petMessage || 'Отгадай загадку!',
          answer: nextWord,
          hint: cfg.petRiddleHint || '',
          emoji: cfg.petRiddleEmoji || '🧩',
        });
        setRiddleHintCount(cfg.petRiddleHintCount ?? 1);
      } else {
        setActiveRiddle(null);
        setRiddleHintCount(1);
      }

      if (incomingActivity === 'sport') {
        const matchedExercise =
          SPORT_EXERCISES.find((ex) => ex.name === cfg.petSportName) || SPORT_EXERCISES[0];
        setActiveSportExercise({
          name: cfg.petSportName || matchedExercise.name,
          count: cfg.petSportCount || 10,
          text: cfg.petMessage || 'Время спорта!',
          exercise: matchedExercise,
        });
      } else {
        setActiveSportExercise(null);
      }

      setDictationRevealedCount(cfg.petDictationRevealedCount ?? 0);
      consecutiveMissesRef.current = 0;
      dictationHintsUsedRef.current = 0;
      freeDictationTextRef.current = '';
      setFreeDictationText('');
      setFreeDictationResult(null);
      freeDictationRewardedRef.current = false;
      currentWordRef.current = nextWord;
      setCurrentWord(nextWord);
      typedCharsRef.current = '';
      setTypedChars('');
      setHintKey(null);
      setHintTimerResetTick((t) => t + 1);
      wordStartTimeRef.current = Date.now();
      wordHadErrorRef.current = false;
      setWaitingForConfirmation(false);

      const fallbackMsg =
        incomingActivity === 'dictation_guided'
          ? 'Диктант на слух! Послушай фразу и напечатай по буквам 🎧'
          : incomingActivity === 'dictation_free'
          ? 'Свободный диктант! Послушай, напиши как слышишь и нажми Enter 📝'
          : 'Печатай слово!';
      setMessage(cfg.petMessage || fallbackMsg);

      if (incomingActivity === 'sport') setCatAction('jump');
      else if (incomingActivity !== 'standard') setCatAction('smart');
      else setCatAction('idle');

      // Speak prompt aloud on Student's device for dictation, riddles, math, and sport
      if (soundEnabled) {
        stopCatPurr();
        if (incomingActivity === 'dictation_guided' || incomingActivity === 'dictation_free') {
          playCustomOrSpeech(nextWord);
        } else if (incomingActivity === 'riddle' && cfg.petRiddleQuestion) {
          speakRussianText(`Загадка! ${cfg.petRiddleQuestion}`);
        } else if (incomingActivity === 'math' && cfg.petMessage) {
          speakRussianText(cfg.petMessage.replace(/\+/g, 'плюс').replace(/-/g, 'минус'));
        } else if (incomingActivity === 'sport' && cfg.petMessage) {
          speakRussianText(cfg.petMessage);
        }
      }
    }
  }, [
    isStudyRoomActive,
    isStudyTeacher,
    isStudyStudent,
    coopSharedConfig,
    currentCategory,
    currentCategoryIndex,
    activityType,
    dictationRevealedCount,
    riddleHintCount,
    pickWord,
    clearDictationSpeechTimer,
    soundEnabled,
  ]);

  // Real-Time Full Interface Mirror on Teacher's Screen (matches Student's exact screen!)
  useEffect(() => {
    if (
      !shouldApplyPartnerPetMirror({
        isStudyTeacher,
        partner: coopPartner,
        lastTeacherCommandAt: lastTeacherCommandAtRef.current,
        now: Date.now(),
        graceWindowMs: 1200,
      })
    ) {
      return;
    }
    if (!coopPartner) return;

    suppressTeacherPublishRef.current = true;
    try {
      const pActivity: PetActivityType = coopPartner.petActivityType || 'standard';
      const pFormat: PetDictationFormat =
        coopPartner.petDictationFormat ||
        (pActivity === 'dictation_guided'
          ? 'guided'
          : pActivity === 'dictation_free'
          ? 'free'
          : 'off');

      setActivityType(pActivity);
      dictationFormatRef.current = pFormat;
      setDictationFormat(pFormat);
      if (coopPartner.petCategory) {
        setCurrentCategory(coopPartner.petCategory);
      }
      if (typeof coopPartner.petIsRandomMode === 'boolean') {
        setIsRandomMode(coopPartner.petIsRandomMode);
      }
      if (coopPartner.currentTargetWord) {
        currentWordRef.current = coopPartner.currentTargetWord;
        setCurrentWord(coopPartner.currentTargetWord);
      }
      if (pActivity === 'dictation_free') {
        const stuFree = coopPartner.petFreeDictationText ?? coopPartner.currentTypedText ?? '';
        freeDictationTextRef.current = stuFree;
        setFreeDictationText(stuFree);
        if (coopPartner.petFreeDictationSubmitted && coopPartner.currentTargetWord && stuFree.trim()) {
          setFreeDictationResult(evaluateFreeDictation(coopPartner.currentTargetWord, stuFree, 0));
        } else {
          setFreeDictationResult(null);
        }
        typedCharsRef.current = '';
        setTypedChars('');
      } else {
        const stuTyped = coopPartner.currentTypedText ?? '';
        typedCharsRef.current = stuTyped;
        setTypedChars(stuTyped);
        setFreeDictationResult(null);
      }
      if (coopPartner.petMessage) {
        setMessage(coopPartner.petMessage);
      }
      if (coopPartner.petAction) {
        setCatAction(coopPartner.petAction as CatAction);
      }
      if (typeof coopPartner.petRiddleHintCount === 'number') {
        setRiddleHintCount(coopPartner.petRiddleHintCount);
      }
      if (pActivity === 'riddle' && coopPartner.petRiddleEmoji) {
        setActiveRiddle((prev) =>
          prev
            ? { ...prev, emoji: coopPartner.petRiddleEmoji! }
            : {
                question: coopPartner.petMessage || 'Загадка',
                answer: coopPartner.currentTargetWord || '',
                hint: '',
                emoji: coopPartner.petRiddleEmoji!,
              }
        );
      } else if (pActivity !== 'riddle') {
        setActiveRiddle(null);
      }
      if (typeof coopPartner.petDictationRevealedCount === 'number') {
        setDictationRevealedCount(coopPartner.petDictationRevealedCount);
      }
      if (typeof coopPartner.petWaitingForConfirmation === 'boolean') {
        setWaitingForConfirmation(coopPartner.petWaitingForConfirmation);
      }
      if (typeof coopPartner.petIsDoubleXp === 'boolean') {
        setIsDoubleXp(coopPartner.petIsDoubleXp);
      }
      setIsQuizMode(pActivity === 'math');
      setHintKey(coopPartner.petHintKey ?? null);
    } finally {
      suppressTeacherPublishRef.current = false;
    }
  }, [isStudyTeacher, coopPartner]);

  // Physical keyboard & Hotkeys (Alt+1..Alt+5)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (showCustomInput || isMailboxOpen) return;

      const targetEl = e.target as HTMLElement | null;
      const activeEl = document.activeElement as HTMLElement | null;
      if (
        (targetEl &&
          (targetEl.tagName === 'INPUT' ||
            targetEl.tagName === 'TEXTAREA' ||
            targetEl.tagName === 'SELECT' ||
            targetEl.isContentEditable)) ||
        (activeEl &&
          (activeEl.tagName === 'INPUT' ||
            activeEl.tagName === 'TEXTAREA' ||
            activeEl.tagName === 'SELECT' ||
            activeEl.isContentEditable))
      ) {
        return;
      }

      // Global hotkeys with Alt
      if (e.altKey) {
        if (e.key === '1' || e.code === 'Digit1') {
          e.preventDefault();
          if (currentWord) playCustomOrSpeech(currentWord);
          return;
        }
        if (e.key === '2' || e.code === 'Digit2') {
          e.preventDefault();
          if (message) {
            if (activityType === 'dictation_guided' || activityType === 'dictation_free') {
              speakRussianText(message);
            } else {
              playCustomOrSpeech(message);
            }
          }
          return;
        }
        if ((e.key === '3' || e.code === 'Digit3') && !isStudyRoomActive) {
          e.preventDefault();
          handleRecordToggle();
          return;
        }
        if (e.key === '4' || e.code === 'Digit4') {
          e.preventDefault();
          if (activityType === 'dictation_free') {
            retryFreeDictation();
            return;
          }
          typedCharsRef.current = '';
          setTypedChars('');
          setDictationRevealedCount(0);
          consecutiveMissesRef.current = 0;
          dictationHintsUsedRef.current = 0;
          wordHadErrorRef.current = false;
          setHintKey(null);
          setHintTimerResetTick(t => t + 1);
          setWaitingForConfirmation(false);
          return;
        }
        if (e.key === '5' || e.code === 'Digit5' || e.code === 'Numpad5') {
          e.preventDefault();
          setIsRandomMode(false);
          setRandomWordCounter(0);
          setActiveRiddle(null);
          setActiveSportExercise(null);
          setIsDoubleXp(false);
          setIsQuizMode(false);
          setShowCustomInput(true);
          return;
        }
      }

      // When Teacher is actively mirroring a connected Student, prevent accidental typing on Teacher's keyboard from corrupting Student's mirrored word display
      if (isMirroringStudent) {
        return;
      }

      if (activityType === 'dictation_free') {
        if (freeDictationResult) {
          if (e.key === 'Enter') {
            e.preventDefault();
            handleNextWord();
          } else if (e.key === 'Escape') {
            e.preventDefault();
            retryFreeDictation();
          }
          return;
        }
        if (e.key === 'Enter') {
          e.preventDefault();
          submitFreeDictation();
          return;
        }
        if (e.key === 'Backspace') {
          e.preventDefault();
          handleFreeDictationBackspace();
          return;
        }
        if (e.key === 'Escape') {
          e.preventDefault();
          freeDictationTextRef.current = '';
          setFreeDictationText('');
          return;
        }
        if (e.key === ' ') {
          e.preventDefault();
          handleFreeDictationChar(' ');
          return;
        }
        if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
          handleFreeDictationChar(e.key);
        }
        return;
      }

      if (waitingForConfirmation && e.key === 'Enter') {
        e.preventDefault();
        handleNextWord();
        return;
      }
      if (e.key === 'Escape') {
        typedCharsRef.current = '';
        setTypedChars('');
        setDictationRevealedCount(0);
        consecutiveMissesRef.current = 0;
        dictationHintsUsedRef.current = 0;
        wordHadErrorRef.current = false;
        setHintKey(null);
        setHintTimerResetTick(t => t + 1);
        setWaitingForConfirmation(false);
        return;
      }
      if (e.key === ' ' && currentWord[typedCharsRef.current.length] === ' ') {
        e.preventDefault();
        handleCharInput(' ');
        return;
      }
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        handleCharInput(e.key);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    showCustomInput, 
    isMailboxOpen, 
    waitingForConfirmation, 
    handleNextWord, 
    handleCharInput, 
    currentWord, 
    typedChars, 
    message, 
    handleRecordToggle,
    isStudyRoomActive,
    isMirroringStudent,
    activityType,
    freeDictationResult,
    submitFreeDictation,
    retryFreeDictation,
    handleFreeDictationChar,
    handleFreeDictationBackspace
  ]);

  const getStatColor = (val: number) => {
    if (val > 60) return 'bg-emerald-500';
    if (val > 25) return 'bg-amber-400';
    return 'bg-rose-500';
  };

  const isDictationActive = activityType === 'dictation_guided' || activityType === 'dictation_free';
  const isGuidedNextCharRevealed =
    activityType === 'dictation_guided' && dictationRevealedCount > typedChars.length;
  const expectedChar =
    waitingForConfirmation || !currentWord || activityType === 'dictation_free'
      ? undefined
      : activityType === 'dictation_guided'
      ? isGuidedNextCharRevealed
        ? currentWord[typedChars.length]
        : undefined
      : currentWord[typedChars.length];

  return (
    <div translate="no" className="notranslate w-full max-w-6xl flex flex-col lg:flex-row gap-3 relative">
      
      {/* Mailbox Drawer / Popup (Opens ONLY when child clicks the envelope) */}
      {isMailboxOpen && pendingLetter && (
        <div 
          className="fixed inset-0 bg-black/30 backdrop-blur-[2px] z-50 flex items-center justify-center p-4 animate-fade-in"
          onClick={handleCloseMailbox}
        >
          <div 
            className="bg-gradient-to-br from-amber-50 via-white to-orange-50 rounded-3xl p-6 max-w-md w-full shadow-2xl border-4 border-amber-300 relative text-slate-800"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={handleCloseMailbox}
              className="absolute top-4 right-4 p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-500 rounded-full transition"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 mb-3">
              <div className="w-12 h-12 bg-amber-400 text-white rounded-2xl flex items-center justify-center text-2xl shadow-md">
                💌
              </div>
              <div>
                <h3 className="text-base font-black text-amber-950">
                  {pendingLetter.title}
                </h3>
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
                onClick={handleCloseMailbox}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl text-xs font-bold transition"
              >
                Позже
              </button>
              <button
                type="button"
                onClick={() => handleFulfillLetter(pendingLetter)}
                className="px-5 py-2.5 bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white rounded-xl text-xs font-black shadow-lg shadow-orange-200 transition transform hover:scale-105 active:scale-95"
              >
                {pendingLetter.actionText}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Left Sidebar: Cabinet with vocabulary themes */}
      <div className="hidden lg:flex flex-col gap-2 w-36 min-w-[140px]">
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-2.5 flex flex-col items-center gap-1.5">
          <span 
            className="font-bold uppercase tracking-wide"
            style={{ color: '#000000', fontSize: '14px' }}
          >
            Шкафчик тем
          </span>

          {CABINET_CATEGORIES.map(cat => {
            const isSelected = !isRandomMode && currentCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => selectSingleCategory(cat)}
                className={`w-full py-2 px-1 rounded-xl font-bold flex flex-col items-center text-xs transition border ${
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
                {cat === 'COMMUNICATION' && <MessageSquareHeart className="w-5 h-5 mb-0.5 text-pink-600" />}
                <span>
                  {cat === 'ANIMALS' ? 'Животные' :
                   cat === 'PROFESSIONS' ? 'Профессии' :
                   cat === 'EMOTIONS' ? 'Эмоции' :
                   cat === 'NATURE' ? 'Природа' :
                   cat === 'HOUSE' ? 'Дом' :
                   cat === 'BODY' ? 'Тело' : 'Общение'}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Pet Playfield */}
      <div className="flex-1 flex flex-col items-center gap-3">
        {/* Meters Bar */}
        <div className="w-full bg-white rounded-2xl p-3 shadow-sm border border-slate-200 flex items-center justify-around gap-2 flex-wrap">
          <div className="flex flex-col items-center">
            <span className="text-xs font-bold text-slate-600 flex items-center gap-1 mb-1">
              <Fish className="w-4 h-4 text-orange-500" /> Сытость
            </span>
            <div className="w-16 sm:w-20 h-2 bg-slate-100 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-500 ${getStatColor(displayedStats.hunger)}`}
                style={{ width: `${displayedStats.hunger}%` }}
              />
            </div>
          </div>

          <div className="flex flex-col items-center">
            <span className="text-xs font-bold text-slate-600 flex items-center gap-1 mb-1">
              <Heart className="w-4 h-4 text-rose-500" /> Радость
            </span>
            <div className="w-16 sm:w-20 h-2 bg-slate-100 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-500 ${getStatColor(displayedStats.happiness)}`}
                style={{ width: `${displayedStats.happiness}%` }}
              />
            </div>
          </div>

          <div className="flex flex-col items-center">
            <span className="text-xs font-bold text-slate-600 flex items-center gap-1 mb-1">
              <BedDouble className="w-4 h-4 text-blue-500" /> Бодрость
            </span>
            <div className="w-16 sm:w-20 h-2 bg-slate-100 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-500 ${getStatColor(displayedStats.sleep)}`}
                style={{ width: `${displayedStats.sleep}%` }}
              />
            </div>
          </div>

          <div className="flex flex-col items-center">
            <span className="text-xs font-bold text-slate-600 flex items-center gap-1 mb-1">
              <ShowerHead className="w-4 h-4 text-cyan-500" /> Чистота
            </span>
            <div className="w-16 sm:w-20 h-2 bg-slate-100 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-500 ${getStatColor(displayedStats.clean)}`}
                style={{ width: `${displayedStats.clean}%` }}
              />
            </div>
          </div>

          <div className="flex flex-col items-center">
            <span className="text-xs font-bold text-slate-600 flex items-center gap-1 mb-1">
              <Brain className="w-4 h-4 text-purple-500" /> Ум
            </span>
            <div className="w-16 sm:w-20 h-2 bg-slate-100 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-500 ${getStatColor(displayedStats.intelligence)}`}
                style={{ width: `${displayedStats.intelligence}%` }}
              />
            </div>
          </div>
        </div>

        {/* Center: Cat + Speech Bubble + Cute Envelope Far Right Above Speech Bubble */}
        <div className="w-full flex flex-col md:flex-row items-center justify-center gap-6 my-1 relative">
          
          {/* Cat Avatar */}
          <div className="relative flex items-center justify-center">
            <CatAvatar
              mood={displayedStats.happiness > 50 ? 'happy' : 'sad'}
              action={catAction}
              stage={displayLevel}
              currentWord={currentWord}
              category={currentCategory}
              hideWordEmoji={
                (activityType === 'riddle' && typedChars.length === 0 && !waitingForConfirmation) ||
                (isDictationActive && !waitingForConfirmation && !freeDictationResult)
              }
              emojiOverride={activityType === 'riddle' ? activeRiddle?.emoji : undefined}
              onClick={handlePetCatClick}
              petReactionKey={petReactionKey}
              petReactionText={petReactionText}
            />
          </div>

          {/* Speech bubble + Mailbox Envelope Above + 3 Quick Action Buttons: Sport, Math, Riddles */}
          <div className="flex items-center gap-2.5">
            <div className="flex flex-col items-end gap-1.5">
              {/* Cute Mailbox Envelope positioned far right, cleanly above the cat's speech bubble */}
              <div
                data-testid="cat-mailbox-envelope-container"
                className="z-30 mr-2"
              >
                <button
                  type="button"
                  data-testid="cat-mailbox-envelope-btn"
                  onClick={handleOpenMailbox}
                  className={`relative p-1.5 rounded-2xl transition transform active:scale-95 shadow-md flex items-center justify-center select-none cursor-pointer ${
                    pendingLetter
                      ? 'bg-amber-100/95 hover:bg-amber-200 text-amber-950 ring-2 ring-amber-300 animate-bounce'
                      : 'bg-white/90 hover:bg-white text-slate-400 border border-slate-200'
                  }`}
                  title={pendingLetter ? 'Есть новое письмо от котика! Нажми прочитать' : 'Почта пуста'}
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
                      {activityType === 'sport'
                        ? '🏃 Спорт!'
                        : activityType === 'riddle'
                        ? '🧩 Загадка!'
                        : activityType === 'math' || isQuizMode
                        ? '🧮 Математика!'
                        : activityType === 'dictation_guided'
                        ? '🎧 Диктант!'
                        : activityType === 'dictation_free'
                        ? '📝 Свободный диктант!'
                        : 'Мяу!'}
                    </span>
                    {isDoubleXp && (
                      <span className="text-[10px] bg-amber-100 text-amber-900 border border-amber-300 font-black px-2 py-0.5 rounded-full animate-bounce">
                        2x ОПЫТ!
                      </span>
                    )}
                    {isDictationActive && (
                      <span className="text-[10px] bg-sky-100 text-sky-900 border border-sky-300 font-black px-2 py-0.5 rounded-full">
                        +ОПЫТ!
                      </span>
                    )}
                  </div>
                  {soundEnabled && (
                    <button
                      type="button"
                      data-testid="classic-bubble-speak-btn"
                      aria-label={
                        isDictationActive && !waitingForConfirmation && !freeDictationResult
                          ? 'Послушать фразу диктанта'
                          : 'Озвучить сообщение котика'
                      }
                      onClick={(e) => {
                        e.currentTarget.blur();
                        if (isDictationActive && !waitingForConfirmation && !freeDictationResult) {
                          playCustomOrSpeech(currentWord);
                        } else if (isDictationActive) {
                          speakRussianText(message);
                        } else {
                          playCustomOrSpeech(message);
                        }
                      }}
                      className="p-1 text-slate-400 hover:text-orange-600 rounded-lg transition ml-auto"
                      title={
                        isDictationActive && !waitingForConfirmation && !freeDictationResult
                          ? 'Послушать фразу диктанта (Alt + 1)'
                          : 'Озвучить котика (Alt + 2)'
                      }
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <p data-testid="classic-cat-message" className="text-slate-700 text-sm font-medium leading-snug">
                  {message}
                </p>
              </div>
            </div>

            {/* Quick Action Buttons: Col 1 = Sport, Math, Riddles; Col 2 (to the right of Sport & Math) = Guided Blind Dictation & Free Writing Dictation */}
            <div className="flex items-start gap-2 self-end mb-1">
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    triggerSport();
                  }}
                  aria-label="Спорт"
                  className="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-gradient-to-tr from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 text-white flex items-center justify-center text-lg shadow-sm border border-emerald-300 transition-all transform hover:scale-110 active:scale-95 cursor-pointer"
                  title="спорт"
                >
                  <span>🏃</span>
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    triggerMath();
                  }}
                  aria-label="Математика"
                  className="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-gradient-to-tr from-purple-500 to-indigo-500 hover:from-purple-600 hover:to-indigo-600 text-white flex items-center justify-center text-lg shadow-sm border border-purple-300 transition-all transform hover:scale-110 active:scale-95 cursor-pointer"
                  title="математика"
                >
                  <span>🧮</span>
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    triggerRiddle();
                  }}
                  aria-label="Загадки"
                  className="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-gradient-to-tr from-amber-400 to-orange-400 hover:from-amber-500 hover:to-orange-500 text-white flex items-center justify-center text-lg shadow-sm border border-amber-300 transition-all transform hover:scale-110 active:scale-95 cursor-pointer"
                  title="загадки"
                >
                  <span>🧩</span>
                </button>
              </div>

              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  data-testid="classic-dictation-guided-btn"
                  aria-label="Диктант на слух: скрытые буквы"
                  aria-pressed={dictationFormat === 'guided'}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    startDictationMode('guided');
                  }}
                  className={`w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-gradient-to-tr from-sky-500 to-blue-600 hover:from-sky-600 hover:to-blue-700 text-white flex items-center justify-center text-lg shadow-sm border transition-all transform hover:scale-110 active:scale-95 cursor-pointer ${
                    dictationFormat === 'guided'
                      ? 'border-amber-300 ring-4 ring-sky-300/80 scale-105'
                      : 'border-sky-300'
                  }`}
                  title="Диктант на слух: скрытые буквы (звёздочки и подсказки)"
                >
                  <span>🎧</span>
                </button>

                <button
                  type="button"
                  data-testid="classic-dictation-free-btn"
                  aria-label="Свободный диктант на слух с проверкой ошибок"
                  aria-pressed={dictationFormat === 'free'}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    startDictationMode('free');
                  }}
                  className={`w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-gradient-to-tr from-pink-500 to-rose-500 hover:from-pink-600 hover:to-rose-600 text-white flex items-center justify-center text-lg shadow-sm border transition-all transform hover:scale-110 active:scale-95 cursor-pointer ${
                    dictationFormat === 'free'
                      ? 'border-amber-300 ring-4 ring-pink-300/80 scale-105'
                      : 'border-pink-300'
                  }`}
                  title="Свободный диктант на слух: пишешь как слышишь, проверка ошибок по Enter"
                >
                  <span>📝</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Word Input Arena */}
        <div className="w-full bg-white rounded-3xl p-5 sm:p-7 shadow-md border-2 border-slate-200 flex flex-col items-center justify-center relative min-h-[160px]">
          {/* Activity Badge for 2x XP + Open 1 Letter button for Riddles */}
          {isDoubleXp && (
            <div className="mb-2 flex items-center justify-center gap-2 flex-wrap">
              <div className="px-3 py-1 bg-gradient-to-r from-amber-100 to-orange-100 border border-amber-300 rounded-full text-xs font-black text-amber-900 flex items-center gap-1.5 shadow-sm">
                <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                <span>
                  {activityType === 'sport' ? 'Спортивное задание' : activityType === 'riddle' ? 'Загадка от котика' : 'Математический пример'} — 2x ОПЫТ!
                </span>
              </div>
              {activityType === 'riddle' &&
                !waitingForConfirmation &&
                Math.max(riddleHintCount, typedChars.length) < currentWord.length && (
                    <button
                      type="button"
                      data-testid="classic-riddle-hint-btn"
                      onClick={() => {
                        const nextHint = Math.min(currentWord.length, Math.max(riddleHintCount, typedChars.length) + 1);
                        setRiddleHintCount(nextHint);
                        publishTeacherPetCommand({
                          petActivityType: 'riddle',
                          petDictationFormat: 'off',
                          petCategory: 'RIDDLE',
                          petIsRandomMode: isRandomMode,
                          petCurrentWord: currentWord,
                          petRiddleHintCount: nextHint,
                          petIsDoubleXp: true,
                        });
                      }}
                      className="px-3 py-1 rounded-full bg-amber-300 hover:bg-amber-400 text-amber-950 border border-amber-400 text-xs font-black transition transform active:scale-95 cursor-pointer shadow-xs"
                      title="Открыть следующую букву ответа"
                    >
                      💡 Открыть букву
                    </button>
                )}
            </div>
          )}

          {/* Dictation Header Bar (Mode Badge, Open 1 Letter button for Guided Dictation, Listen button, and Exit pill) */}
          {isDictationActive && (
            <div className="mb-3 flex items-center justify-center gap-2 flex-wrap">
              <div
                className={`px-3 py-1 rounded-full text-xs font-black flex items-center gap-1.5 shadow-xs border ${
                  activityType === 'dictation_guided'
                    ? 'bg-sky-50 border-sky-300 text-sky-900'
                    : 'bg-pink-50 border-pink-300 text-pink-900'
                }`}
              >
                <span>{activityType === 'dictation_guided' ? '🎧' : '📝'}</span>
                <span>
                  {activityType === 'dictation_guided'
                    ? 'Диктант на слух (звёздочки) — +ОПЫТ!'
                    : 'Свободный диктант (проверка ошибок) — +ОПЫТ!'}
                </span>
              </div>

              {activityType === 'dictation_guided' &&
                !waitingForConfirmation &&
                Math.max(dictationRevealedCount, typedChars.length) < currentWord.length && (
                  <button
                    type="button"
                    data-testid="classic-dictation-hint-btn"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      handleRevealNextDictationLetter();
                    }}
                    className="px-3 py-1 rounded-full bg-amber-300 hover:bg-amber-400 text-amber-950 border border-amber-400 text-xs font-black transition transform active:scale-95 cursor-pointer shadow-xs"
                    title="Открыть следующую букву фразы"
                  >
                    💡 Открыть букву
                  </button>
                )}

              <button
                type="button"
                data-testid="classic-dictation-exit-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  exitDictationMode();
                }}
                className="px-2.5 py-1 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 border border-slate-200 text-xs font-bold transition cursor-pointer"
                title="Вернуться в обычный режим с видимыми буквами"
              >
                ✕ Обычный режим
              </button>
            </div>
          )}

          {activityType === 'dictation_free' ? (
            /* Free-Writing Dictation Arena: child writes freely and presses Enter to check */
            <div className="w-full flex flex-col items-center gap-3">
              {!freeDictationResult ? (
                <>
                  <div className="w-full flex items-center justify-center gap-2 sm:gap-3 flex-wrap">
                    <button
                      type="button"
                      data-testid="classic-free-dictation-listen-btn"
                      onClick={(e) => {
                        e.currentTarget.blur();
                        playCustomOrSpeech(currentWord);
                      }}
                      className="px-4 py-2.5 rounded-2xl bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 font-black text-xs sm:text-sm flex items-center gap-1.5 transition cursor-pointer shadow-2xs"
                      title="Послушать слово или фразу ещё раз (Alt + 1)"
                    >
                      <Volume2 className="w-5 h-5" />
                      <span>Послушать</span>
                    </button>

                    <div
                      data-testid="classic-free-dictation-display"
                      translate="no"
                      className="notranslate min-w-[220px] sm:min-w-[320px] max-w-full px-5 py-3 rounded-2xl bg-slate-50 border-2 border-pink-300 text-3xl sm:text-5xl font-mono font-black tracking-widest text-center text-slate-900 min-h-[68px] flex items-center justify-center break-all shadow-inner"
                    >
                      {freeDictationText ? (
                        <span>
                          {freeDictationText}
                          <span className="inline-block w-1 h-8 sm:h-10 bg-pink-500 ml-1 align-middle animate-pulse" />
                        </span>
                      ) : (
                        <span className="text-base sm:text-lg font-sans font-bold text-slate-400 tracking-normal">
                          Пиши с клавиатуры то, что услышал...
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      data-testid="classic-free-dictation-backspace-btn"
                      onClick={(e) => {
                        e.currentTarget.blur();
                        handleFreeDictationBackspace();
                      }}
                      disabled={!freeDictationText}
                      aria-label="Стереть последнюю букву"
                      className="px-3 py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-slate-700 border border-slate-200 font-black text-sm transition cursor-pointer"
                      title="Стереть последнюю букву (Backspace)"
                    >
                      ⌫
                    </button>

                    <button
                      type="button"
                      data-testid="classic-free-dictation-submit-btn"
                      onClick={(e) => {
                        e.currentTarget.blur();
                        submitFreeDictation();
                      }}
                      disabled={!freeDictationText.trim()}
                      className="px-5 py-2.5 rounded-2xl bg-gradient-to-r from-pink-500 to-rose-500 hover:from-pink-600 hover:to-rose-600 disabled:opacity-40 text-white font-black text-sm shadow-md transition transform hover:scale-105 active:scale-95 cursor-pointer"
                      title="Проверить диктант (Enter)"
                    >
                      ✓ Проверить (Enter)
                    </button>
                  </div>
                </>
              ) : (
                /* Reading-mode style color-coded evaluation panel */
                <div
                  data-testid="classic-dictation-evaluation"
                  className={`w-full max-w-2xl rounded-2xl p-4 sm:p-5 border-2 flex flex-col gap-3 shadow-sm ${
                    freeDictationResult.isPerfect
                      ? 'bg-emerald-50/70 border-emerald-300'
                      : freeDictationResult.isPassed
                      ? 'bg-amber-50/70 border-amber-300'
                      : 'bg-rose-50/70 border-rose-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap min-w-0 flex-1">
                      <span
                        data-testid="classic-dictation-accuracy-badge"
                        className={`px-3 py-1 rounded-full text-sm font-black shadow-2xs shrink-0 ${
                          freeDictationResult.accuracyPercent >= 90
                            ? 'bg-emerald-500 text-white'
                            : freeDictationResult.accuracyPercent >= 60
                            ? 'bg-amber-400 text-amber-950'
                            : 'bg-rose-500 text-white'
                        }`}
                      >
                        Точность: {freeDictationResult.accuracyPercent}%
                      </span>
                      <span className="text-sm font-black text-slate-800">
                        {freeDictationResult.summary}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => playCustomOrSpeech(currentWord)}
                      className="p-2 rounded-xl bg-white/90 hover:bg-white text-sky-600 border border-slate-200 transition cursor-pointer shrink-0"
                      title="Послушать правильное слово (Alt + 1)"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Typed vs Expected color-coded letter tiles (same visual language as Reading mode) */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="bg-white/95 rounded-xl p-3 border border-slate-200">
                      <div className="text-[11px] font-black uppercase text-slate-500 mb-1.5">
                        Ты написал:
                      </div>
                      <div
                        translate="no"
                        className="notranslate flex items-center flex-wrap gap-1 font-mono text-xl sm:text-2xl font-black"
                      >
                        {freeDictationResult.typedChars.map((item, idx) => (
                          <span
                            key={idx}
                            className={`inline-flex items-center justify-center min-w-[26px] h-9 px-1.5 rounded-lg border ${
                              item.char === ' '
                                ? 'bg-slate-100 border-slate-200 text-slate-400 min-w-[16px]'
                                : item.status === 'correct'
                                ? 'bg-emerald-100 border-emerald-300 text-emerald-800'
                                : item.status === 'extra'
                                ? 'bg-rose-100 border-rose-300 text-rose-700 line-through'
                                : 'bg-amber-100 border-amber-300 text-amber-900'
                            }`}
                          >
                            {item.char === ' ' ? '␣' : item.char}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="bg-white/95 rounded-xl p-3 border border-slate-200">
                      <div className="text-[11px] font-black uppercase text-slate-500 mb-1.5">
                        Правильно:
                      </div>
                      <div
                        translate="no"
                        className="notranslate flex items-center flex-wrap gap-1 font-mono text-xl sm:text-2xl font-black"
                      >
                        {freeDictationResult.expectedChars.map((item, idx) => (
                          <span
                            key={idx}
                            className={`inline-flex items-center justify-center min-w-[26px] h-9 px-1.5 rounded-lg border ${
                              item.char === ' '
                                ? 'bg-slate-100 border-slate-200 text-slate-400 min-w-[16px]'
                                : item.status === 'correct'
                                ? 'bg-emerald-100 border-emerald-300 text-emerald-800'
                                : item.status === 'missing'
                                ? 'bg-rose-100 border-rose-300 text-rose-700 ring-1 ring-rose-300'
                                : 'bg-amber-100 border-amber-300 text-amber-900'
                            }`}
                          >
                            {item.char === ' ' ? '␣' : item.char}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Color Legend */}
                  <div className="flex items-center gap-3 flex-wrap text-[11px] font-bold text-slate-600">
                    <span className="flex items-center gap-1">
                      <span className="w-3 h-3 rounded bg-emerald-200 border border-emerald-400 inline-block" /> верно
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="w-3 h-3 rounded bg-amber-200 border border-amber-400 inline-block" /> заменить букву
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="w-3 h-3 rounded bg-rose-200 border border-rose-400 inline-block" /> пропущена / лишняя
                    </span>
                  </div>

                  {/* Detailed Russian Correction Tips */}
                  {freeDictationResult.tips.length > 0 && (
                    <div className="bg-white/95 rounded-xl p-3 border border-slate-200 flex flex-col gap-1">
                      {freeDictationResult.tips.map((tip, idx) => (
                        <p key={idx} className="text-xs sm:text-sm font-bold text-slate-700 leading-snug">
                          • {tip}
                        </p>
                      ))}
                    </div>
                  )}

                  {/* Action Buttons */}
                  <div className="flex items-center justify-end gap-2 flex-wrap pt-1">
                    {!freeDictationResult.isPerfect && (
                      <button
                        type="button"
                        data-testid="classic-free-dictation-retry-btn"
                        onClick={(e) => {
                          e.currentTarget.blur();
                          retryFreeDictation();
                        }}
                        className="px-4 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-xs sm:text-sm font-black transition cursor-pointer"
                      >
                        🔄 Попробовать ещё
                      </button>
                    )}
                    <button
                      type="button"
                      data-testid="classic-free-dictation-next-btn"
                      onClick={(e) => {
                        e.currentTarget.blur();
                        handleNextWord();
                      }}
                      className="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs sm:text-sm font-black shadow-md transition transform hover:scale-105 active:scale-95 flex items-center gap-1.5 cursor-pointer"
                    >
                      <span>Дальше (Enter)</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-3 sm:gap-5 flex-wrap justify-center">
              
              {/* Audio Voice recording (Alt+3) */}
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  handleRecordToggle();
                }}
                className={`p-2.5 rounded-full transition border ${
                  isRecording
                    ? 'bg-rose-100 text-rose-600 border-rose-300 animate-pulse'
                    : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100'
                }`}
                title={isRecording ? 'Остановить запись (Alt + 3)' : 'Записать свой голос (Alt + 3)'}
              >
                {isRecording ? <Square className="w-5 h-5 fill-current" /> : <Mic className="w-5 h-5" />}
              </button>

              {/* Restart Word from beginning (Alt+4) */}
              <button
                type="button"
                data-testid="classic-restart-word-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  typedCharsRef.current = '';
                  setTypedChars('');
                  setDictationRevealedCount(0);
                  consecutiveMissesRef.current = 0;
                  dictationHintsUsedRef.current = 0;
                  wordHadErrorRef.current = false;
                  setHintKey(null);
                  setHintTimerResetTick(t => t + 1);
                  setWaitingForConfirmation(false);
                  publishTeacherPetCommand({
                    petActivityType: activityType,
                    petDictationFormat: dictationFormat,
                    petCategory: currentCategory,
                    petIsRandomMode: isRandomMode,
                    petCurrentWord: currentWord,
                    petMessage: message,
                    petDictationRevealedCount: 0,
                    petRiddleHintCount: 1,
                    petIsDoubleXp: isDoubleXp,
                  });
                }}
                className="p-2.5 rounded-full bg-slate-50 text-slate-500 border border-slate-200 hover:bg-slate-100 hover:text-slate-800 transition"
                title="Написать слово сначала (Alt + 4)"
              >
                <RotateCcw className="w-5 h-5" />
              </button>

              {/* Word Display */}
              <div
                data-testid="classic-word-display"
                data-word-length={currentWord.length}
                translate="no"
                className="notranslate text-4xl sm:text-6xl font-mono font-black tracking-widest text-center select-none"
              >
                {waitingForConfirmation ? (
                  <span translate="no" className="notranslate text-emerald-500 animate-fade-in-up tracking-wider">
                    {formatSyllables(currentWord)}
                  </span>
                ) : (
                  currentWord.split('').map((char, index) => {
                    const revealedRiddleCount = Math.max(riddleHintCount, typedChars.length);
                    const isHiddenRiddleLetter =
                      activityType === 'riddle' && index >= revealedRiddleCount && char !== ' ';
                    const revealedDictationCount = Math.max(dictationRevealedCount, typedChars.length);
                    const isHiddenDictationLetter =
                      activityType === 'dictation_guided' && index >= revealedDictationCount && char !== ' ';
                    let colorClass = "text-slate-300 border-b-4 border-transparent";
                    if (index < typedChars.length) colorClass = "text-emerald-500 border-b-4 border-transparent";
                    else if (index === typedChars.length) colorClass = "text-slate-900 border-b-4 border-orange-400";
                    const displayedChar =
                      char === ' '
                        ? '\u00A0'
                        : isHiddenDictationLetter
                        ? '*'
                        : isHiddenRiddleLetter
                        ? '•'
                        : char;
                    return (
                      <span
                        key={index}
                        data-testid={`classic-word-char-${index}`}
                        translate="no"
                        className={`notranslate inline-block px-[1px] ${colorClass} transition-colors duration-100`}
                      >
                        {displayedChar}
                      </span>
                    );
                  })
                )}
              </div>

              {/* Listen / Next Button */}
              {waitingForConfirmation ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    handleNextWord();
                  }}
                  className="bg-emerald-500 hover:bg-emerald-600 text-white font-black p-3.5 rounded-2xl shadow-lg transition transform hover:scale-110 active:scale-95 animate-bounce"
                  title="Следующее слово (Enter)"
                >
                  <ArrowRight className="w-7 h-7" />
                </button>
              ) : (
                soundEnabled && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      playCustomOrSpeech(currentWord);
                    }}
                    className={`p-3 rounded-2xl transition ${
                      activityType === 'dictation_guided'
                        ? 'bg-sky-50 text-sky-600 hover:bg-sky-100 border border-sky-200'
                        : 'text-blue-500 hover:bg-blue-50'
                    }`}
                    title="Озвучить слово (Alt + 1)"
                  >
                    <Volume2 className="w-6 h-6" />
                  </button>
                )
              )}
            </div>
          )}

          {/* Quick theme buttons below input: Random mode button strictly placed next to Food */}
          <div className="flex items-center gap-1.5 flex-wrap justify-center mt-4">
            <button
              type="button"
              onClick={selectRandomMode}
              className={`px-3 py-1 rounded-lg text-xs font-bold border transition flex items-center gap-1 ${
                isRandomMode
                  ? 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white border-purple-700 shadow-sm'
                  : 'bg-purple-50 text-purple-700 hover:bg-purple-100 border-purple-200'
              }`}
              title="Случайный режим: чередование тем (6: загадка, 8: пример, 10: спорт)"
            >
              <span>🎲</span> Случайный
            </button>
            <button
              type="button"
              onClick={() => selectSingleCategory('HUNGER')}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition ${
                !isRandomMode && currentCategory === 'HUNGER'
                  ? 'bg-orange-500 text-white border-orange-600 shadow-sm'
                  : 'bg-orange-50 text-orange-700 hover:bg-orange-100 border-orange-200'
              }`}
            >
              🍖 Еда
            </button>
            <button
              type="button"
              onClick={() => selectSingleCategory('LOVE')}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition ${
                !isRandomMode && currentCategory === 'LOVE'
                  ? 'bg-rose-500 text-white border-rose-600 shadow-sm'
                  : 'bg-rose-50 text-rose-700 hover:bg-rose-100 border-rose-200'
              }`}
            >
              ❤️ Любовь
            </button>
            <button
              type="button"
              onClick={() => selectSingleCategory('SLEEP')}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition ${
                !isRandomMode && currentCategory === 'SLEEP'
                  ? 'bg-blue-500 text-white border-blue-600 shadow-sm'
                  : 'bg-blue-50 text-blue-700 hover:bg-blue-100 border-blue-200'
              }`}
            >
              💤 Сон
            </button>
            <button
              type="button"
              onClick={() => selectSingleCategory('CLEAN')}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition ${
                !isRandomMode && currentCategory === 'CLEAN'
                  ? 'bg-cyan-500 text-white border-cyan-600 shadow-sm'
                  : 'bg-cyan-50 text-cyan-700 hover:bg-cyan-100 border-cyan-200'
              }`}
            >
              🚿 Мыть
            </button>
            <button
              type="button"
              onClick={() => selectSingleCategory('HAPPINESS')}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition ${
                !isRandomMode && currentCategory === 'HAPPINESS'
                  ? 'bg-amber-500 text-white border-amber-600 shadow-sm'
                  : 'bg-amber-50 text-amber-700 hover:bg-amber-100 border-amber-200'
              }`}
            >
              ⚽ Игра
            </button>
            <button
              type="button"
              title="Ввести своё слово (Alt + 5)"
              onClick={() => {
                setIsRandomMode(false);
                setRandomWordCounter(0);
                setActiveRiddle(null);
                setActiveSportExercise(null);
                setIsDoubleXp(false);
                setIsQuizMode(false);
                setShowCustomInput(true);
              }}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition ${
                !isRandomMode && currentCategory === 'CUSTOM'
                  ? 'bg-purple-600 text-white border-purple-700 shadow-sm'
                  : 'bg-purple-50 text-purple-700 hover:bg-purple-100 border-purple-200'
              }`}
            >
              ✍️ Своё
            </button>
          </div>
        </div>

        {/* Custom Word Modal */}
        {showCustomInput && (
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"
            onClick={() => setShowCustomInput(false)}
          >
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (customInputValue.trim()) {
                  pickWord('CUSTOM', customInputValue.trim(), undefined, { forceRandomMode: false });
                  setShowCustomInput(false);
                  setCustomInputValue('');
                }
              }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-3xl p-6 max-w-sm w-full shadow-2xl border border-slate-200"
            >
              <h3 className="text-lg font-bold text-slate-800 mb-3 flex items-center gap-2">
                <PenTool className="w-5 h-5 text-purple-600" />
                Введи своё слово или фразу
              </h3>
              <input
                ref={customInputRef}
                data-testid="classic-custom-word-input"
                type="text"
                autoFocus
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
                value={customInputValue}
                onChange={(e) => setCustomInputValue(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.preventDefault();
                    setShowCustomInput(false);
                  }
                }}
                placeholder="СЛОВО ИЛИ ФРАЗА"
                className="w-full border-2 border-purple-300 rounded-2xl px-4 py-2.5 text-lg font-mono uppercase focus:border-purple-600 focus:outline-none mb-3"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCustomInput(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  data-testid="classic-custom-word-submit"
                  className="px-5 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold shadow-md cursor-pointer"
                >
                  Готово
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Virtual Keyboard */}
        <VirtualKeyboard
          currentExpectedChar={expectedChar}
          hintKey={hintKey}
          onKeyPress={handleCharInput}
          isMobileMode={isMobileMode}
          onToggleMobileMode={onToggleMobileMode}
          kbScale={kbScale}
          onSetKbScale={onSetKbScale}
          disabled={waitingForConfirmation || (activityType === 'dictation_free' && Boolean(freeDictationResult))}
        />
      </div>
    </div>
  );
};
