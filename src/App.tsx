import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  AppSidebar
} from './components/AppSidebar';
import {
  TopFocusBar
} from './components/TopFocusBar';
import { 
  ClassicPetMode 
} from './components/ClassicPetMode';
import { 
  SpeedTextMode 
} from './components/SpeedTextMode';
import { 
  WordGoalMode 
} from './components/WordGoalMode';
import { 
  LetterSprintMode 
} from './components/LetterSprintMode';
import { 
  CatChatMode,
  CoopChatMessageItem
} from './components/CatChatMode';
import {
  GlobalCoopChatMode
} from './components/GlobalCoopChatMode';
import {
  CoopBar
} from './components/CoopBar';
import {
  StudyBar,
  TeacherNotificationBannerItem
} from './components/StudyBar';
import { 
  LeaderboardModal 
} from './components/LeaderboardModal';
import { 
  DailyQuestsModal 
} from './components/DailyQuestsModal';
import { 
  GrowthWardrobeModal 
} from './components/GrowthWardrobeModal';
import { 
  HelpModal 
} from './components/HelpModal';
import { 
  AppMode, 
  CatLevel, 
  PetStats, 
  QuestProgressCounters 
} from './types';
import { 
  auth, 
  loginWithGoogle, 
  logoutUser, 
  saveScoreRecord, 
  saveUserProfile, 
  loadUserProfile, 
  testConnection, 
  ScoreRecord 
} from './firebase';
import { 
  onAuthStateChanged, 
  User 
} from 'firebase/auth';
import { 
  playAlarmBeep, 
  playCorrectBeep,
  playSuccessFanfare, 
  launchBigCelebration,
  speakRussianText
} from './utils/soundAndEffects';
import {
  getCatLevelFromXp,
  getTodayLocalDateString,
  createInitialQuestCounters,
  evaluateAllQuests,
  CAT_STAGE_THRESHOLDS,
  parseLearnedAlphabetLetters,
  addLearnedAlphabetLetter,
  mergeLearnedAlphabetLetters,
  DEFAULT_DAILY_REWARD_GOAL,
  REWARD_GOAL_PRESETS,
  sanitizeRewardGoalWords,
  evaluateDailyRewardGoal
} from './data/quests';
import {
  MqttCoopRoomManager,
  MqttGlobalLobbyManager,
  GlobalLobbyPlayer,
  GlobalLobbyChatMessage,
  CoopPlayerState,
  CoopGameConfig,
  CoopRoomEvent,
  CoopActiveMode,
  PetDictationFormat,
  RoomParticipantRole,
  TeacherNotificationTone,
  VoiceChunkPacket,
  generateTwoDigitRoomCode,
  getOrCreateSessionPlayerId,
  findOrCreateRandomRoom,
  saveActiveRoomSession,
  loadActiveRoomSession,
  clearActiveRoomSession
} from './utils/mqttCoopRoom';
import {
  createPetSyncNonce,
  isValidCatLevel,
  resolveEffectiveStudyCatLevel,
} from './utils/studyPetSync';
import {
  SpeedTextChunkMode,
  isValidSpeedChunkMode,
} from './utils/textDictationChunks';
import { LiveVoiceCommunicator } from './utils/liveVoiceChat';
import { Play, Pause, StopCircle } from 'lucide-react';

const ReadingHubMode = React.lazy(() => import('./components/reading/ReadingHubMode'));

const LOCAL_SAVE_KEY = 'typecat_save_v32';

const EMPTY_PET_STATS: PetStats = {
  hunger: 0,
  sleep: 0,
  clean: 0,
  happiness: 0,
  intelligence: 0
};

const ILLUSTRATED_CHARACTER_LEVELS = new Set<CatLevel>(['baby', 'kitten', 'teen', 'adult', 'grown', 'smart', 'master', 'cosmic']);

function clampDisplayLevelToUnlocked(desired: CatLevel | string | undefined, xp: number, fallback: CatLevel): CatLevel {
  if (!desired) return fallback;
  const stageObj = CAT_STAGE_THRESHOLDS.find(s => s.level === desired);
  if (!stageObj) return fallback;
  if (ILLUSTRATED_CHARACTER_LEVELS.has(stageObj.level)) return stageObj.level;
  return xp >= stageObj.requiredXp ? stageObj.level : fallback;
}

interface InitialLocalSave {
  stats: PetStats;
  statsDate: string;
  xp: number;
  level: CatLevel;
  displayLevel: CatLevel;
  hasUnlockedAllAges: boolean;
  wordsTypedCount: number;
  streakDays: number;
  lastActiveDate: string;
  soundEnabled: boolean;
  kbScale: number;
  rewardSeconds: number;
  claimedQuestIds: string[];
  unlockedQuestIds: string[];
  questCounters: QuestProgressCounters;
  localRecords: ScoreRecord[];
  playerName: string;
}

function loadInitialLocalSave(): InitialLocalSave {
  const todayStr = getTodayLocalDateString();
  const defaults: InitialLocalSave = {
    stats: { ...EMPTY_PET_STATS },
    statsDate: todayStr,
    xp: 0,
    level: 'baby',
    displayLevel: 'baby',
    hasUnlockedAllAges: false,
    wordsTypedCount: 0,
    streakDays: 1,
    lastActiveDate: todayStr,
    soundEnabled: true,
    kbScale: 1,
    rewardSeconds: 0,
    claimedQuestIds: [],
    unlockedQuestIds: [],
    questCounters: createInitialQuestCounters(todayStr),
    localRecords: [],
    playerName: ''
  };

  try {
    const raw = localStorage.getItem(LOCAL_SAVE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);

    const xp = typeof parsed.xp === 'number' ? parsed.xp : defaults.xp;
    const computedLevel = getCatLevelFromXp(xp);
    // Only unlock all ages when reaching the true maximum 8th stage (30000 XP)
    const hasUnlockedAllAges = computedLevel === 'cosmic';
    const displayLevel: CatLevel = clampDisplayLevelToUnlocked(parsed.displayLevel, xp, computedLevel);

    // Migrate legacy achievements array if present
    const legacyClaimed: string[] = [];
    const legacyUnlocked: string[] = [];
    if (Array.isArray(parsed.achievements)) {
      for (const a of parsed.achievements) {
        if (a && a.id) {
          if (a.isUnlocked) legacyUnlocked.push(a.id);
          if (a.isClaimed) legacyClaimed.push(a.id);
        }
      }
    }

    const claimedQuestIds = Array.from(
      new Set([...(Array.isArray(parsed.claimedQuestIds) ? parsed.claimedQuestIds : []), ...legacyClaimed])
    );
    const unlockedQuestIds = Array.from(
      new Set([...(Array.isArray(parsed.unlockedQuestIds) ? parsed.unlockedQuestIds : []), ...legacyUnlocked])
    );

    const savedCounters = parsed.questCounters || {};
    const isSameCounterDay = savedCounters.dailyDate === todayStr;
    const wordsTypedCount = typeof parsed.wordsTypedCount === 'number' ? parsed.wordsTypedCount : 0;

    const questCounters: QuestProgressCounters = {
      dailyDate: todayStr,
      dailyWords: isSameCounterDay ? Number(savedCounters.dailyWords || 0) : 0,
      dailyFeedings: isSameCounterDay ? Number(savedCounters.dailyFeedings || 0) : 0,
      dailyCareActions: isSameCounterDay ? Number(savedCounters.dailyCareActions || 0) : 0,
      dailyRiddlesMathSport: isSameCounterDay ? Number(savedCounters.dailyRiddlesMathSport || 0) : 0,
      dailyMarathons: isSameCounterDay ? Number(savedCounters.dailyMarathons || 0) : 0,
      dailySpeedTexts: isSameCounterDay ? Number(savedCounters.dailySpeedTexts || 0) : 0,
      dailySprintLetters: isSameCounterDay ? Number(savedCounters.dailySprintLetters || 0) : 0,
      dailyChatMessages: isSameCounterDay ? Number(savedCounters.dailyChatMessages || 0) : 0,
      totalWords: Math.max(wordsTypedCount, Number(savedCounters.totalWords || 0)),
      totalMarathons: Number(savedCounters.totalMarathons || 0),
      totalSpeedTexts: Number(savedCounters.totalSpeedTexts || 0),
      totalSprintLetters: Number(savedCounters.totalSprintLetters || 0),
      totalRiddles: Number(savedCounters.totalRiddles || 0),
      totalMath: Number(savedCounters.totalMath || 0),
      totalSport: Number(savedCounters.totalSport || 0),
      totalFeedings: Number(savedCounters.totalFeedings || 0),
      totalWashings: Number(savedCounters.totalWashings || 0),
      totalSleeps: Number(savedCounters.totalSleeps || 0),
      totalPlays: Number(savedCounters.totalPlays || 0),
      totalChats: Number(savedCounters.totalChats || 0),
      maxWpm: Number(savedCounters.maxWpm || 0),
      highAccuracyTexts: Number(savedCounters.highAccuracyTexts || 0),
      recordsSaved: Number(savedCounters.recordsSaved || (Array.isArray(parsed.localRecords) ? parsed.localRecords.length : 0)),
      learnedAlphabetLetters: typeof savedCounters.learnedAlphabetLetters === 'string' ? savedCounters.learnedAlphabetLetters : '',
      rewardGoalWords: sanitizeRewardGoalWords(savedCounters.rewardGoalWords),
      rewardGoalCelebrated: isSameCounterDay ? Number(savedCounters.rewardGoalCelebrated || 0) : 0,
      rewardWordsOffset: isSameCounterDay ? Number(savedCounters.rewardWordsOffset || 0) : 0,
      dailyReadingWords: isSameCounterDay ? Number(savedCounters.dailyReadingWords || 0) : 0,
      totalReadingWords: Number(savedCounters.totalReadingWords || 0),
      totalReadingTexts: Number(savedCounters.totalReadingTexts || 0),
    };

    // Check if user entered today or on a different day:
    // Same day (e.g., 7 AM and 9 PM today): keep exact scales from exit!
    // Different day: all scales start at 0% (empty)!
    const savedStatsDate = parsed.statsDate || parsed.lastActiveDate || savedCounters.dailyDate;
    const isSameStatsDay = savedStatsDate === todayStr;
    const stats: PetStats = isSameStatsDay && parsed.stats
      ? {
          hunger: Number(parsed.stats.hunger ?? 0),
          sleep: Number(parsed.stats.sleep ?? 0),
          clean: Number(parsed.stats.clean ?? 0),
          happiness: Number(parsed.stats.happiness ?? 0),
          intelligence: Number(parsed.stats.intelligence ?? 0),
        }
      : { ...EMPTY_PET_STATS };

    // Update streak if user returns on a new day
    let streakDays = typeof parsed.streakDays === 'number' ? parsed.streakDays : 1;
    const lastActiveDate = parsed.lastActiveDate || todayStr;
    if (lastActiveDate !== todayStr) {
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      const yesterdayStr = getTodayLocalDateString(yesterday);
      if (lastActiveDate === yesterdayStr) {
        streakDays += 1;
      }
    }

    return {
      stats,
      statsDate: todayStr,
      xp,
      level: computedLevel,
      displayLevel,
      hasUnlockedAllAges,
      wordsTypedCount,
      streakDays,
      lastActiveDate: todayStr,
      soundEnabled: parsed.soundEnabled !== undefined ? Boolean(parsed.soundEnabled) : true,
      kbScale: typeof parsed.kbScale === 'number' ? parsed.kbScale : 1,
      rewardSeconds: typeof parsed.rewardSeconds === 'number' ? parsed.rewardSeconds : 0,
      claimedQuestIds,
      unlockedQuestIds,
      questCounters,
      localRecords: Array.isArray(parsed.localRecords) ? parsed.localRecords : [],
      playerName: typeof parsed.playerName === 'string' ? parsed.playerName : ''
    };
  } catch (e) {
    console.error('Local save load error:', e);
    return defaults;
  }
}

export default function App() {
  const initialSave = useMemo(() => loadInitialLocalSave(), []);

  const [currentMode, setCurrentMode] = useState<AppMode>('classic_pet');
  const [requestedReadingSubMode, setRequestedReadingSubMode] = useState<'words' | 'karaoke'>('words');
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('typecat_sidebar_collapsed_v1') === 'true';
    } catch {
      return false;
    }
  });
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState<boolean>(false);
  const [isFocusMode, setIsFocusMode] = useState<boolean>(false);
  const [isStudyPanelCollapsed, setIsStudyPanelCollapsed] = useState<boolean>(false);
  const [isCoopPanelCollapsed, setIsCoopPanelCollapsed] = useState<boolean>(false);
  const [user, setUser] = useState<User | null>(null);
  const [playerName, setPlayerName] = useState<string>(initialSave.playerName);

  const [stats, setStats] = useState<PetStats>(initialSave.stats);
  const [statsDate, setStatsDate] = useState<string>(initialSave.statsDate);
  const [xp, setXp] = useState<number>(initialSave.xp);
  const [level, setLevel] = useState<CatLevel>(initialSave.level);
  const [displayLevel, setDisplayLevel] = useState<CatLevel>(initialSave.displayLevel);
  const [hasUnlockedAllAges, setHasUnlockedAllAges] = useState<boolean>(initialSave.hasUnlockedAllAges);

  const [wordsTypedCount, setWordsTypedCount] = useState<number>(initialSave.wordsTypedCount);
  const [streakDays, setStreakDays] = useState<number>(initialSave.streakDays);
  const [claimedQuestIds, setClaimedQuestIds] = useState<string[]>(initialSave.claimedQuestIds);
  const [unlockedQuestIds, setUnlockedQuestIds] = useState<string[]>(initialSave.unlockedQuestIds);
  const [questCounters, setQuestCounters] = useState<QuestProgressCounters>(initialSave.questCounters);
  const [localRecords, setLocalRecords] = useState<ScoreRecord[]>(initialSave.localRecords);

  // Sound and Virtual Keyboard settings
  const [soundEnabled, setSoundEnabled] = useState<boolean>(initialSave.soundEnabled);
  const [kbScale, setKbScale] = useState<number>(initialSave.kbScale);
  const [isMobileMode, setIsMobileMode] = useState<boolean>(false);

  // Reward Workout Mode (persists today's word count across page refreshes via questCounters.dailyWords)
  const [isRewardMode, setIsRewardMode] = useState<boolean>(false);
  const [rewardSeconds, setRewardSeconds] = useState<number>(initialSave.rewardSeconds);
  const [isRewardTimerActive, setIsRewardTimerActive] = useState<boolean>(false);
  const [isTimerRunning, setIsTimerRunning] = useState<boolean>(false);
  const [customGoalInput, setCustomGoalInput] = useState<string>(
    String(sanitizeRewardGoalWords(initialSave.questCounters.rewardGoalWords))
  );
  const [rewardGoalCelebrationBanner, setRewardGoalCelebrationBanner] = useState<string | null>(null);

  const rewardWordsOffset = Number(questCounters.rewardWordsOffset || 0);
  const sessionWordCount = Math.max(0, questCounters.dailyWords - rewardWordsOffset);
  const rewardGoalWords = sanitizeRewardGoalWords(questCounters.rewardGoalWords);
  const rewardGoalInfo = useMemo(
    () =>
      evaluateDailyRewardGoal({
        dailyWords: sessionWordCount,
        goalWords: questCounters.rewardGoalWords,
        alreadyCelebrated: Boolean(questCounters.rewardGoalCelebrated),
      }),
    [sessionWordCount, questCounters.rewardGoalWords, questCounters.rewardGoalCelebrated]
  );

  // Lazy MQTT Co-op & Study Multiplayer State (100% idle until user clicks "Кооператив" or "Учёба")
  const selfPlayerId = useMemo(() => getOrCreateSessionPlayerId(), []);
  const [isCoopOpen, setIsCoopOpen] = useState<boolean>(false);
  const [isStudyOpen, setIsStudyOpen] = useState<boolean>(false);
  const [roomRole, setRoomRole] = useState<RoomParticipantRole>('player');
  const [coopRoomCode, setCoopRoomCode] = useState<string | null>(null);
  const [isCoopHost, setIsCoopHost] = useState<boolean>(false);
  const [coopConnectionStatus, setCoopConnectionStatus] = useState<'idle' | 'connecting' | 'connected' | 'disconnected'>('idle');
  const [isMatchmaking, setIsMatchmaking] = useState<boolean>(false);
  const [coopPlayers, setCoopPlayers] = useState<CoopPlayerState[]>([]);
  const [coopSharedConfig, setCoopSharedConfig] = useState<CoopGameConfig | null>(null);
  const [coopRoundTrigger, setCoopRoundTrigger] = useState<number>(0);
  const [coopChatMessages, setCoopChatMessages] = useState<CoopChatMessageItem[]>([]);
  const [coopSessionWords, setCoopSessionWords] = useState<number>(() =>
    Math.max(0, initialSave.questCounters.dailyWords - Number(initialSave.questCounters.rewardWordsOffset || 0))
  );
  const [coopSessionRewardSec, setCoopSessionRewardSec] = useState<number>(initialSave.rewardSeconds);
  const [recentCompletedWords, setRecentCompletedWords] = useState<string[]>([]);
  const [isMicTalking, setIsMicTalking] = useState<boolean>(false);
  const [micVolumePercent, setMicVolumePercent] = useState<number>(0);
  const [isReceivingPartnerAudio, setIsReceivingPartnerAudio] = useState<boolean>(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [activeTeacherNotification, setActiveTeacherNotification] = useState<TeacherNotificationBannerItem | null>(null);
  const [teacherAssignedCatLevel, setTeacherAssignedCatLevel] = useState<CatLevel | null>(null);
  const [activePetDictationFormat, setActivePetDictationFormat] = useState<PetDictationFormat>('off');
  const [typingDictationFormat, setTypingDictationFormat] = useState<PetDictationFormat>('off');
  const [speedDictationChunkMode, setSpeedDictationChunkMode] = useState<SpeedTextChunkMode>('sentence');
  const [globalOnlinePlayers, setGlobalOnlinePlayers] = useState<GlobalLobbyPlayer[]>([]);
  const [globalChatMessages, setGlobalChatMessages] = useState<GlobalLobbyChatMessage[]>([]);
  const [globalLobbyStatus, setGlobalLobbyStatus] = useState<'idle' | 'connecting' | 'connected' | 'disconnected'>('idle');
  const [hasGlobalChatBadge, setHasGlobalChatBadge] = useState<boolean>(false);

  const roomManagerRef = useRef<MqttCoopRoomManager | null>(null);
  const globalLobbyManagerRef = useRef<MqttGlobalLobbyManager | null>(null);
  const voiceCommRef = useRef<LiveVoiceCommunicator | null>(null);
  const matchmakingCleanupRef = useRef<(() => void) | null>(null);
  const currentModeRef = useRef<AppMode>(currentMode);
  currentModeRef.current = currentMode;
  const isCoopHostRef = useRef<boolean>(false);
  isCoopHostRef.current = isCoopHost;
  const roomRoleRef = useRef<RoomParticipantRole>('player');
  roomRoleRef.current = roomRole;
  const coopSharedConfigRef = useRef<CoopGameConfig | null>(null);
  coopSharedConfigRef.current = coopSharedConfig;
  const soundEnabledRef = useRef<boolean>(soundEnabled);
  soundEnabledRef.current = soundEnabled;
  const typingDictationFormatRef = useRef<PetDictationFormat>(typingDictationFormat);
  typingDictationFormatRef.current = typingDictationFormat;
  const speedDictationChunkModeRef = useRef<SpeedTextChunkMode>(speedDictationChunkMode);
  speedDictationChunkModeRef.current = speedDictationChunkMode;
  const lastAppliedTeacherGoalAtRef = useRef<number>(0);
  const hasRestoredRoomSessionRef = useRef<boolean>(false);

  // Modals
  const [showLeaderboard, setShowLeaderboard] = useState<boolean>(false);
  const [showQuestsModal, setShowQuestsModal] = useState<boolean>(false);
  const [showGrowthWardrobe, setShowGrowthWardrobe] = useState<boolean>(false);
  const [showHelp, setShowHelp] = useState<boolean>(false);
  const [showLevelUpNotice, setShowLevelUpNotice] = useState<boolean>(false);

  // Quest completion announcement state
  const [questAnnounceMessage, setQuestAnnounceMessage] = useState<string | null>(null);

  // Guard so cloud auto-save NEVER overwrites Firestore before loadUserProfile completes
  const isCloudHydratedRef = useRef<boolean>(false);
  // Track whether user actively typed in this session before cloud profile finished loading
  const typedInCurrentSessionRef = useRef<boolean>(false);

  const stateSnapshotRef = useRef({
    stats,
    statsDate,
    xp,
    level,
    displayLevel,
    hasUnlockedAllAges,
    wordsTypedCount,
    streakDays,
    rewardSeconds,
    claimedQuestIds,
    unlockedQuestIds,
    questCounters,
    playerName
  });
  stateSnapshotRef.current = {
    stats,
    statsDate,
    xp,
    level,
    displayLevel,
    hasUnlockedAllAges,
    wordsTypedCount,
    streakDays,
    rewardSeconds,
    claimedQuestIds,
    unlockedQuestIds,
    questCounters,
    playerName
  };

  // Test Firebase on startup
  useEffect(() => {
    testConnection();
  }, []);

  // Listen to Auth State & Perform Safe Cross-Device Cloud Merge (Account-authoritative for same-day vs new-day scales)
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (!currentUser) {
        isCloudHydratedRef.current = false;
        setUser(null);
        return;
      }

      isCloudHydratedRef.current = false;
      setUser(currentUser);
      if (currentUser.displayName && !stateSnapshotRef.current.playerName) {
        setPlayerName(currentUser.displayName);
      }

      try {
        const cloudData = await loadUserProfile(currentUser.uid);
        const snap = stateSnapshotRef.current;
        const todayStr = getTodayLocalDateString();

        if (cloudData) {
          const cloudXp = typeof cloudData.xp === 'number' ? cloudData.xp : 0;
          const mergedXp = Math.max(snap.xp, cloudXp);
          const mergedLevel = getCatLevelFromXp(mergedXp);
          // True maximum is 'cosmic' at 30000 XP
          const mergedUnlockedAll = mergedLevel === 'cosmic';

          const preferredDisplay =
            cloudData.displayLevel && (cloudXp >= snap.xp || snap.displayLevel === 'baby')
              ? cloudData.displayLevel
              : snap.displayLevel;
          const mergedDisplayLevel: CatLevel = clampDisplayLevelToUnlocked(
            preferredDisplay,
            mergedXp,
            mergedLevel
          );

          const mergedWords = Math.max(snap.wordsTypedCount, cloudData.wordsTypedCount || 0);
          const mergedStreak = Math.max(snap.streakDays, cloudData.streakDays || 1);
          const mergedReward = Math.max(snap.rewardSeconds, cloudData.rewardSeconds || 0);

          const cc = (cloudData.questCounters || {}) as Record<string, number | string>;
          const cloudStatsDate = cloudData.statsDate || cloudData.lastActiveDate || String(cc.dailyDate || '');
          const isCloudFromToday = cloudStatsDate === todayStr;

          // Daily scales logic from account:
          // - If account was saved TODAY (e.g. entered at 7 AM, exited, came back at 9 PM): restore account scales!
          // - If account was last saved on ANOTHER day: scales are empty (0%), unless user already typed words right now in this session.
          let mergedStats: PetStats;
          if (isCloudFromToday && cloudData.stats) {
            if (typedInCurrentSessionRef.current) {
              mergedStats = {
                hunger: Math.max(snap.stats.hunger, Number(cloudData.stats.hunger ?? 0)),
                sleep: Math.max(snap.stats.sleep, Number(cloudData.stats.sleep ?? 0)),
                clean: Math.max(snap.stats.clean, Number(cloudData.stats.clean ?? 0)),
                happiness: Math.max(snap.stats.happiness, Number(cloudData.stats.happiness ?? 0)),
                intelligence: Math.max(snap.stats.intelligence, Number(cloudData.stats.intelligence ?? 0)),
              };
            } else {
              mergedStats = {
                hunger: Number(cloudData.stats.hunger ?? 0),
                sleep: Number(cloudData.stats.sleep ?? 0),
                clean: Number(cloudData.stats.clean ?? 0),
                happiness: Number(cloudData.stats.happiness ?? 0),
                intelligence: Number(cloudData.stats.intelligence ?? 0),
              };
            }
          } else {
            mergedStats = typedInCurrentSessionRef.current ? snap.stats : { ...EMPTY_PET_STATS };
          }

          const mergedClaimed = Array.from(
            new Set([
              ...snap.claimedQuestIds,
              ...(Array.isArray(cloudData.claimedQuestIds) ? cloudData.claimedQuestIds : []),
              ...(Array.isArray(cloudData.dailyAchievements) ? cloudData.dailyAchievements : []),
            ])
          );

          const mergedUnlocked = Array.from(
            new Set([
              ...snap.unlockedQuestIds,
              ...(Array.isArray(cloudData.unlockedQuestIds) ? cloudData.unlockedQuestIds : []),
              ...mergedClaimed,
            ])
          );

          const cloudSameDay = cc.dailyDate === todayStr;

          const mergedCounters: QuestProgressCounters = {
            dailyDate: todayStr,
            dailyWords: Math.max(snap.questCounters.dailyWords, cloudSameDay ? Number(cc.dailyWords || 0) : 0),
            dailyFeedings: Math.max(snap.questCounters.dailyFeedings, cloudSameDay ? Number(cc.dailyFeedings || 0) : 0),
            dailyCareActions: Math.max(snap.questCounters.dailyCareActions, cloudSameDay ? Number(cc.dailyCareActions || 0) : 0),
            dailyRiddlesMathSport: Math.max(snap.questCounters.dailyRiddlesMathSport, cloudSameDay ? Number(cc.dailyRiddlesMathSport || 0) : 0),
            dailyMarathons: Math.max(snap.questCounters.dailyMarathons, cloudSameDay ? Number(cc.dailyMarathons || 0) : 0),
            dailySpeedTexts: Math.max(snap.questCounters.dailySpeedTexts, cloudSameDay ? Number(cc.dailySpeedTexts || 0) : 0),
            dailySprintLetters: Math.max(snap.questCounters.dailySprintLetters, cloudSameDay ? Number(cc.dailySprintLetters || 0) : 0),
            dailyChatMessages: Math.max(snap.questCounters.dailyChatMessages, cloudSameDay ? Number(cc.dailyChatMessages || 0) : 0),
            totalWords: Math.max(mergedWords, snap.questCounters.totalWords, Number(cc.totalWords || 0)),
            totalMarathons: Math.max(snap.questCounters.totalMarathons, Number(cc.totalMarathons || 0)),
            totalSpeedTexts: Math.max(snap.questCounters.totalSpeedTexts, Number(cc.totalSpeedTexts || 0)),
            totalSprintLetters: Math.max(snap.questCounters.totalSprintLetters, Number(cc.totalSprintLetters || 0)),
            totalRiddles: Math.max(snap.questCounters.totalRiddles, Number(cc.totalRiddles || 0)),
            totalMath: Math.max(snap.questCounters.totalMath, Number(cc.totalMath || 0)),
            totalSport: Math.max(snap.questCounters.totalSport, Number(cc.totalSport || 0)),
            totalFeedings: Math.max(snap.questCounters.totalFeedings, Number(cc.totalFeedings || 0)),
            totalWashings: Math.max(snap.questCounters.totalWashings, Number(cc.totalWashings || 0)),
            totalSleeps: Math.max(snap.questCounters.totalSleeps, Number(cc.totalSleeps || 0)),
            totalPlays: Math.max(snap.questCounters.totalPlays, Number(cc.totalPlays || 0)),
            totalChats: Math.max(snap.questCounters.totalChats, Number(cc.totalChats || 0)),
            maxWpm: Math.max(snap.questCounters.maxWpm, Number(cc.maxWpm || 0)),
            highAccuracyTexts: Math.max(snap.questCounters.highAccuracyTexts, Number(cc.highAccuracyTexts || 0)),
            recordsSaved: Math.max(snap.questCounters.recordsSaved, Number(cc.recordsSaved || 0)),
            learnedAlphabetLetters: mergeLearnedAlphabetLetters(
              snap.questCounters.learnedAlphabetLetters,
              typeof cc.learnedAlphabetLetters === 'string' ? cc.learnedAlphabetLetters : ''
            ),
            rewardGoalWords: sanitizeRewardGoalWords(
              snap.questCounters.rewardGoalWords ?? cc.rewardGoalWords ?? DEFAULT_DAILY_REWARD_GOAL
            ),
            rewardGoalCelebrated: Math.max(
              Number(snap.questCounters.rewardGoalCelebrated || 0),
              cloudSameDay ? Number(cc.rewardGoalCelebrated || 0) : 0
            ),
            rewardWordsOffset: Math.max(
              Number(snap.questCounters.rewardWordsOffset || 0),
              cloudSameDay ? Number(cc.rewardWordsOffset || 0) : 0
            ),
            dailyReadingWords: Math.max(
              Number(snap.questCounters.dailyReadingWords || 0),
              cloudSameDay ? Number(cc.dailyReadingWords || 0) : 0
            ),
            totalReadingWords: Math.max(
              Number(snap.questCounters.totalReadingWords || 0),
              Number(cc.totalReadingWords || 0)
            ),
            totalReadingTexts: Math.max(
              Number(snap.questCounters.totalReadingTexts || 0),
              Number(cc.totalReadingTexts || 0)
            ),
          };

          setXp(mergedXp);
          setLevel(mergedLevel);
          setDisplayLevel(mergedDisplayLevel);
          setHasUnlockedAllAges(mergedUnlockedAll);
          setWordsTypedCount(mergedWords);
          setStreakDays(mergedStreak);
          setRewardSeconds(mergedReward);
          setStats(mergedStats);
          setStatsDate(todayStr);
          setClaimedQuestIds(mergedClaimed);
          setUnlockedQuestIds(mergedUnlocked);
          setQuestCounters(mergedCounters);

          isCloudHydratedRef.current = true;

          await saveUserProfile({
            uid: currentUser.uid,
            displayName: currentUser.displayName || snap.playerName || 'Юный игрок',
            photoURL: currentUser.photoURL || undefined,
            xp: mergedXp,
            level: mergedLevel,
            displayLevel: mergedDisplayLevel,
            hasUnlockedAllAges: mergedUnlockedAll,
            wordsTypedCount: mergedWords,
            rewardSeconds: mergedReward,
            stats: mergedStats,
            statsDate: todayStr,
            claimedQuestIds: mergedClaimed,
            unlockedQuestIds: mergedUnlocked,
            questCounters: mergedCounters as unknown as Record<string, number | string>,
            streakDays: mergedStreak,
            lastActiveDate: todayStr,
            updatedAt: new Date().toISOString()
          });
        } else {
          // First time this Google account logs in: upload current local progress to cloud
          isCloudHydratedRef.current = true;
          await saveUserProfile({
            uid: currentUser.uid,
            displayName: currentUser.displayName || snap.playerName || 'Юный игрок',
            photoURL: currentUser.photoURL || undefined,
            xp: snap.xp,
            level: snap.level,
            displayLevel: snap.displayLevel,
            hasUnlockedAllAges: snap.hasUnlockedAllAges,
            wordsTypedCount: snap.wordsTypedCount,
            rewardSeconds: snap.rewardSeconds,
            stats: snap.stats,
            statsDate: todayStr,
            claimedQuestIds: snap.claimedQuestIds,
            unlockedQuestIds: snap.unlockedQuestIds,
            questCounters: snap.questCounters as unknown as Record<string, number | string>,
            streakDays: snap.streakDays,
            lastActiveDate: todayStr,
            updatedAt: new Date().toISOString()
          });
        }
      } catch (err) {
        console.warn('Cloud profile sync warning:', err);
        isCloudHydratedRef.current = true;
      }
    });

    return () => unsubscribe();
  }, []);

  // Evaluate all 36 quests (6 daily + 30 long-term)
  const achievements = useMemo(() => {
    return evaluateAllQuests({
      counters: questCounters,
      stats,
      xp,
      streakDays,
      hasUnlockedAllAges,
      claimedIds: claimedQuestIds,
      previouslyUnlockedIds: unlockedQuestIds
    });
  }, [questCounters, stats, xp, streakDays, hasUnlockedAllAges, claimedQuestIds, unlockedQuestIds]);

  // Detect newly unlocked quests to announce with cat voice & blinking green badge
  const knownUnlockedRef = useRef<Set<string>>(
    new Set(
      evaluateAllQuests({
        counters: initialSave.questCounters,
        stats: initialSave.stats,
        xp: initialSave.xp,
        streakDays: initialSave.streakDays,
        hasUnlockedAllAges: initialSave.hasUnlockedAllAges,
        claimedIds: initialSave.claimedQuestIds,
        previouslyUnlockedIds: initialSave.unlockedQuestIds
      })
        .filter(a => a.isUnlocked)
        .map(a => a.id)
    )
  );

  useEffect(() => {
    const newlyUnlockedIds: string[] = [];

    for (const ach of achievements) {
      if (ach.isUnlocked && !knownUnlockedRef.current.has(ach.id)) {
        knownUnlockedRef.current.add(ach.id);
        newlyUnlockedIds.push(ach.id);
      }
    }

    if (newlyUnlockedIds.length > 0) {
      setUnlockedQuestIds(prev => Array.from(new Set([...prev, ...newlyUnlockedIds])));
    }
  }, [achievements]);

  // Auto save to localStorage (always, including Guest mode) & Firestore (when logged in and hydrated)
  useEffect(() => {
    const todayStr = getTodayLocalDateString();
    const payload: InitialLocalSave = {
      stats,
      statsDate: todayStr,
      xp,
      level,
      displayLevel,
      hasUnlockedAllAges,
      wordsTypedCount,
      streakDays,
      lastActiveDate: todayStr,
      soundEnabled,
      kbScale,
      rewardSeconds,
      claimedQuestIds,
      unlockedQuestIds,
      questCounters,
      localRecords,
      playerName
    };
    localStorage.setItem(LOCAL_SAVE_KEY, JSON.stringify(payload));

    if (user && isCloudHydratedRef.current) {
      saveUserProfile({
        uid: user.uid,
        displayName: user.displayName || playerName || 'Юный игрок',
        photoURL: user.photoURL || undefined,
        xp,
        level,
        displayLevel,
        hasUnlockedAllAges,
        wordsTypedCount,
        rewardSeconds,
        stats,
        statsDate: todayStr,
        claimedQuestIds,
        unlockedQuestIds,
        questCounters: questCounters as unknown as Record<string, number | string>,
        streakDays,
        lastActiveDate: todayStr,
        updatedAt: new Date().toISOString()
      });
    }
  }, [
    stats,
    xp,
    level,
    displayLevel,
    hasUnlockedAllAges,
    wordsTypedCount,
    streakDays,
    soundEnabled,
    kbScale,
    rewardSeconds,
    claimedQuestIds,
    unlockedQuestIds,
    questCounters,
    localRecords,
    playerName,
    user
  ]);

  // Save on tab hide / exit and reset scales if calendar day changes
  useEffect(() => {
    const handleVisibilityOrUnload = () => {
      const todayStr = getTodayLocalDateString();
      const snap = stateSnapshotRef.current;

      // If the user reopens an already-open tab on a new calendar day, reset all scales to 0%
      if (document.visibilityState === 'visible' && snap.statsDate !== todayStr) {
        setStats({ ...EMPTY_PET_STATS });
        setStatsDate(todayStr);
        return;
      }

      if (user && isCloudHydratedRef.current) {
        saveUserProfile({
          uid: user.uid,
          displayName: user.displayName || snap.playerName || 'Юный игрок',
          photoURL: user.photoURL || undefined,
          xp: snap.xp,
          level: snap.level,
          displayLevel: snap.displayLevel,
          hasUnlockedAllAges: snap.hasUnlockedAllAges,
          wordsTypedCount: snap.wordsTypedCount,
          rewardSeconds: snap.rewardSeconds,
          stats: snap.stats,
          statsDate: todayStr,
          claimedQuestIds: snap.claimedQuestIds,
          unlockedQuestIds: snap.unlockedQuestIds,
          questCounters: snap.questCounters as unknown as Record<string, number | string>,
          streakDays: snap.streakDays,
          lastActiveDate: todayStr,
          updatedAt: new Date().toISOString()
        });
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityOrUnload);
    window.addEventListener('beforeunload', handleVisibilityOrUnload);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityOrUnload);
      window.removeEventListener('beforeunload', handleVisibilityOrUnload);
    };
  }, [user]);

  // Legacy unlockAchievement callback compatibility
  const unlockAchievement = useCallback((id: string) => {
    setUnlockedQuestIds(prev => (prev.includes(id) ? prev : [...prev, id]));
  }, []);

  const handleAddXp = useCallback((amount: number) => {
    typedInCurrentSessionRef.current = true;
    setXp(prev => prev + amount);
  }, []);

  // Claim quest reward by ID
  const handleClaimQuest = useCallback((id: string) => {
    const target = achievements.find(a => a.id === id);
    if (!target || target.isClaimed) return;
    handleAddXp(target.xpReward);
    setClaimedQuestIds(prev => (prev.includes(id) ? prev : [...prev, id]));
    if (soundEnabled) playSuccessFanfare();
    launchBigCelebration();
  }, [achievements, handleAddXp, soundEnabled]);

  // Level calculations including the 8th stage ('cosmic' at 30,000 XP)
  useEffect(() => {
    const nextLevel = getCatLevelFromXp(xp);

    if (nextLevel === 'cosmic') {
      setHasUnlockedAllAges(true);
    } else if (hasUnlockedAllAges && xp < 30000) {
      setHasUnlockedAllAges(false);
    }

    // Ensure displayLevel never stays on 'cosmic' if xp < 30000
    const validDisplay = clampDisplayLevelToUnlocked(displayLevel, xp, nextLevel);
    if (validDisplay !== displayLevel) {
      setDisplayLevel(validDisplay);
    }

    if (nextLevel !== level) {
      setLevel(nextLevel);
      setDisplayLevel(nextLevel);
      setShowLevelUpNotice(true);
      if (soundEnabled) playSuccessFanfare();
      launchBigCelebration();
      setTimeout(() => setShowLevelUpNotice(false), 3500);
    }
  }, [xp, level, displayLevel, soundEnabled, hasUnlockedAllAges]);

  // Reset progress (cat growth)
  const handleResetProgress = () => {
    setXp(0);
    setLevel('baby');
    setDisplayLevel('baby');
    setHasUnlockedAllAges(false);
    setStats({ ...EMPTY_PET_STATS });
    if (soundEnabled) playSuccessFanfare();
  };

  // Google Sign-In
  const handleGoogleLogin = async () => {
    try {
      await loginWithGoogle();
      if (soundEnabled) playSuccessFanfare();
    } catch (err) {
      console.warn("Sign-in cancelled or failed:", err);
    }
  };

  const handleGoogleLogout = async () => {
    try {
      await logoutUser();
    } catch (err) {
      console.error(err);
    }
  };

  // Save record callback (saves both locally AND to global Top-50 Firestore leaderboard for all players!)
  const handleSaveScoreRecord = async (record: ScoreRecord) => {
    setLocalRecords(prev => [record, ...prev].slice(0, 50));

    setQuestCounters(prev => ({
      ...prev,
      maxWpm: Math.max(prev.maxWpm, record.wpm),
      highAccuracyTexts: record.accuracy > 92 ? prev.highAccuracyTexts + 1 : prev.highAccuracyTexts,
      recordsSaved: prev.recordsSaved + 1
    }));

    try {
      await saveScoreRecord(record);
    } catch (err) {
      console.warn("Cloud record save error:", err);
    }
  };

  // Stat decay while actively playing: every minute all indicators decrease by 2% of maximum (2.0 points per 60 seconds)
  useEffect(() => {
    const interval = setInterval(() => {
      setStats(prev => ({
        hunger: Math.max(0, Number((prev.hunger - 0.2).toFixed(1))),
        sleep: Math.max(0, Number((prev.sleep - 0.2).toFixed(1))),
        clean: Math.max(0, Number((prev.clean - 0.2).toFixed(1))),
        happiness: Math.max(0, Number((prev.happiness - 0.2).toFixed(1))),
        intelligence: Math.max(0, Number((prev.intelligence - 0.2).toFixed(1)))
      }));
    }, 6000);
    return () => clearInterval(interval);
  }, []);

  // Central word completion callback for all modes
  const handleWordCompletedInAnyMode = useCallback((
    wordsCount: number = 1,
    charLength?: number,
    meta?: { category?: string; activityType?: string; completedWord?: string; isPerfect?: boolean }
  ) => {
    typedInCurrentSessionRef.current = true;
    const todayStr = getTodayLocalDateString();
    setWordsTypedCount(c => c + wordsCount);
    setStatsDate(todayStr);

    if (meta?.completedWord) {
      setRecentCompletedWords(prev => [...prev.slice(-11), meta.completedWord!]);
    }

    setQuestCounters(prev => {
      const sameDay = prev.dailyDate === todayStr;
      const cat = meta?.category || '';
      const act = meta?.activityType || 'standard';

      const isFeed = cat === 'HUNGER';
      const isClean = cat === 'CLEAN';
      const isSleep = cat === 'SLEEP';
      const isPlay = cat === 'HAPPINESS' || cat === 'LOVE' || cat === 'COMMANDS';
      const isCare = isFeed || isClean || isSleep || isPlay;
      const isRiddle = act === 'riddle' || cat === 'RIDDLE';
      const isMath = act === 'math' || cat === 'MATH';
      const isSport = act === 'sport' || cat === 'SPORT';
      const isBrainOrSport = isRiddle || isMath || isSport;
      const isReading = cat === 'READING' || act === 'reading' || act === 'reading_word';
      const isDictation = act === 'dictation_guided' || act === 'dictation_free';
      const isPerfectDictation = isDictation && Boolean(meta?.isPerfect);

      const nextDailyWords = (sameDay ? prev.dailyWords : 0) + wordsCount;
      const prevOffset = sameDay ? Number(prev.rewardWordsOffset || 0) : 0;
      const nextRewardWords = Math.max(0, nextDailyWords - prevOffset);
      const goalTarget = sanitizeRewardGoalWords(prev.rewardGoalWords);
      const prevCelebrated = sameDay ? Number(prev.rewardGoalCelebrated || 0) : 0;
      const justReachedDailyGoal = nextRewardWords >= goalTarget && prevCelebrated === 0;

      if (justReachedDailyGoal) {
        const praiseText = `Молодец! Ты напечатал ${goalTarget} слов! Можешь отдыхать!`;
        setTimeout(() => {
          launchBigCelebration();
          if (soundEnabledRef.current) {
            playSuccessFanfare();
            speakRussianText(praiseText);
          }
          setRewardGoalCelebrationBanner(`🎉 ${praiseText} 🍿`);
        }, 50);
      }

      return {
        ...prev,
        dailyDate: todayStr,
        dailyWords: nextDailyWords,
        dailyFeedings: (sameDay ? prev.dailyFeedings : 0) + (isFeed ? 1 : 0),
        dailyCareActions: (sameDay ? prev.dailyCareActions : 0) + (isCare ? 1 : 0),
        dailyRiddlesMathSport: (sameDay ? prev.dailyRiddlesMathSport : 0) + (isBrainOrSport ? 1 : 0),
        dailyMarathons: sameDay ? prev.dailyMarathons : 0,
        dailySpeedTexts: sameDay ? prev.dailySpeedTexts : 0,
        dailySprintLetters: sameDay ? prev.dailySprintLetters : 0,
        dailyChatMessages: sameDay ? prev.dailyChatMessages : 0,
        dailyReadingWords: (sameDay ? Number(prev.dailyReadingWords || 0) : 0) + (isReading ? wordsCount : 0),
        dailyDictationWords: (sameDay ? Number(prev.dailyDictationWords || 0) : 0) + (isDictation ? 1 : 0),
        totalWords: prev.totalWords + wordsCount,
        totalRiddles: prev.totalRiddles + (isRiddle ? 1 : 0),
        totalMath: prev.totalMath + (isMath ? 1 : 0),
        totalSport: prev.totalSport + (isSport ? 1 : 0),
        totalFeedings: prev.totalFeedings + (isFeed ? 1 : 0),
        totalWashings: prev.totalWashings + (isClean ? 1 : 0),
        totalSleeps: prev.totalSleeps + (isSleep ? 1 : 0),
        totalPlays: prev.totalPlays + (isPlay ? 1 : 0),
        totalReadingWords: Number(prev.totalReadingWords || 0) + (isReading ? wordsCount : 0),
        totalReadingTexts: Number(prev.totalReadingTexts || 0),
        totalDictationWords: Number(prev.totalDictationWords || 0) + (isDictation ? 1 : 0),
        totalPerfectDictations: Number(prev.totalPerfectDictations || 0) + (isPerfectDictation ? 1 : 0),
        rewardGoalWords: goalTarget,
        rewardGoalCelebrated: justReachedDailyGoal ? 1 : prevCelebrated,
        rewardWordsOffset: prevOffset,
      };
    });

    const secPerWord = (charLength && charLength >= 6) ? 15 : 12;
    const earnedSeconds = secPerWord * wordsCount;

    if (isRewardMode) {
      setRewardSeconds(s => s + earnedSeconds);
    }

    // Also update Co-op / Study session counters & publish to partner if in an active room
    setCoopSessionWords(prevWords => {
      const nextWords = prevWords + wordsCount;
      setCoopSessionRewardSec(prevSec => {
        const nextSec = prevSec + earnedSeconds;
        if (roomManagerRef.current) {
          roomManagerRef.current.updateSelfState({
            sessionWordsTotal: nextWords,
            rewardSecondsTotal: nextSec,
          });
        }
        return nextSec;
      });
      return nextWords;
    });
  }, [isRewardMode]);

  // Clean up Co-op / Study room, Global Lobby, and voice communicator on component unmount
  useEffect(() => {
    return () => {
      if (voiceCommRef.current) {
        voiceCommRef.current.destroy();
        voiceCommRef.current = null;
      }
      if (matchmakingCleanupRef.current) {
        matchmakingCleanupRef.current();
        matchmakingCleanupRef.current = null;
      }
      if (roomManagerRef.current) {
        roomManagerRef.current.publishLeaveAndDisconnect();
        roomManagerRef.current = null;
      }
      if (globalLobbyManagerRef.current) {
        globalLobbyManagerRef.current.disconnect();
        globalLobbyManagerRef.current = null;
      }
    };
  }, []);

  // Automatically connect to Global Co-op Lobby Chat whenever user opens "Кооператив"
  useEffect(() => {
    if (isCoopOpen && roomRole === 'player') {
      if (!globalLobbyManagerRef.current) {
        const effectiveName = playerName.trim() || user?.displayName || 'Котик-Игрок';
        const initialSelf: GlobalLobbyPlayer = {
          playerId: selfPlayerId,
          name: effectiveName,
          roomCode: coopRoomCode,
          updatedAt: Date.now(),
        };
        setGlobalOnlinePlayers([initialSelf]);
        setGlobalLobbyStatus('connecting');

        const lobbyMgr = new MqttGlobalLobbyManager(initialSelf, {
          onOnlinePlayersChange: (list) => {
            setGlobalOnlinePlayers(list);
          },
          onConnectionChange: (st) => {
            setGlobalLobbyStatus(st);
          },
          onChatMessage: (msg) => {
            setGlobalChatMessages((prev) => {
              if (prev.some((m) => m.id === msg.id)) return prev;
              return [...prev.slice(-79), msg];
            });
            if (msg.senderId !== selfPlayerId && currentModeRef.current !== 'global_chat') {
              setHasGlobalChatBadge(true);
            }
            if (soundEnabledRef.current) {
              playCorrectBeep();
            }
          },
        });
        globalLobbyManagerRef.current = lobbyMgr;
        lobbyMgr.start();
      }
    } else {
      if (globalLobbyManagerRef.current) {
        globalLobbyManagerRef.current.disconnect();
        globalLobbyManagerRef.current = null;
        setGlobalLobbyStatus('idle');
        setGlobalOnlinePlayers([]);
      }
    }
  }, [isCoopOpen, roomRole, selfPlayerId]);

  // Keep player display name and active Co-op roomCode synced into Global Co-op Lobby
  useEffect(() => {
    if (globalLobbyManagerRef.current) {
      const effectiveName = playerName.trim() || user?.displayName || 'Котик-Игрок';
      globalLobbyManagerRef.current.updateSelfState({
        name: effectiveName,
        roomCode: roomRole === 'player' ? coopRoomCode : null,
      });
    }
  }, [playerName, user, coopRoomCode, roomRole]);

  // Keep player display name and overall study progress synced into active room
  useEffect(() => {
    if (roomManagerRef.current) {
      const defaultRoleName =
        roomRole === 'teacher' ? 'Учитель' : roomRole === 'student' ? 'Ученик' : isCoopHost ? 'Хост-Котик' : 'Друг-Котик';
      const effectiveName = playerName.trim() || user?.displayName || defaultRoleName;
      const learnedList = parseLearnedAlphabetLetters(questCounters.learnedAlphabetLetters);
      const completedQuestsCount = achievements.filter(a => a.isUnlocked).length;

      roomManagerRef.current.updateSelfState({
        name: effectiveName,
        role: roomRole,
        catLevel: level,
        catDisplayLevel:
          roomRole === 'student'
            ? teacherAssignedCatLevel ?? displayLevel
            : displayLevel,
        xp,
        dailyWordsTyped: sessionWordCount,
        rewardGoalWords: sanitizeRewardGoalWords(questCounters.rewardGoalWords),
        totalWordsTyped: questCounters.totalWords,
        completedQuestsCount,
        learnedLettersCount: learnedList.length,
        learnedLettersList: learnedList.join(', '),
        recentCompletedWords,
      });
    }
  }, [
    playerName,
    user,
    isCoopHost,
    roomRole,
    level,
    displayLevel,
    teacherAssignedCatLevel,
    xp,
    sessionWordCount,
    questCounters.rewardGoalWords,
    questCounters.totalWords,
    questCounters.learnedAlphabetLetters,
    achievements,
    recentCompletedWords,
  ]);

  const applyRewardGoalWordsLocally = useCallback((nextGoal: number) => {
    const cleanGoal = sanitizeRewardGoalWords(nextGoal);
    setCustomGoalInput(String(cleanGoal));
    setQuestCounters(prev => {
      const activeRewardWords = Math.max(0, prev.dailyWords - Number(prev.rewardWordsOffset || 0));
      const alreadyReached = activeRewardWords >= cleanGoal;
      return {
        ...prev,
        rewardGoalWords: cleanGoal,
        rewardGoalCelebrated: alreadyReached ? 1 : 0,
      };
    });
  }, []);

  const handleLeaveCoopRoom = useCallback(() => {
    clearActiveRoomSession();
    if (voiceCommRef.current) {
      voiceCommRef.current.destroy();
      voiceCommRef.current = null;
    }
    setIsMicTalking(false);
    setMicVolumePercent(0);
    setIsReceivingPartnerAudio(false);
    setMicError(null);
    setActiveTeacherNotification(null);
    if (matchmakingCleanupRef.current) {
      matchmakingCleanupRef.current();
      matchmakingCleanupRef.current = null;
    }
    if (roomManagerRef.current) {
      roomManagerRef.current.publishLeaveAndDisconnect();
      roomManagerRef.current = null;
    }
    setIsMatchmaking(false);
    setCoopRoomCode(null);
    setIsCoopHost(false);
    setRoomRole('player');
    roomRoleRef.current = 'player';
    setCoopConnectionStatus('idle');
    setCoopPlayers([]);
    setCoopSharedConfig(null);
    setTeacherAssignedCatLevel(null);
  }, []);

  const joinOrCreateCoopRoom = useCallback((code: string, asHost: boolean, role: RoomParticipantRole = 'player') => {
    if (voiceCommRef.current) {
      voiceCommRef.current.destroy();
      voiceCommRef.current = null;
    }
    setIsMicTalking(false);
    setMicVolumePercent(0);
    setIsReceivingPartnerAudio(false);
    setMicError(null);
    setActiveTeacherNotification(null);
    setTeacherAssignedCatLevel(null);

    if (matchmakingCleanupRef.current) {
      matchmakingCleanupRef.current();
      matchmakingCleanupRef.current = null;
    }
    if (roomManagerRef.current) {
      roomManagerRef.current.publishLeaveAndDisconnect();
      roomManagerRef.current = null;
    }

    setIsMatchmaking(false);
    setCoopRoomCode(code);
    setIsCoopHost(asHost);
    isCoopHostRef.current = asHost;
    setRoomRole(role);
    roomRoleRef.current = role;
    setCoopConnectionStatus('connecting');
    setCoopChatMessages([]);
    saveActiveRoomSession({ roomCode: code, role, isHost: asHost });

    if (role === 'teacher' || role === 'student') {
      setIsStudyOpen(true);
    } else {
      setIsCoopOpen(true);
    }

    // In regular Co-op ('player'), switch off classic_pet (or global_chat when joining a partner's room) to speed_text.
    // In Study Mode ('teacher' | 'student'), allow ALL modes including classic_pet!
    let activeCoopMode: CoopActiveMode =
      currentMode === 'global_chat' ? 'speed_text' : currentMode;
    if (
      role === 'player' &&
      (currentMode === 'classic_pet' ||
        (currentMode === 'global_chat' && !asHost))
    ) {
      activeCoopMode = 'speed_text';
      setCurrentMode('speed_text');
    }

    const defaultRoleName =
      role === 'teacher' ? 'Учитель' : role === 'student' ? 'Ученик' : asHost ? 'Хост-Котик' : 'Друг-Котик';
    const effectiveName = playerName.trim() || user?.displayName || defaultRoleName;
    const learnedList = parseLearnedAlphabetLetters(questCounters.learnedAlphabetLetters);
    const completedQuestsCount = achievements.filter(a => a.isUnlocked).length;

    const initialSelfState: CoopPlayerState = {
      playerId: selfPlayerId,
      name: effectiveName,
      isHost: asHost,
      role,
      color: asHost ? 'orange' : 'blue',
      mode: activeCoopMode,
      progressPercent: 0,
      wordsCompleted: 0,
      lettersMastered: 0,
      wpm: 0,
      cpm: 0,
      accuracy: 100,
      elapsedSeconds: 0,
      isFinished: false,
      sessionWordsTotal: coopSessionWords,
      rewardSecondsTotal: isRewardMode ? rewardSeconds : coopSessionRewardSec,
      catLevel: level,
      catDisplayLevel: displayLevel,
      xp,
      dailyWordsTyped: sessionWordCount,
      rewardGoalWords: sanitizeRewardGoalWords(questCounters.rewardGoalWords),
      totalWordsTyped: questCounters.totalWords,
      completedQuestsCount,
      learnedLettersCount: learnedList.length,
      learnedLettersList: learnedList.join(', '),
      recentCompletedWords,
      typingDictationFormat: typingDictationFormatRef.current,
      speedDictationChunkMode: speedDictationChunkModeRef.current,
      isVoiceTalking: false,
      updatedAt: Date.now(),
    };

    setCoopPlayers([initialSelfState]);

    const voiceComm = new LiveVoiceCommunicator();
    voiceComm.unlockAudioNow();
    voiceComm.setLevelListener((lvl) => setMicVolumePercent(lvl));
    voiceComm.setReceivingListener((rec) => setIsReceivingPartnerAudio(rec));
    voiceCommRef.current = voiceComm;

    const manager = new MqttCoopRoomManager(code, initialSelfState, {
      onPlayersChange: (playersList) => {
        setCoopPlayers(playersList);
        if (roomRoleRef.current === 'student') {
          const teacherPeer = playersList.find(
            p => p.playerId !== selfPlayerId && p.role === 'teacher' && p.assignedStudentGoalWords
          );
          if (
            teacherPeer &&
            teacherPeer.assignedStudentGoalWords &&
            teacherPeer.assignedStudentGoalAt &&
            teacherPeer.assignedStudentGoalAt > lastAppliedTeacherGoalAtRef.current
          ) {
            lastAppliedTeacherGoalAtRef.current = teacherPeer.assignedStudentGoalAt;
            applyRewardGoalWordsLocally(teacherPeer.assignedStudentGoalWords);
          }
        }
      },
      onConnectionChange: (status) => {
        setCoopConnectionStatus(status);
      },
      onVoiceChunk: (chunk: VoiceChunkPacket) => {
        voiceCommRef.current?.enqueueIncomingChunk(chunk, soundEnabledRef.current);
      },
      onEvent: (ev: CoopRoomEvent) => {
        if (ev.type === 'sync_config' || ev.type === 'start_round') {
          setCoopSharedConfig(ev.config);
          coopSharedConfigRef.current = ev.config;
          if (isValidCatLevel(ev.config.petDisplayLevel)) {
            setTeacherAssignedCatLevel(ev.config.petDisplayLevel);
          }
          if (ev.config.petDictationFormat) {
            setActivePetDictationFormat(ev.config.petDictationFormat);
          }
          if (
            ev.config.typingDictationFormat === 'off' ||
            ev.config.typingDictationFormat === 'guided' ||
            ev.config.typingDictationFormat === 'free'
          ) {
            setTypingDictationFormat(ev.config.typingDictationFormat);
          }
          if (isValidSpeedChunkMode(ev.config.speedDictationChunkMode)) {
            setSpeedDictationChunkMode(ev.config.speedDictationChunkMode);
          }
          if (ev.config.readingSubMode === 'words' || ev.config.readingSubMode === 'karaoke') {
            setRequestedReadingSubMode(ev.config.readingSubMode);
          }
          if (ev.config.mode) {
            setCurrentMode(ev.config.mode);
            manager.updateSelfState({
              mode: ev.config.mode,
              ...(ev.config.readingSubMode ? { readingSubMode: ev.config.readingSubMode } : {}),
              ...(ev.config.petDictationFormat ? { petDictationFormat: ev.config.petDictationFormat } : {}),
              ...(ev.config.typingDictationFormat ? { typingDictationFormat: ev.config.typingDictationFormat } : {}),
              ...(isValidSpeedChunkMode(ev.config.speedDictationChunkMode)
                ? { speedDictationChunkMode: ev.config.speedDictationChunkMode }
                : {}),
              ...(isValidCatLevel(ev.config.petDisplayLevel) ? { catDisplayLevel: ev.config.petDisplayLevel } : {}),
            });
          } else if (ev.config.typingDictationFormat || isValidSpeedChunkMode(ev.config.speedDictationChunkMode)) {
            manager.updateSelfState({
              ...(ev.config.typingDictationFormat ? { typingDictationFormat: ev.config.typingDictationFormat } : {}),
              ...(isValidSpeedChunkMode(ev.config.speedDictationChunkMode)
                ? { speedDictationChunkMode: ev.config.speedDictationChunkMode }
                : {}),
            });
          }
          if (ev.type === 'start_round') {
            setCoopRoundTrigger(t => t + 1);
            if (roomRoleRef.current !== 'teacher') {
              setIsSidebarCollapsed(true);
              setIsCoopPanelCollapsed(true);
            }
          }
        } else if (ev.type === 'request_config') {
          if (isCoopHostRef.current && coopSharedConfigRef.current) {
            manager.publishEvent({
              type: 'sync_config',
              senderId: selfPlayerId,
              config: coopSharedConfigRef.current,
              timestamp: Date.now(),
            });
          }
        } else if (ev.type === 'chat_message') {
          setCoopChatMessages(prev => {
            if (prev.some(m => m.id === ev.messageId)) return prev;
            return [
              ...prev,
              {
                id: ev.messageId,
                senderId: ev.senderId,
                senderName: ev.senderName,
                text: ev.text,
                timestamp: ev.timestamp,
              },
            ];
          });
          if (soundEnabledRef.current) {
            playCorrectBeep();
          }
        } else if (ev.type === 'teacher_notification') {
          setActiveTeacherNotification({
            id: ev.notificationId,
            senderName: ev.senderName,
            text: ev.text,
            tone: ev.tone,
            timestamp: ev.timestamp,
          });
          if (soundEnabledRef.current) {
            if (ev.tone === 'praise') {
              playSuccessFanfare();
            } else {
              playAlarmBeep();
            }
            if (ev.speakAloud) {
              speakRussianText(ev.text);
            }
          }
        } else if (ev.type === 'teacher_set_reward_goal') {
          const cleanGoal = sanitizeRewardGoalWords(ev.goalWords);
          lastAppliedTeacherGoalAtRef.current = Math.max(lastAppliedTeacherGoalAtRef.current, ev.timestamp);
          applyRewardGoalWordsLocally(cleanGoal);
          if (roomRoleRef.current === 'student') {
            setActiveTeacherNotification({
              id: `tgoal_${ev.timestamp}`,
              senderName: ev.senderName,
              text: `🎯 Новая цель в Награде на сегодня: ${cleanGoal} слов!`,
              tone: 'task',
              timestamp: ev.timestamp,
            });
            if (soundEnabledRef.current) {
              playCorrectBeep();
            }
          }
        }
      },
    });

    roomManagerRef.current = manager;
    manager.start();
  }, [
    currentMode,
    playerName,
    user,
    selfPlayerId,
    coopSessionWords,
    isRewardMode,
    rewardSeconds,
    coopSessionRewardSec,
    questCounters.learnedAlphabetLetters,
    sessionWordCount,
    questCounters.rewardGoalWords,
    questCounters.totalWords,
    achievements,
    level,
    displayLevel,
    xp,
    recentCompletedWords,
    applyRewardGoalWordsLocally,
  ]);

  // Automatically restore active Study or Co-op room after a page refresh (e.g. on mobile phones)
  useEffect(() => {
    if (hasRestoredRoomSessionRef.current) return;
    hasRestoredRoomSessionRef.current = true;
    const savedSession = loadActiveRoomSession();
    if (savedSession) {
      joinOrCreateCoopRoom(
        savedSession.roomCode,
        savedSession.role === 'teacher' ? true : savedSession.isHost,
        savedSession.role
      );
    }
  }, [joinOrCreateCoopRoom]);

  const handleCreateCoopRoom = useCallback((): string => {
    const newCode = generateTwoDigitRoomCode();
    joinOrCreateCoopRoom(newCode, true, 'player');
    return newCode;
  }, [joinOrCreateCoopRoom]);

  const handleJoinCoopRoom = useCallback((code: string) => {
    joinOrCreateCoopRoom(code.trim(), false, 'player');
  }, [joinOrCreateCoopRoom]);

  const handleSendGlobalChatMessage = useCallback(
    (text: string, inviteRoomCode?: string | null) => {
      const cleaned = text.trim();
      if (!cleaned) return;
      const effectiveName = playerName.trim() || user?.displayName || 'Котик-Игрок';
      const msg: GlobalLobbyChatMessage = {
        id: `glmsg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        senderId: selfPlayerId,
        senderName: effectiveName,
        text: cleaned,
        roomCode: inviteRoomCode ?? (roomRole === 'player' ? coopRoomCode : null),
        timestamp: Date.now(),
      };
      setGlobalChatMessages((prev) => [...prev.slice(-79), msg]);
      globalLobbyManagerRef.current?.publishChatMessage(msg);
      if (soundEnabledRef.current) {
        playCorrectBeep();
      }
    },
    [playerName, user, selfPlayerId, roomRole, coopRoomCode]
  );

  const handleCreateTeacherRoom = useCallback(() => {
    const newCode = generateTwoDigitRoomCode();
    joinOrCreateCoopRoom(newCode, true, 'teacher');
  }, [joinOrCreateCoopRoom]);

  const handleJoinTeacherRoom = useCallback((code: string) => {
    joinOrCreateCoopRoom(code.trim(), true, 'teacher');
  }, [joinOrCreateCoopRoom]);

  const handleJoinStudentRoom = useCallback((code: string) => {
    joinOrCreateCoopRoom(code.trim(), false, 'student');
  }, [joinOrCreateCoopRoom]);

  const handleToggleStudyMic = useCallback(async () => {
    if (!roomManagerRef.current || !voiceCommRef.current) return;
    setMicError(null);
    if (voiceCommRef.current.isMicActive()) {
      voiceCommRef.current.stopTalking((talking) => {
        setIsMicTalking(talking);
        roomManagerRef.current?.updateSelfState({ isVoiceTalking: talking });
      });
    } else {
      const defaultRoleName =
        roomRoleRef.current === 'teacher' ? 'Учитель' : roomRoleRef.current === 'student' ? 'Ученик' : 'Игрок';
      const effectiveName = playerName.trim() || user?.displayName || defaultRoleName;
      await voiceCommRef.current.startTalking({
        senderId: selfPlayerId,
        senderName: effectiveName,
        senderRole: roomRoleRef.current,
        onChunk: (chunk) => {
          roomManagerRef.current?.publishVoiceChunk(chunk);
        },
        onStateChange: (talking, errMsg) => {
          setIsMicTalking(talking);
          roomManagerRef.current?.updateSelfState({ isVoiceTalking: talking });
          if (errMsg) {
            setMicError(errMsg);
          }
        },
      });
    }
  }, [playerName, user, selfPlayerId]);

  // Global Alt + 3 shortcut in Study Mode for both Teacher and Student live voice communication ("как по телефону")
  useEffect(() => {
    const isStudyActive = Boolean(coopRoomCode) && (roomRole === 'teacher' || roomRole === 'student');
    if (!isStudyActive) return;

    const handleGlobalStudyKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && (e.key === '3' || e.code === 'Digit3')) {
        e.preventDefault();
        e.stopPropagation();
        handleToggleStudyMic();
      }
    };

    window.addEventListener('keydown', handleGlobalStudyKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalStudyKeyDown);
  }, [coopRoomCode, roomRole, handleToggleStudyMic]);

  const handleSendTeacherNotification = useCallback(
    (text: string, tone: TeacherNotificationTone, speakAloud: boolean) => {
      if (!roomManagerRef.current) return;
      const cleaned = text.trim();
      if (!cleaned) return;
      const effectiveName = playerName.trim() || user?.displayName || 'Учитель';
      roomManagerRef.current.publishEvent({
        type: 'teacher_notification',
        senderId: selfPlayerId,
        senderName: effectiveName,
        notificationId: `tnotif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        text: cleaned,
        tone,
        speakAloud,
        timestamp: Date.now(),
      });
      if (soundEnabledRef.current) {
        playCorrectBeep();
      }
    },
    [playerName, user, selfPlayerId]
  );

  const handleFindRandomCoopPlayer = useCallback(() => {
    if (isMatchmaking) return;
    setIsMatchmaking(true);
    const effectiveName = playerName.trim() || user?.displayName || 'Котик-Игрок';
    const cleanup = findOrCreateRandomRoom(selfPlayerId, effectiveName, (matchedCode, asHost) => {
      matchmakingCleanupRef.current = null;
      joinOrCreateCoopRoom(matchedCode, asHost, 'player');
    });
    matchmakingCleanupRef.current = cleanup;
  }, [isMatchmaking, playerName, user, selfPlayerId, joinOrCreateCoopRoom]);

  const handlePublishCoopConfig = useCallback(
    (partialConfig: Partial<CoopGameConfig>, startRound: boolean = false) => {
      if (!roomManagerRef.current || !isCoopHostRef.current) return;
      const fallbackMode: CoopActiveMode =
        (roomRoleRef.current === 'player' && currentMode === 'classic_pet') ||
        currentMode === 'global_chat'
          ? 'speed_text'
          : currentMode;
      const baseMode: CoopActiveMode =
        partialConfig.mode ||
        coopSharedConfigRef.current?.mode ||
        fallbackMode;

      const nextConfig: CoopGameConfig = {
        ...(coopSharedConfigRef.current || {}),
        ...partialConfig,
        ...(startRound
          ? {}
          : { sprintStartedAt: undefined, sprintSequence: undefined }),
        configId: partialConfig.configId || `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        mode: baseMode,
      };

      setCoopSharedConfig(nextConfig);
      coopSharedConfigRef.current = nextConfig;

      roomManagerRef.current.publishEvent({
        type: startRound ? 'start_round' : 'sync_config',
        senderId: selfPlayerId,
        config: nextConfig,
        timestamp: Date.now(),
      });
    },
    [currentMode, selfPlayerId]
  );

  const handleStartCoopRoundFromBar = useCallback(() => {
    if (!roomManagerRef.current || !isCoopHostRef.current) return;
    setCoopRoundTrigger(t => t + 1);
    if (roomRoleRef.current !== 'teacher') {
      setIsSidebarCollapsed(true);
      setIsCoopPanelCollapsed(true);
    }
  }, []);

  const handleUpdateCoopSelfProgress = useCallback((patch: Partial<CoopPlayerState>) => {
    if (patch.currentTargetWord && patch.currentTypedText && patch.currentTypedText === patch.currentTargetWord) {
      const completed = patch.currentTargetWord.trim();
      if (completed && completed.length <= 24) {
        setRecentCompletedWords(prev =>
          prev[prev.length - 1] === completed ? prev : [...prev.slice(-11), completed]
        );
      }
    }
    if (!roomManagerRef.current) return;
    roomManagerRef.current.updateSelfState(patch);
  }, []);

  const handleSendCoopChatMessage = useCallback(
    (text: string) => {
      const cleaned = text.trim();
      if (!cleaned) return;
      const defaultRoleName =
        roomRole === 'teacher' ? 'Учитель' : roomRole === 'student' ? 'Ученик' : isCoopHost ? 'Хост-Котик' : 'Друг-Котик';
      const effectiveName = playerName.trim() || user?.displayName || defaultRoleName;
      const messageId = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const timestamp = Date.now();

      setCoopChatMessages(prev => [
        ...prev,
        {
          id: messageId,
          senderId: selfPlayerId,
          senderName: effectiveName,
          text: cleaned,
          timestamp,
        },
      ]);

      if (roomManagerRef.current) {
        roomManagerRef.current.publishEvent({
          type: 'chat_message',
          senderId: selfPlayerId,
          senderName: effectiveName,
          messageId,
          text: cleaned,
          timestamp,
        });
      }
    },
    [playerName, user, isCoopHost, roomRole, selfPlayerId]
  );

  const handleExitGlobalChat = useCallback(() => {
    handleLeaveCoopRoom();
    setIsCoopOpen(false);
    setIsCoopPanelCollapsed(false);
    setHasGlobalChatBadge(false);
    setCurrentMode('classic_pet');
  }, [handleLeaveCoopRoom]);

  const handleSetStudentCatLevel = useCallback(
    (nextLvl: CatLevel) => {
      setTeacherAssignedCatLevel(nextLvl);
      if (roomManagerRef.current && isCoopHostRef.current && roomRoleRef.current === 'teacher') {
        const targetMode: CoopActiveMode =
          currentModeRef.current === 'global_chat' ? 'classic_pet' : currentModeRef.current;
        handlePublishCoopConfig(
          {
            mode: targetMode,
            petDisplayLevel: nextLvl,
            petCurrentWord: undefined,
            petSyncNonce: createPetSyncNonce('bar_stage'),
          },
          false
        );
      }
    },
    [handlePublishCoopConfig]
  );

  const handleSetTypingDictationFormat = useCallback(
    (nextFmt: PetDictationFormat) => {
      setTypingDictationFormat(nextFmt);
      typingDictationFormatRef.current = nextFmt;
      if (roomManagerRef.current) {
        roomManagerRef.current.updateSelfState({
          typingDictationFormat: nextFmt,
          speedDictationChunkMode: speedDictationChunkModeRef.current,
        });
        if (isCoopHostRef.current) {
          const targetMode: CoopActiveMode =
            currentModeRef.current === 'global_chat' ? 'speed_text' : currentModeRef.current;
          handlePublishCoopConfig(
            {
              mode: targetMode,
              typingDictationFormat: nextFmt,
              speedDictationChunkMode: speedDictationChunkModeRef.current,
            },
            false
          );
        }
      }
    },
    [handlePublishCoopConfig]
  );

  const handleSetSpeedChunkMode = useCallback(
    (nextChunk: SpeedTextChunkMode) => {
      setSpeedDictationChunkMode(nextChunk);
      speedDictationChunkModeRef.current = nextChunk;
      if (roomManagerRef.current) {
        roomManagerRef.current.updateSelfState({
          typingDictationFormat: typingDictationFormatRef.current,
          speedDictationChunkMode: nextChunk,
        });
        if (isCoopHostRef.current) {
          const targetMode: CoopActiveMode =
            currentModeRef.current === 'global_chat' ? 'speed_text' : currentModeRef.current;
          handlePublishCoopConfig(
            {
              mode: targetMode,
              typingDictationFormat: typingDictationFormatRef.current,
              speedDictationChunkMode: nextChunk,
            },
            false
          );
        }
      }
    },
    [handlePublishCoopConfig]
  );

  const handleSelectMode = useCallback(
    (
      nextMode: AppMode,
      readingSubMode?: 'words' | 'karaoke',
      petDictationFormat?: PetDictationFormat
    ) => {
      if (nextMode === 'global_chat') {
        if (currentModeRef.current === 'global_chat') {
          handleExitGlobalChat();
          return;
        }
        if (isStudyOpen && !(Boolean(coopRoomCode) && (roomRoleRef.current === 'teacher' || roomRoleRef.current === 'student'))) {
          setIsStudyOpen(false);
        }
        if (!isCoopOpen) {
          setIsCoopOpen(true);
          setIsCoopPanelCollapsed(true);
        }
        setHasGlobalChatBadge(false);
        setCurrentMode('global_chat');
        return;
      }

      setCurrentMode(nextMode);
      const effectiveSubMode = readingSubMode || requestedReadingSubMode;
      if (readingSubMode) {
        setRequestedReadingSubMode(readingSubMode);
      }
      if (nextMode === 'classic_pet' && petDictationFormat) {
        setActivePetDictationFormat(petDictationFormat);
      }
      if (roomManagerRef.current && (nextMode !== 'classic_pet' || roomRoleRef.current !== 'player')) {
        roomManagerRef.current.updateSelfState({
          mode: nextMode,
          ...(nextMode === 'reading' ? { readingSubMode: effectiveSubMode } : {}),
          ...(nextMode === 'classic_pet' && petDictationFormat
            ? { petDictationFormat }
            : {}),
          progressPercent: 0,
          isFinished: false,
        });
        if (isCoopHostRef.current) {
          handlePublishCoopConfig(
            {
              mode: nextMode,
              ...(nextMode === 'reading' ? { readingSubMode: effectiveSubMode } : {}),
              ...(nextMode === 'classic_pet' && petDictationFormat
                ? {
                    petDictationFormat,
                    petCurrentWord: undefined,
                    petSyncNonce: createPetSyncNonce('bar_mode'),
                  }
                : {}),
              ...(nextMode === 'speed_text' || nextMode === 'word_goal' || nextMode === 'letter_sprint'
                ? {
                    typingDictationFormat: typingDictationFormatRef.current,
                    speedDictationChunkMode: speedDictationChunkModeRef.current,
                  }
                : {}),
            },
            false
          );
        }
      }
    },
    [handleExitGlobalChat, handlePublishCoopConfig, requestedReadingSubMode, isCoopOpen, isStudyOpen, coopRoomCode]
  );

  // Persist sidebar collapsed state in localStorage
  useEffect(() => {
    try {
      localStorage.setItem('typecat_sidebar_collapsed_v1', isSidebarCollapsed ? 'true' : 'false');
    } catch {
      // ignore storage errors
    }
  }, [isSidebarCollapsed]);

  const handleToggleFocusMode = useCallback(() => {
    setIsFocusMode(prev => {
      const next = !prev;
      if (next) {
        setIsSidebarCollapsed(true);
        setIsCoopPanelCollapsed(true);
        setIsStudyPanelCollapsed(true);
      } else {
        setIsSidebarCollapsed(false);
        setIsStudyPanelCollapsed(false);
        setIsCoopPanelCollapsed(false);
      }
      return next;
    });
  }, []);

  const handleRequestFocusMode = useCallback((active: boolean) => {
    if (roomRoleRef.current === 'teacher') return;
    setIsFocusMode(active);
    if (active) {
      setIsSidebarCollapsed(true);
      setIsCoopPanelCollapsed(true);
    }
  }, []);

  // Press Escape to exit Focus Mode
  useEffect(() => {
    if (!isFocusMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsFocusMode(false);
        setIsSidebarCollapsed(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFocusMode]);

  // Fullscreen state & automatic fullscreen when opening the app
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() =>
    typeof document !== 'undefined' ? Boolean(document.fullscreenElement) : false
  );
  const autoFullscreenDoneRef = useRef<boolean>(false);

  const handleToggleFullscreen = useCallback(async () => {
    autoFullscreenDoneRef.current = true;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // Ignore if fullscreen is blocked by environment
    }
  }, []);

  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);

    // Attempt immediate fullscreen on open, and fall back to first user interaction if browser requires a gesture
    if (!autoFullscreenDoneRef.current && !document.fullscreenElement && document.documentElement.requestFullscreen) {
      document.documentElement
        .requestFullscreen()
        .then(() => {
          autoFullscreenDoneRef.current = true;
        })
        .catch(() => {
          // Will trigger on first user interaction below
        });
    }

    const triggerInitialFullscreen = (e: Event) => {
      if (autoFullscreenDoneRef.current) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest?.('[data-testid="top-fullscreen-btn"]')) {
        autoFullscreenDoneRef.current = true;
        return;
      }
      autoFullscreenDoneRef.current = true;
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen().catch(() => {});
      }
    };

    window.addEventListener('pointerdown', triggerInitialFullscreen, { once: true });
    window.addEventListener('keydown', triggerInitialFullscreen, { once: true });

    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      window.removeEventListener('pointerdown', triggerInitialFullscreen);
      window.removeEventListener('keydown', triggerInitialFullscreen);
    };
  }, []);

  const coopPartner = useMemo(
    () => coopPlayers.find(p => p.playerId !== selfPlayerId) || null,
    [coopPlayers, selfPlayerId]
  );
  const isCoopRoomActive = Boolean(coopRoomCode);
  const isStudyRoomActive = Boolean(coopRoomCode) && (roomRole === 'teacher' || roomRole === 'student');
  const effectiveClassicDisplayLevel = useMemo(
    () =>
      resolveEffectiveStudyCatLevel({
        isStudyRoomActive,
        roomRole,
        ownDisplayLevel: displayLevel,
        teacherAssignedCatLevel,
        partnerCatDisplayLevel: coopPartner?.catDisplayLevel,
        partnerCatLevel: coopPartner?.catLevel,
      }),
    [
      isStudyRoomActive,
      roomRole,
      displayLevel,
      teacherAssignedCatLevel,
      coopPartner?.catDisplayLevel,
      coopPartner?.catLevel,
    ]
  );

  const handleSpeedTextCompleted = useCallback((wpm: number, accuracy: number) => {
    const todayStr = getTodayLocalDateString();
    setQuestCounters(prev => ({
      ...prev,
      dailyDate: todayStr,
      dailySpeedTexts: (prev.dailyDate === todayStr ? prev.dailySpeedTexts : 0) + 1,
      totalSpeedTexts: prev.totalSpeedTexts + 1,
      maxWpm: Math.max(prev.maxWpm, wpm),
      highAccuracyTexts: accuracy > 92 ? prev.highAccuracyTexts + 1 : prev.highAccuracyTexts
    }));
  }, []);

  const handleMarathonCompleted = useCallback((wpm: number, accuracy: number) => {
    const todayStr = getTodayLocalDateString();
    setQuestCounters(prev => ({
      ...prev,
      dailyDate: todayStr,
      dailyMarathons: (prev.dailyDate === todayStr ? prev.dailyMarathons : 0) + 1,
      totalMarathons: prev.totalMarathons + 1,
      maxWpm: Math.max(prev.maxWpm, wpm),
      highAccuracyTexts: accuracy > 92 ? prev.highAccuracyTexts + 1 : prev.highAccuracyTexts
    }));
  }, []);

  const handleLetterMastered = useCallback((letter?: string) => {
    const todayStr = getTodayLocalDateString();
    setQuestCounters(prev => ({
      ...prev,
      dailyDate: todayStr,
      dailySprintLetters: (prev.dailyDate === todayStr ? prev.dailySprintLetters : 0) + 1,
      totalSprintLetters: prev.totalSprintLetters + 1,
      learnedAlphabetLetters: letter
        ? addLearnedAlphabetLetter(prev.learnedAlphabetLetters, letter)
        : prev.learnedAlphabetLetters
    }));
  }, []);

  const handleChatSent = useCallback(() => {
    const todayStr = getTodayLocalDateString();
    setQuestCounters(prev => ({
      ...prev,
      dailyDate: todayStr,
      dailyChatMessages: (prev.dailyDate === todayStr ? prev.dailyChatMessages : 0) + 1,
      totalChats: prev.totalChats + 1
    }));
  }, []);

  // Reward Workout Timer Logic
  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | null = null;
    if (isTimerRunning && rewardSeconds > 0) {
      interval = setInterval(() => {
        setRewardSeconds(prev => {
          if (prev <= 1) {
            setIsTimerRunning(false);
            if (soundEnabled) playAlarmBeep();
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isTimerRunning, rewardSeconds, soundEnabled]);

  const handleSetRewardGoalWords = useCallback((nextGoal: number) => {
    const cleanGoal = sanitizeRewardGoalWords(nextGoal);
    applyRewardGoalWordsLocally(cleanGoal);
    if (roomManagerRef.current) {
      if (roomRoleRef.current === 'teacher') {
        const now = Date.now();
        const effectiveName =
          stateSnapshotRef.current.playerName.trim() || user?.displayName || 'Учитель';
        roomManagerRef.current.updateSelfState({
          rewardGoalWords: cleanGoal,
          assignedStudentGoalWords: cleanGoal,
          assignedStudentGoalAt: now,
        });
        roomManagerRef.current.publishEvent({
          type: 'teacher_set_reward_goal',
          senderId: selfPlayerId,
          senderName: effectiveName,
          goalWords: cleanGoal,
          timestamp: now,
        });
      } else {
        roomManagerRef.current.updateSelfState({
          rewardGoalWords: cleanGoal,
        });
      }
    }
  }, [applyRewardGoalWordsLocally, selfPlayerId, user]);

  const handleReadingTextCompleted = useCallback(() => {
    const todayStr = getTodayLocalDateString();
    setQuestCounters(prev => ({
      ...prev,
      dailyDate: todayStr,
      totalReadingTexts: Number(prev.totalReadingTexts || 0) + 1,
    }));
  }, []);

  const handleResetRewardWords = useCallback(() => {
    setQuestCounters(prev => ({
      ...prev,
      rewardWordsOffset: prev.dailyWords,
      rewardGoalCelebrated: 0,
    }));
    setRewardGoalCelebrationBanner(null);
    setCoopSessionWords(0);
    if (roomManagerRef.current) {
      roomManagerRef.current.updateSelfState({
        sessionWordsTotal: 0,
        dailyWordsTyped: 0,
      });
    }
  }, []);

  const handleToggleRewardWorkout = () => {
    setCustomGoalInput(String(rewardGoalWords));
    setIsRewardTimerActive(prev => !prev);
  };

  const formatTimerClock = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const unclaimedQuestsCount = achievements.filter(a => a.isUnlocked && !a.isClaimed).length;

  return (
    <div translate="no" className="notranslate min-h-screen bg-gradient-to-br from-sky-50 via-indigo-50/40 to-amber-50/50 text-slate-800 flex flex-col items-center p-2 sm:p-4 font-sans select-none overflow-x-hidden">
      
      {/* Level Up Notification Banner */}
      {showLevelUpNotice && (
        <div className="fixed top-6 z-50 animate-bounce pointer-events-none">
          <div className="bg-gradient-to-r from-amber-400 via-orange-500 to-amber-500 text-white font-black px-8 py-3 rounded-full shadow-2xl text-lg sm:text-xl border-2 border-white flex items-center gap-2">
            <span>🌟</span>
            <span>НОВЫЙ УРОВЕНЬ КОТИКА!</span>
            <span>🐱</span>
          </div>
        </div>
      )}

      {/* Daily Word Goal Celebration Toast Banner */}
      {rewardGoalCelebrationBanner && (
        <div
          data-testid="reward-goal-celebration-banner"
          className="fixed top-6 z-50 max-w-xl w-[92%] bg-gradient-to-r from-emerald-500 via-teal-500 to-amber-500 text-white font-black px-6 py-4 rounded-3xl shadow-2xl border-2 border-white flex items-center justify-between gap-3 animate-bounce"
        >
          <div className="flex items-center gap-3 text-sm sm:text-base">
            <span className="text-2xl">🏆</span>
            <span>{rewardGoalCelebrationBanner}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setRewardGoalCelebrationBanner(null);
                setIsRewardTimerActive(true);
              }}
              className="px-3 py-1.5 bg-white text-emerald-900 rounded-xl text-xs font-black shadow hover:bg-emerald-50 transition cursor-pointer"
            >
              Открыть награду 🎁
            </button>
            <button
              type="button"
              onClick={() => setRewardGoalCelebrationBanner(null)}
              className="px-2.5 py-1.5 bg-black/20 hover:bg-black/30 text-white rounded-xl text-xs font-bold transition cursor-pointer"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* Screen Time Reward & Daily Word Goal Overlay */}
      {isRewardTimerActive && (
        <div
          data-testid="reward-modal-overlay"
          className="fixed inset-0 bg-slate-900/90 backdrop-blur-md z-50 flex flex-col items-center justify-center text-white p-4 sm:p-6 animate-fade-in overflow-y-auto"
        >
          <div className="text-center max-w-lg w-full bg-slate-800/80 border border-slate-700 rounded-3xl p-5 sm:p-6 shadow-2xl">
            <span className="text-5xl block mb-1 animate-bounce">
              {rewardGoalInfo.isGoalReached ? '🏆' : '🎁'}
            </span>
            <h2 className="text-2xl sm:text-3xl font-black mb-1 text-amber-400 tracking-tight">
              НАГРАДА И ЦЕЛЬ НА СЕГОДНЯ
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 mb-4">
              Все напечатанные за сегодня слова сохраняются даже после обновления страницы, чтобы родители могли проверить тренировку!
            </p>

            {/* Daily Word Goal Card (Parent Inspection & Goal Picker) */}
            <div className="bg-slate-900/80 border-2 border-amber-400/50 rounded-2xl p-4 mb-4 text-left">
              <div className="flex items-center justify-between gap-2 flex-wrap mb-2">
                <span className="text-xs sm:text-sm font-black text-amber-300 uppercase tracking-wide">
                  🎯 Цель слов на сегодняшнюю тренировку:
                </span>
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    data-testid="reward-modal-words-counter"
                    className="text-base sm:text-lg font-mono font-black bg-amber-400/20 text-amber-300 px-3 py-0.5 rounded-xl border border-amber-400/40"
                  >
                    {sessionWordCount} / {rewardGoalWords} слов
                  </span>
                  <button
                    type="button"
                    data-testid="reset-reward-words-btn"
                    onClick={handleResetRewardWords}
                    title="Обнулить счётчик слов в награде для новой тренировки сегодня"
                    className="px-2.5 py-1 rounded-xl bg-slate-800 hover:bg-slate-700 text-rose-300 border border-rose-400/30 text-xs font-black transition cursor-pointer"
                  >
                    🔄 Сбросить слова
                  </button>
                </div>
              </div>

              {/* Progress Bar */}
              <div className="w-full h-4 bg-slate-800 rounded-full overflow-hidden border border-slate-700 mb-2.5">
                <div
                  className={`h-full transition-all duration-500 rounded-full ${
                    rewardGoalInfo.isGoalReached
                      ? 'bg-gradient-to-r from-emerald-400 via-teal-400 to-amber-400'
                      : 'bg-gradient-to-r from-amber-400 via-orange-500 to-purple-500'
                  }`}
                  style={{ width: `${rewardGoalInfo.progressPercent}%` }}
                />
              </div>

              {rewardGoalInfo.isGoalReached ? (
                <div
                  data-testid="reward-modal-goal-completed-msg"
                  className="bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-black flex items-center justify-between gap-2 mb-3"
                >
                  <span>🎉 Молодец! Ты напечатал {rewardGoalWords} слов! Можешь отдыхать!</span>
                  <button
                    type="button"
                    onClick={() => {
                      launchBigCelebration();
                      if (soundEnabled) {
                        playSuccessFanfare();
                        speakRussianText(rewardGoalInfo.praiseText);
                      }
                    }}
                    className="px-2.5 py-1 bg-emerald-400 hover:bg-emerald-300 text-slate-950 rounded-lg text-xs font-black shrink-0 transition cursor-pointer"
                  >
                    🔊 Похвала
                  </button>
                </div>
              ) : (
                <p className="text-xs text-slate-300 font-bold mb-3">
                  Осталось допечатать ещё <b className="text-amber-300">{rewardGoalInfo.wordsRemaining}</b> слов до выполнения цели и салюта!
                </p>
              )}

              {/* Quick Goal Presets + Custom Goal Input */}
              <div className="flex flex-col gap-2 pt-2 border-t border-slate-800">
                <span className="text-[11px] font-bold text-slate-400">
                  Выбрать цель слов на сегодня:
                </span>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {REWARD_GOAL_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      data-testid={`reward-goal-preset-${preset}`}
                      onClick={() => handleSetRewardGoalWords(preset)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-black transition cursor-pointer ${
                        rewardGoalWords === preset
                          ? 'bg-amber-400 text-slate-950 shadow-sm'
                          : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700'
                      }`}
                    >
                      {preset} слов
                    </button>
                  ))}

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const parsed = Number(customGoalInput);
                      if (Number.isFinite(parsed) && parsed >= 10) {
                        handleSetRewardGoalWords(parsed);
                      }
                    }}
                    className="flex items-center gap-1 ml-auto"
                  >
                    <input
                      type="number"
                      min={10}
                      max={2000}
                      value={customGoalInput}
                      onChange={(e) => setCustomGoalInput(e.target.value)}
                      aria-label="Своя цель слов на сегодня"
                      placeholder="Своя цель..."
                      className="w-20 px-2.5 py-1 rounded-xl bg-slate-800 border border-slate-600 text-white font-mono font-black text-xs text-center focus:outline-none focus:ring-2 focus:ring-amber-400"
                    />
                    <button
                      type="submit"
                      className="px-2.5 py-1 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black transition cursor-pointer"
                    >
                      Задать
                    </button>
                  </form>
                </div>
              </div>
            </div>

            {/* Huge Clock for Accumulated Rest Time */}
            <div className="text-xs font-bold text-slate-400 uppercase mb-1">
              Накопленное время отдыха:
            </div>
            <div className="text-5xl sm:text-6xl font-mono font-black mb-4 bg-slate-900/90 text-amber-300 px-6 py-3.5 rounded-3xl shadow-inner border-2 border-amber-400/70 tracking-wider">
              {formatTimerClock(rewardSeconds)}
            </div>

            {isCoopRoomActive && coopPartner && (
              <div className="mb-4 bg-indigo-900/60 border border-indigo-400/40 rounded-2xl px-4 py-2 text-xs font-bold text-indigo-100 flex items-center justify-center gap-3 flex-wrap">
                <span>🐾 Друг <b>{coopPartner.name}</b>:</span>
                <span>Слов: <b className="text-amber-300">{coopPartner.sessionWordsTotal}</b></span>
                <span>•</span>
                <span>Отдых: <b className="text-emerald-300 font-mono">+{formatTimerClock(coopPartner.rewardSecondsTotal)}</b></span>
              </div>
            )}

            {/* Timer Controls */}
            <div className="flex items-center justify-center gap-4 mb-5">
              {!isTimerRunning ? (
                <button
                  type="button"
                  onClick={() => setIsTimerRunning(true)}
                  disabled={rewardSeconds <= 0}
                  className="bg-emerald-500 hover:bg-emerald-600 disabled:opacity-40 p-4 rounded-full transition transform hover:scale-105 shadow-lg shadow-emerald-950 cursor-pointer"
                  title="Запустить таймер отдыха"
                >
                  <Play className="w-7 h-7 fill-current" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setIsTimerRunning(false)}
                  className="bg-amber-500 hover:bg-amber-600 p-4 rounded-full transition transform hover:scale-105 shadow-lg shadow-amber-950 cursor-pointer"
                  title="Пауза"
                >
                  <Pause className="w-7 h-7 fill-current" />
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setIsTimerRunning(false);
                  setIsRewardTimerActive(false);
                }}
                className="bg-rose-500 hover:bg-rose-600 p-4 rounded-full transition transform hover:scale-105 shadow-lg shadow-rose-950 cursor-pointer"
                title="Закрыть окно награды"
              >
                <StopCircle className="w-7 h-7" />
              </button>
            </div>

            <div className="flex items-center justify-center gap-2.5 flex-wrap">
              <button
                type="button"
                data-testid="start-reward-training-btn"
                onClick={() => {
                  setIsTimerRunning(false);
                  setIsRewardTimerActive(false);
                  setIsRewardMode(true);
                  if (soundEnabled) playSuccessFanfare();
                }}
                className="px-4 py-2.5 bg-gradient-to-r from-amber-400 to-orange-400 hover:from-amber-300 hover:to-orange-300 text-slate-950 rounded-xl text-xs sm:text-sm font-black transition shadow-md cursor-pointer"
              >
                {isRewardMode ? '✏️ Продолжить тренировку за награду' : '🚀 Включить тренировку за награду'}
              </button>

              {isRewardMode && (
                <button
                  type="button"
                  onClick={() => {
                    setIsRewardMode(false);
                  }}
                  className="px-3.5 py-2.5 bg-slate-700 hover:bg-slate-600 text-slate-200 rounded-xl text-xs font-bold transition cursor-pointer"
                >
                  Выключить режим награды
                </button>
              )}

              {rewardSeconds > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setIsTimerRunning(false);
                    setRewardSeconds(0);
                  }}
                  className="px-3.5 py-2.5 bg-slate-900 hover:bg-slate-700 text-rose-300 rounded-xl text-xs font-bold border border-rose-400/30 transition cursor-pointer"
                >
                  🔄 Сбросить таймер отдыха
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Main Hybrid App Layout (Collapsible Left Sidebar + Main Workspace Column) */}
      <div className="w-full flex items-start gap-3">
        {!isFocusMode && (
          <AppSidebar
            isCollapsed={isSidebarCollapsed}
            isMobileDrawerOpen={isMobileDrawerOpen}
            onToggleCollapse={() => {
              setIsSidebarCollapsed(prev => !prev);
              if (isFocusMode) setIsFocusMode(false);
            }}
            onCloseMobileDrawer={() => setIsMobileDrawerOpen(false)}
            currentMode={currentMode}
            activeReadingSubMode={requestedReadingSubMode}
            onSelectMode={handleSelectMode}
            user={user}
            onLogin={handleGoogleLogin}
            onLogout={handleGoogleLogout}
            xp={xp}
            level={level}
            displayLevel={displayLevel}
            onOpenGrowthWardrobe={() => setShowGrowthWardrobe(true)}
            soundEnabled={soundEnabled}
            onToggleSound={() => setSoundEnabled(!soundEnabled)}
            onOpenLeaderboard={() => setShowLeaderboard(true)}
            onOpenQuests={() => setShowQuestsModal(true)}
            unclaimedQuestsCount={unclaimedQuestsCount}
            onOpenHelp={() => setShowHelp(true)}
            streakDays={streakDays}
            isCoopOpen={isCoopOpen}
            coopRoomCode={coopRoomCode}
            coopPlayersCount={Math.max(1, coopPlayers.length)}
            showGlobalChatTab={!isStudyRoomActive}
            hasGlobalChatBadge={hasGlobalChatBadge}
            onToggleCoop={() => {
              if (isStudyOpen && !isStudyRoomActive) {
                setIsStudyOpen(false);
              }
              if (isCoopOpen && !coopRoomCode) {
                setIsCoopOpen(false);
                setHasGlobalChatBadge(false);
                if (currentMode === 'global_chat') {
                  setCurrentMode('classic_pet');
                }
              } else {
                setIsCoopOpen(true);
                setIsCoopPanelCollapsed(false);
                if (currentMode !== 'global_chat') {
                  setHasGlobalChatBadge(true);
                }
              }
            }}
            isStudyOpen={isStudyOpen}
            studyRoomCode={coopRoomCode}
            studyRole={roomRole}
            onToggleStudy={() => {
              if (isCoopOpen && !coopRoomCode) {
                setIsCoopOpen(false);
                setHasGlobalChatBadge(false);
                if (currentMode === 'global_chat') {
                  setCurrentMode('classic_pet');
                }
              }
              if (isStudyOpen && !isStudyRoomActive) {
                setIsStudyOpen(false);
              } else {
                setIsStudyOpen(true);
                setIsStudyPanelCollapsed(false);
              }
            }}
          />
        )}

        {/* Right Main Content Column */}
        <div className="flex-1 min-w-0 flex flex-col items-center w-full">
          {/* Single Slim Top Focus Bar */}
          <TopFocusBar
            currentMode={currentMode}
            activeReadingSubMode={requestedReadingSubMode}
            isSidebarCollapsed={isSidebarCollapsed}
            onOpenSidebar={() => {
              if (window.innerWidth < 1024) {
                setIsMobileDrawerOpen(prev => !prev);
              } else {
                setIsSidebarCollapsed(prev => !prev);
                if (isFocusMode) setIsFocusMode(false);
              }
            }}
            isFocusMode={isFocusMode}
            onToggleFocusMode={handleToggleFocusMode}
            isStudyRoomActive={isStudyRoomActive}
            studyRoomCode={isStudyRoomActive ? coopRoomCode : null}
            studyRole={roomRole}
            isStudyPanelExpanded={!isStudyPanelCollapsed}
            onToggleStudyPanel={() => setIsStudyPanelCollapsed(prev => !prev)}
            isMicTalking={isMicTalking}
            micVolumePercent={micVolumePercent}
            isReceivingPartnerAudio={isReceivingPartnerAudio}
            onToggleStudyMic={handleToggleStudyMic}
            isCoopRoomActive={isCoopRoomActive && !isStudyRoomActive}
            coopRoomCode={roomRole === 'player' ? coopRoomCode : null}
            coopPlayersCount={Math.max(1, coopPlayers.length)}
            isCoopPanelExpanded={!isCoopPanelCollapsed}
            onToggleCoopPanel={() => setIsCoopPanelCollapsed(prev => !prev)}
            onToggleReward={handleToggleRewardWorkout}
            isRewardMode={isRewardMode}
            rewardSeconds={rewardSeconds}
            sessionWordCount={
              roomRole === 'teacher' && coopPartner
                ? coopPartner.dailyWordsTyped ?? coopPartner.sessionWordsTotal ?? 0
                : sessionWordCount
            }
            rewardGoalWords={
              roomRole === 'teacher' && coopPartner?.rewardGoalWords
                ? sanitizeRewardGoalWords(coopPartner.rewardGoalWords)
                : rewardGoalWords
            }
            soundEnabled={soundEnabled}
            onToggleSound={() => setSoundEnabled(!soundEnabled)}
            onOpenQuests={() => setShowQuestsModal(true)}
            unclaimedQuestsCount={unclaimedQuestsCount}
            isFullscreen={isFullscreen}
            onToggleFullscreen={handleToggleFullscreen}
          />

          {/* Study Mode Bar (Teacher & Student live tracking, notifications, chat & two-way Alt+3 / mobile 1-tap mic) */}
          <StudyBar
            isOpen={isStudyOpen || isStudyRoomActive}
            isPanelCollapsed={isStudyPanelCollapsed}
            onTogglePanelCollapse={() => setIsStudyPanelCollapsed(prev => !prev)}
            onCloseStudy={() => {
              if (isStudyRoomActive) {
                handleLeaveCoopRoom();
              }
              setIsStudyOpen(false);
              setIsStudyPanelCollapsed(false);
            }}
            roomCode={isStudyRoomActive ? coopRoomCode : null}
            studyRole={roomRole}
            connectionStatus={coopConnectionStatus}
            players={coopPlayers}
            selfId={selfPlayerId}
            playerName={playerName}
            onChangePlayerName={setPlayerName}
            onCreateTeacherRoom={handleCreateTeacherRoom}
            onJoinTeacherRoom={handleJoinTeacherRoom}
            onJoinStudentRoom={handleJoinStudentRoom}
            onLeaveStudyRoom={handleLeaveCoopRoom}
            isMicTalking={isMicTalking}
            micVolumePercent={micVolumePercent}
            isReceivingPartnerAudio={isReceivingPartnerAudio}
            micError={micError}
            onToggleMic={handleToggleStudyMic}
            onSendTeacherNotification={handleSendTeacherNotification}
            onSwitchStudentMode={(mode, readingSubMode, petDictationFormat) =>
              handleSelectMode(mode, readingSubMode, petDictationFormat)
            }
            onStartStudentRound={handleStartCoopRoundFromBar}
            onSetStudentRewardGoal={handleSetRewardGoalWords}
            defaultRewardGoalWords={rewardGoalWords}
            activeMode={currentMode}
            activePetDictationFormat={activePetDictationFormat}
            activeTypingDictationFormat={typingDictationFormat}
            activeSpeedChunkMode={speedDictationChunkMode}
            onSetTypingDictationFormat={handleSetTypingDictationFormat}
            onSetSpeedChunkMode={handleSetSpeedChunkMode}
            studentCatDisplayLevel={effectiveClassicDisplayLevel}
            onSetStudentCatLevel={handleSetStudentCatLevel}
            chatMessages={coopChatMessages}
            onSendChatMessage={handleSendCoopChatMessage}
            activeNotification={activeTeacherNotification}
            onDismissNotification={() => setActiveTeacherNotification(null)}
          />

          {/* Lazy Co-op Multiplayer Bar (MQTT over WebSockets - connects only when user opens Co-op) */}
          <CoopBar
            isOpen={isCoopOpen && !isStudyRoomActive}
            isPanelCollapsed={isCoopPanelCollapsed}
            onTogglePanelCollapse={() => setIsCoopPanelCollapsed(prev => !prev)}
            onCloseCoop={() => {
              handleLeaveCoopRoom();
              setIsCoopOpen(false);
              setIsCoopPanelCollapsed(false);
              setHasGlobalChatBadge(false);
              if (currentMode === 'global_chat') {
                setCurrentMode('classic_pet');
              }
            }}
            roomCode={roomRole === 'player' ? coopRoomCode : null}
            isHost={isCoopHost}
            connectionStatus={coopConnectionStatus}
            isMatchmaking={isMatchmaking}
            players={coopPlayers}
            selfId={selfPlayerId}
            playerName={playerName}
            onChangePlayerName={setPlayerName}
            onCreateRoom={handleCreateCoopRoom}
            onJoinRoom={handleJoinCoopRoom}
            onFindRandomPlayer={handleFindRandomCoopPlayer}
            onLeaveRoom={handleLeaveCoopRoom}
            onStartCoopRound={handleStartCoopRoundFromBar}
            activeTypingDictationFormat={typingDictationFormat}
            activeSpeedChunkMode={speedDictationChunkMode}
          />

          {/* Reward Training Notification Banner */}
          {isRewardMode && (
            <div
              data-testid="reward-active-banner"
              className="w-full max-w-4xl bg-gradient-to-r from-amber-100 via-amber-50 to-orange-100 border-2 border-amber-300 text-amber-950 px-4 py-2 rounded-2xl mb-2 flex items-center justify-between text-xs font-bold animate-fade-in shadow-sm flex-wrap gap-2"
            >
              <span className="flex items-center gap-2">
                <span className="text-xl">{rewardGoalInfo.isGoalReached ? '🏆' : '🎁'}</span>
                <span>
                  {rewardGoalInfo.isGoalReached ? (
                    <b className="text-emerald-800">
                      Молодец! Ты напечатал {rewardGoalWords} слов за сегодня! Можешь отдыхать!
                    </b>
                  ) : (
                    <>
                      Цель тренировки на сегодня: <b>{sessionWordCount} из {rewardGoalWords} слов</b> (осталось {rewardGoalInfo.wordsRemaining})
                    </>
                  )}
                </span>
              </span>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="bg-white/90 px-2.5 py-1 rounded-xl text-amber-900 border border-amber-300">
                  Слов сегодня: <b>{sessionWordCount} / {rewardGoalWords}</b>
                </span>
                <span className="bg-amber-200 px-3 py-1 rounded-xl text-amber-950 font-mono text-sm font-black border border-amber-300">
                  +{formatTimerClock(rewardSeconds)}
                </span>
                {isCoopRoomActive && coopPartner && (
                  <span className="bg-indigo-600 text-white px-2.5 py-1 rounded-xl border border-indigo-400 flex items-center gap-1.5 shadow-2xs">
                    <span>🐾 Друг ({coopPartner.name}): Слов <b>{coopPartner.sessionWordsTotal}</b></span>
                    <span>|</span>
                    <span className="font-mono text-amber-200">+{formatTimerClock(coopPartner.rewardSecondsTotal)}</span>
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setIsRewardTimerActive(true)}
                  className="px-3 py-1 bg-amber-500 hover:bg-amber-600 text-white rounded-xl shadow-sm transition active:scale-95 cursor-pointer"
                  title="Открыть настройки цели слов и таймер отдыха"
                >
                  Цель и отдых 🍿
                </button>
                <button
                  type="button"
                  onClick={() => setIsRewardMode(false)}
                  className="px-2.5 py-1 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-xl transition cursor-pointer"
                  title="Скрыть полоску режима награды"
                >
                  Выкл
                </button>
              </div>
            </div>
          )}

          {/* Content View Based on Active Mode */}
          <main className="w-full flex flex-col items-center">
            {currentMode === 'classic_pet' && (
              <ClassicPetMode
                stats={stats}
                onUpdateStats={(updater) => {
                  typedInCurrentSessionRef.current = true;
                  setStatsDate(getTodayLocalDateString());
                  setStats(updater);
                }}
                xp={xp}
                level={level}
                displayLevel={effectiveClassicDisplayLevel}
                onAddXp={handleAddXp}
                wordsTypedCount={wordsTypedCount}
                onIncrementWordsCount={() => {}}
                soundEnabled={soundEnabled}
                kbScale={kbScale}
                onSetKbScale={setKbScale}
                isMobileMode={isMobileMode}
                onToggleMobileMode={() => setIsMobileMode(!isMobileMode)}
                isRewardMode={isRewardMode}
                onAddRewardSeconds={(sec) => setRewardSeconds(s => s + sec)}
                rewardSeconds={rewardSeconds}
                sessionWordCount={sessionWordCount}
                onIncrementSessionWordCount={() => {}}
                onWordCompleted={handleWordCompletedInAnyMode}
                questAnnounceMessage={questAnnounceMessage}
                onClearQuestAnnounce={() => setQuestAnnounceMessage(null)}
                onUnlockAchievement={unlockAchievement}
                isStudyRoomActive={isStudyRoomActive}
                roomRole={roomRole}
                coopPartner={coopPartner}
                coopSharedConfig={coopSharedConfig}
                onPublishCoopConfig={handlePublishCoopConfig}
                onUpdateCoopSelfProgress={handleUpdateCoopSelfProgress}
                onDictationFormatChange={setActivePetDictationFormat}
              />
            )}

            {currentMode === 'speed_text' && (
              <SpeedTextMode
                user={user}
                playerName={playerName}
                onChangePlayerName={setPlayerName}
                soundEnabled={soundEnabled}
                onSaveRecord={handleSaveScoreRecord}
                onAddXp={handleAddXp}
                kbScale={kbScale}
                onSetKbScale={setKbScale}
                isMobileMode={isMobileMode}
                onToggleMobileMode={() => setIsMobileMode(!isMobileMode)}
                isFocusMode={isFocusMode}
                isRewardMode={isRewardMode}
                onWordCompleted={handleWordCompletedInAnyMode}
                onSpeedTextCompleted={handleSpeedTextCompleted}
                isCoopRoomActive={isCoopRoomActive}
                isCoopHost={isCoopHost}
                coopPartner={coopPartner}
                coopSharedConfig={coopSharedConfig}
                coopRoundTrigger={coopRoundTrigger}
                onPublishCoopConfig={handlePublishCoopConfig}
                onUpdateCoopSelfProgress={handleUpdateCoopSelfProgress}
                dictationFormat={typingDictationFormat}
                onDictationFormatChange={handleSetTypingDictationFormat}
                speedChunkMode={speedDictationChunkMode}
                onSpeedChunkModeChange={handleSetSpeedChunkMode}
              />
            )}

            {currentMode === 'word_goal' && (
              <WordGoalMode
                user={user}
                playerName={playerName}
                onChangePlayerName={setPlayerName}
                soundEnabled={soundEnabled}
                onSaveRecord={handleSaveScoreRecord}
                onAddXp={handleAddXp}
                kbScale={kbScale}
                onSetKbScale={setKbScale}
                isMobileMode={isMobileMode}
                onToggleMobileMode={() => setIsMobileMode(!isMobileMode)}
                isRewardMode={isRewardMode}
                onWordCompleted={handleWordCompletedInAnyMode}
                onMarathonCompleted={handleMarathonCompleted}
                isCoopRoomActive={isCoopRoomActive}
                isCoopHost={isCoopHost}
                coopPartner={coopPartner}
                coopSharedConfig={coopSharedConfig}
                coopRoundTrigger={coopRoundTrigger}
                onPublishCoopConfig={handlePublishCoopConfig}
                onUpdateCoopSelfProgress={handleUpdateCoopSelfProgress}
                dictationFormat={typingDictationFormat}
                onDictationFormatChange={handleSetTypingDictationFormat}
              />
            )}

            {currentMode === 'letter_sprint' && (
              <LetterSprintMode
                user={user}
                playerName={playerName}
                onChangePlayerName={setPlayerName}
                soundEnabled={soundEnabled}
                onSaveRecord={handleSaveScoreRecord}
                onAddXp={handleAddXp}
                kbScale={kbScale}
                onSetKbScale={setKbScale}
                isMobileMode={isMobileMode}
                onToggleMobileMode={() => setIsMobileMode(!isMobileMode)}
                isRewardMode={isRewardMode}
                onWordCompleted={handleWordCompletedInAnyMode}
                onUnlockAchievement={unlockAchievement}
                onLetterMastered={handleLetterMastered}
                learnedAlphabetLetters={parseLearnedAlphabetLetters(questCounters.learnedAlphabetLetters)}
                isCoopRoomActive={isCoopRoomActive}
                isCoopHost={isCoopHost}
                coopPartner={coopPartner}
                coopSharedConfig={coopSharedConfig}
                coopRoundTrigger={coopRoundTrigger}
                onPublishCoopConfig={handlePublishCoopConfig}
                onUpdateCoopSelfProgress={handleUpdateCoopSelfProgress}
                dictationFormat={typingDictationFormat}
                onDictationFormatChange={handleSetTypingDictationFormat}
              />
            )}

            {currentMode === 'cat_chat' && (
              <CatChatMode
                catLevel={displayLevel}
                soundEnabled={soundEnabled}
                onAddXp={handleAddXp}
                kbScale={kbScale}
                onSetKbScale={setKbScale}
                isMobileMode={isMobileMode}
                onToggleMobileMode={() => setIsMobileMode(!isMobileMode)}
                isRewardMode={isRewardMode}
                onWordCompleted={handleWordCompletedInAnyMode}
                onChatSent={handleChatSent}
                isCoopRoomActive={isCoopRoomActive}
                coopRoomCode={coopRoomCode}
                coopPartner={coopPartner}
                coopChatMessages={coopChatMessages}
                onSendCoopChatMessage={handleSendCoopChatMessage}
                onClearCoopChatMessages={() => setCoopChatMessages([])}
                selfPlayerId={selfPlayerId}
              />
            )}

            {currentMode === 'global_chat' && (
              <GlobalCoopChatMode
                catLevel={displayLevel}
                soundEnabled={soundEnabled}
                onAddXp={handleAddXp}
                kbScale={kbScale}
                onSetKbScale={setKbScale}
                isMobileMode={isMobileMode}
                onToggleMobileMode={() => setIsMobileMode(!isMobileMode)}
                onWordCompleted={handleWordCompletedInAnyMode}
                onChatSent={handleChatSent}
                selfPlayerId={selfPlayerId}
                coopRoomCode={roomRole === 'player' ? coopRoomCode : null}
                globalOnlinePlayers={globalOnlinePlayers}
                globalChatMessages={globalChatMessages}
                globalLobbyStatus={globalLobbyStatus}
                onSendGlobalChatMessage={handleSendGlobalChatMessage}
                onClearGlobalChatMessages={() => setGlobalChatMessages([])}
                onCreateRoom={handleCreateCoopRoom}
                onJoinRoom={handleJoinCoopRoom}
                onExitGlobalChat={handleExitGlobalChat}
              />
            )}

            {currentMode === 'reading' && (
              <React.Suspense
                fallback={
                  <div className="w-full max-w-3xl bg-white/90 rounded-3xl border border-teal-200 p-8 text-center font-black text-teal-800 shadow-xs">
                    Загружаем тренажёр чтения вслух... 📖
                  </div>
                }
              >
                <ReadingHubMode
                  catLevel={effectiveClassicDisplayLevel}
                  stats={stats}
                  onUpdateStats={(updater) => {
                    typedInCurrentSessionRef.current = true;
                    setStatsDate(getTodayLocalDateString());
                    setStats(updater);
                  }}
                  xp={xp}
                  level={level}
                  soundEnabled={soundEnabled}
                  onAddXp={handleAddXp}
                  onWordCompleted={handleWordCompletedInAnyMode}
                  onReadingTextCompleted={handleReadingTextCompleted}
                  isRewardMode={isRewardMode}
                  onAddRewardSeconds={(sec) => setRewardSeconds(s => s + sec)}
                  questAnnounceMessage={questAnnounceMessage}
                  onClearQuestAnnounce={() => setQuestAnnounceMessage(null)}
                  onUnlockAchievement={unlockAchievement}
                  isStudyRoomActive={isStudyRoomActive}
                  isCoopRoomActive={isCoopRoomActive}
                  isCoopHost={isCoopHost}
                  coopPartner={coopPartner}
                  coopSharedConfig={coopSharedConfig}
                  coopRoundTrigger={coopRoundTrigger}
                  onPublishCoopConfig={handlePublishCoopConfig}
                  onUpdateCoopSelfProgress={handleUpdateCoopSelfProgress}
                  roomRole={roomRole}
                  requestedSubMode={requestedReadingSubMode}
                  onSubModeChange={setRequestedReadingSubMode}
                  isFocusMode={isFocusMode}
                  onRequestFocusMode={handleRequestFocusMode}
                />
              </React.Suspense>
            )}
          </main>
        </div>
      </div>

      {/* Growth, Wardrobe and Reset Modal */}
      <GrowthWardrobeModal
        isOpen={showGrowthWardrobe}
        onClose={() => setShowGrowthWardrobe(false)}
        xp={xp}
        level={level}
        displayLevel={effectiveClassicDisplayLevel}
        onSelectDisplayLevel={(lvl) => {
          if (isStudyRoomActive && roomRole === 'teacher') {
            handleSetStudentCatLevel(lvl);
          } else {
            setDisplayLevel(lvl);
          }
        }}
        hasUnlockedAllAges={hasUnlockedAllAges || (isStudyRoomActive && roomRole === 'teacher')}
        onResetProgress={handleResetProgress}
      />

      {/* Dedicated Quests Modal (6 Daily 5-min Quests + 30 Long-term Quests) */}
      <DailyQuestsModal
        isOpen={showQuestsModal}
        onClose={() => setShowQuestsModal(false)}
        achievements={achievements}
        onClaimQuest={handleClaimQuest}
        streakDays={streakDays}
        wordsTypedCount={wordsTypedCount}
      />

      {/* Leaderboard Modal (1. Personal Self-Competition  2. Global Top-50) */}
      <LeaderboardModal
        isOpen={showLeaderboard}
        onClose={() => setShowLeaderboard(false)}
        localRecords={localRecords}
        currentUserId={user?.uid}
        playerName={playerName}
        onChangePlayerName={setPlayerName}
        streakDays={streakDays}
        wordsTypedCount={wordsTypedCount}
      />

      {/* Help Modal */}
      <HelpModal
        isOpen={showHelp}
        onClose={() => setShowHelp(false)}
      />
    </div>
  );
}
