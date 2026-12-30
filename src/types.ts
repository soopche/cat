export type AppMode = 
  | 'classic_pet' 
  | 'speed_text' 
  | 'word_goal' 
  | 'letter_sprint' 
  | 'cat_chat'
  | 'global_chat'
  | 'reading';

export type CatLevel = 
  | 'baby' 
  | 'kitten' 
  | 'teen' 
  | 'adult' 
  | 'grown'
  | 'smart' 
  | 'master'
  | 'cosmic';

export type CatAction = 
  | 'idle' 
  | 'eating' 
  | 'sleeping' 
  | 'dance' 
  | 'jump' 
  | 'run' 
  | 'shake' 
  | 'love' 
  | 'bow' 
  | 'spin' 
  | 'sway' 
  | 'blink' 
  | 'lying'
  | 'smart'
  | 'magic'
  | 'playing'
  | 'talk';

export interface PetStats {
  hunger: number;
  sleep: number;
  clean: number;
  happiness: number;
  intelligence: number;
}

export interface AchievementItem {
  id: string;
  title: string;
  description: string;
  icon: string;
  xpReward: number;
  isUnlocked: boolean;
  isClaimed?: boolean;
  currentProgress?: number;
  targetProgress?: number;
  category?: 'daily' | 'longterm';
}

export interface QuestProgressCounters {
  // Daily counters (reset each day YYYY-MM-DD)
  dailyDate: string;
  dailyWords: number;
  dailyFeedings: number;
  dailyCareActions: number;
  dailyRiddlesMathSport: number;
  dailyMarathons: number;
  dailySpeedTexts: number;
  dailySprintLetters: number;
  dailyChatMessages: number;
  // Long-term cumulative counters
  totalWords: number;
  totalMarathons: number;
  totalSpeedTexts: number;
  totalSprintLetters: number;
  totalRiddles: number;
  totalMath: number;
  totalSport: number;
  totalFeedings: number;
  totalWashings: number;
  totalSleeps: number;
  totalPlays: number;
  totalChats: number;
  maxWpm: number;
  highAccuracyTexts: number;
  recordsSaved: number;
  learnedAlphabetLetters?: string;
  rewardGoalWords?: number;
  rewardGoalCelebrated?: number;
  rewardWordsOffset?: number;
  dailyReadingWords?: number;
  totalReadingWords?: number;
  totalReadingTexts?: number;
  dailyDictationWords?: number;
  totalDictationWords?: number;
  totalPerfectDictations?: number;
}

export interface TypingResult {
  wpm: number;
  cpm: number;
  accuracy: number;
  wordsCount: number;
  timeSeconds: number;
  errorsCount: number;
}

export interface ChatMessage {
  id: string;
  sender: 'user' | 'cat';
  text: string;
  timestamp: number;
}

export interface CatLetter {
  id: string;
  statType: 'hunger' | 'clean' | 'happiness' | 'sleep' | 'intelligence';
  title: string;
  text: string;
  actionText: string;
  categoryToOpen: string;
}
