import React, { useState, useEffect, useRef } from 'react';
import {
  GraduationCap,
  Mic,
  MicOff,
  Bell,
  Send,
  Volume2,
  Wifi,
  LogIn,
  LogOut,
  CheckCircle2,
  Zap,
  Eye,
  Award,
  MessageCircle,
  Play,
  ChevronDown,
  ChevronUp,
  X,
  Sparkles,
  BookOpen,
  Gift
} from 'lucide-react';
import {
  CoopPlayerState,
  CoopActiveMode,
  PetDictationFormat,
  RoomParticipantRole,
  TeacherNotificationTone,
  isValidRoomCode,
  LAST_STUDY_CODE_STORAGE_KEY
} from '../utils/mqttCoopRoom';
import { CatLevel } from '../types';
import { STUDY_CAT_STAGES, getStudyModeTitle } from '../utils/studyPetSync';
import { SPEED_CHUNK_OPTIONS, SpeedTextChunkMode } from '../utils/textDictationChunks';
import { REWARD_GOAL_PRESETS, sanitizeRewardGoalWords } from '../data/quests';
import { CoopChatMessageItem } from './CatChatMode';
import { speakRussianText } from '../utils/soundAndEffects';

export interface TeacherNotificationBannerItem {
  id: string;
  senderName: string;
  text: string;
  tone: TeacherNotificationTone;
  timestamp: number;
}

interface StudyBarProps {
  isOpen: boolean;
  isPanelCollapsed?: boolean;
  onTogglePanelCollapse?: () => void;
  onCloseStudy: () => void;
  roomCode: string | null;
  studyRole: RoomParticipantRole;
  connectionStatus: 'idle' | 'connecting' | 'connected' | 'disconnected';
  players: CoopPlayerState[];
  selfId: string;
  playerName: string;
  onChangePlayerName: (name: string) => void;
  onCreateTeacherRoom: () => void;
  onJoinTeacherRoom: (code: string) => void;
  onJoinStudentRoom: (code: string) => void;
  onLeaveStudyRoom: () => void;
  // Live voice (Alt + 3)
  isMicTalking: boolean;
  micVolumePercent?: number;
  isReceivingPartnerAudio?: boolean;
  micError: string | null;
  onToggleMic: () => void;
  // Teacher actions
  onSendTeacherNotification: (text: string, tone: TeacherNotificationTone, speakAloud: boolean) => void;
  onSwitchStudentMode: (
    mode: CoopActiveMode,
    readingSubMode?: 'words' | 'karaoke',
    petDictationFormat?: PetDictationFormat
  ) => void;
  onStartStudentRound: () => void;
  onSetStudentRewardGoal?: (goalWords: number) => void;
  defaultRewardGoalWords?: number;
  // Study Cat Growth & Dictation Sync
  activeMode?: CoopActiveMode;
  activePetDictationFormat?: PetDictationFormat;
  activeTypingDictationFormat?: PetDictationFormat;
  activeSpeedChunkMode?: SpeedTextChunkMode;
  onSetTypingDictationFormat?: (format: PetDictationFormat) => void;
  onSetSpeedChunkMode?: (chunkMode: SpeedTextChunkMode) => void;
  studentCatDisplayLevel?: CatLevel;
  onSetStudentCatLevel?: (lvl: CatLevel) => void;
  // Chat with student / teacher
  chatMessages: CoopChatMessageItem[];
  onSendChatMessage: (text: string) => void;
  // Incoming notification banner for student
  activeNotification: TeacherNotificationBannerItem | null;
  onDismissNotification: () => void;
}

const QUICK_TEACHER_NOTIFICATIONS: {
  label: string;
  text: string;
  tone: TeacherNotificationTone;
  emoji: string;
}[] = [
  {
    emoji: '⚡',
    label: 'Давай быстрей!',
    text: 'Давай быстрей! Не отвлекайся, у тебя отлично получается!',
    tone: 'hurry',
  },
  {
    emoji: '👀',
    label: 'Внимательнее к буквам!',
    text: 'Смотри внимательно на экран и проверяй каждую букву!',
    tone: 'attention',
  },
  {
    emoji: '🌟',
    label: 'Молодец! Так держать!',
    text: 'Молодец! Ты очень стараешься, так держать!',
    tone: 'praise',
  },
  {
    emoji: '👐',
    label: 'Следи за пальчиками!',
    text: 'Поставь пальчики ровно на клавиатуру и не спеши!',
    tone: 'attention',
  },
  {
    emoji: '🎯',
    label: 'Ещё 5 слов!',
    text: 'Давай напечатаем ещё пять слов до отличного результата!',
    tone: 'task',
  },
];

export const StudyBar: React.FC<StudyBarProps> = ({
  isOpen,
  isPanelCollapsed = false,
  onTogglePanelCollapse,
  onCloseStudy,
  roomCode,
  studyRole,
  connectionStatus,
  players,
  selfId,
  playerName,
  onChangePlayerName,
  onCreateTeacherRoom,
  onJoinTeacherRoom,
  onJoinStudentRoom,
  onLeaveStudyRoom,
  isMicTalking,
  micVolumePercent = 0,
  isReceivingPartnerAudio = false,
  micError,
  onToggleMic,
  onSendTeacherNotification,
  onSwitchStudentMode,
  onStartStudentRound,
  onSetStudentRewardGoal,
  defaultRewardGoalWords = 200,
  activeMode,
  activePetDictationFormat = 'off',
  activeTypingDictationFormat = 'off',
  activeSpeedChunkMode = 'sentence',
  onSetTypingDictationFormat,
  onSetSpeedChunkMode,
  studentCatDisplayLevel,
  onSetStudentCatLevel,
  chatMessages,
  onSendChatMessage,
  activeNotification,
  onDismissNotification,
}) => {
  const [joinCodeInput, setJoinCodeInput] = useState<string>(() => {
    try {
      const saved = typeof localStorage !== 'undefined' ? localStorage.getItem(LAST_STUDY_CODE_STORAGE_KEY) : '';
      return saved && isValidRoomCode(saved) ? saved.trim() : '';
    } catch {
      return '';
    }
  });
  const [customNotifyText, setCustomNotifyText] = useState<string>('');
  const [speakNotifyAloud, setSpeakNotifyAloud] = useState<boolean>(true);
  const [chatInput, setChatInput] = useState<string>('');
  const [isDashboardExpanded, setIsDashboardExpanded] = useState<boolean>(true);
  const [isStudentChatOpen, setIsStudentChatOpen] = useState<boolean>(false);
  const [sentNoticeFeedback, setSentNoticeFeedback] = useState<string | null>(null);
  const [teacherAssignedGoal, setTeacherAssignedGoal] = useState<number>(() =>
    sanitizeRewardGoalWords(defaultRewardGoalWords)
  );
  const [teacherGoalInput, setTeacherGoalInput] = useState<string>(() =>
    String(sanitizeRewardGoalWords(defaultRewardGoalWords))
  );
  const [goalSavedFeedback, setGoalSavedFeedback] = useState<string | null>(null);

  const prevChatLenRef = useRef<number>(chatMessages.length);
  const chatEndRef = useRef<HTMLDivElement>(null);

  // Automatically open student chat drawer when a new message arrives from teacher
  useEffect(() => {
    if (chatMessages.length > prevChatLenRef.current) {
      const latest = chatMessages[chatMessages.length - 1];
      if (latest && latest.senderId !== selfId && studyRole === 'student') {
        setIsStudentChatOpen(true);
      }
      setTimeout(() => {
        chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    }
    prevChatLenRef.current = chatMessages.length;
  }, [chatMessages, selfId, studyRole]);

  const partner = players.find((p) => p.playerId !== selfId) || null;
  const isTeacher = studyRole === 'teacher';
  const isStudent = studyRole === 'student';

  // Sync displayed student goal when partner telemetry reports their active rewardGoalWords
  useEffect(() => {
    if (partner?.rewardGoalWords) {
      const clean = sanitizeRewardGoalWords(partner.rewardGoalWords);
      setTeacherAssignedGoal(clean);
      setTeacherGoalInput(String(clean));
    }
  }, [partner?.rewardGoalWords]);

  const studentDailyWords = partner?.dailyWordsTyped ?? partner?.sessionWordsTotal ?? 0;
  const studentGoalWords = sanitizeRewardGoalWords(partner?.rewardGoalWords ?? teacherAssignedGoal);
  const studentGoalPercent = Math.min(100, Math.max(0, Math.round((studentDailyWords / studentGoalWords) * 100)));
  const isStudentGoalReached = studentDailyWords >= studentGoalWords;

  const handleApplyStudentGoal = (nextGoal: number) => {
    const clean = sanitizeRewardGoalWords(nextGoal);
    setTeacherAssignedGoal(clean);
    setTeacherGoalInput(String(clean));
    onSetStudentRewardGoal?.(clean);
    setGoalSavedFeedback(`Цель в Награде для ученика: ${clean} слов`);
    setTimeout(() => setGoalSavedFeedback(null), 2600);
  };

  const formatClock = (seconds: number = 0) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const handleJoinStudentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = joinCodeInput.trim();
    if (isValidRoomCode(cleaned)) {
      onJoinStudentRoom(cleaned);
    }
  };

  const handleJoinTeacherClick = () => {
    const cleaned = joinCodeInput.trim();
    if (isValidRoomCode(cleaned)) {
      onJoinTeacherRoom(cleaned);
    }
  };

  const handleTriggerNotification = (text: string, tone: TeacherNotificationTone) => {
    const cleaned = text.trim();
    if (!cleaned) return;
    onSendTeacherNotification(cleaned, tone, speakNotifyAloud);
    setSentNoticeFeedback(`Отправлено: «${cleaned}»`);
    setTimeout(() => setSentNoticeFeedback(null), 2500);
  };

  const handleSendChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = chatInput.trim();
    if (!cleaned) return;
    onSendChatMessage(cleaned);
    setChatInput('');
  };

  const effectiveDashboardOpen = !isPanelCollapsed && isDashboardExpanded;

  const handleToggleCollapse = () => {
    if (onTogglePanelCollapse) {
      onTogglePanelCollapse();
    } else {
      setIsDashboardExpanded((v) => !v);
    }
  };

  if (!isOpen && !roomCode && !activeNotification) return null;

  return (
    <>
      {/* Prominent Floating Teacher Notification Popup for Student (ALWAYS visible even if StudyBar is collapsed!) */}
      {activeNotification && (
        <div
          data-testid="teacher-notification-banner"
          className="fixed top-4 left-1/2 -translate-x-1/2 z-50 w-[94%] max-w-xl animate-bounce"
        >
          <div
            className={`rounded-3xl p-4 sm:p-5 shadow-2xl border-2 text-white flex items-center justify-between gap-4 ${
              activeNotification.tone === 'hurry'
                ? 'bg-gradient-to-r from-amber-500 via-orange-600 to-rose-600 border-amber-200'
                : activeNotification.tone === 'praise'
                ? 'bg-gradient-to-r from-emerald-500 via-teal-600 to-emerald-700 border-emerald-200'
                : 'bg-gradient-to-r from-indigo-600 via-purple-600 to-indigo-800 border-indigo-200'
            }`}
          >
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-white/20 flex items-center justify-center text-2xl shrink-0 shadow-inner">
                {activeNotification.tone === 'hurry'
                  ? '⚡'
                  : activeNotification.tone === 'praise'
                  ? '🌟'
                  : '👩‍🏫'}
              </div>
              <div>
                <div className="text-[11px] font-black uppercase tracking-wider text-amber-200">
                  Уведомление от учителя ({activeNotification.senderName}):
                </div>
                <div className="text-base sm:text-xl font-black leading-snug">
                  {activeNotification.text}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => speakRussianText(activeNotification.text)}
                className="p-2.5 rounded-xl bg-white/20 hover:bg-white/30 text-white transition cursor-pointer"
                title="Озвучить уведомление учителя"
              >
                <Volume2 className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={onDismissNotification}
                className="px-3.5 py-2 rounded-xl bg-white text-slate-900 font-black text-xs hover:bg-amber-50 transition shadow cursor-pointer"
              >
                Понятно!
              </button>
            </div>
          </div>
        </div>
      )}

      {/* When Teacher collapses the dashboard via "Свернуть пульт", hide the heavy box (controls remain in TopFocusBar),
          OR for Student when isPanelCollapsed is false (or chat/mic row is shown), render compact student bar */}
      {isOpen && (!isPanelCollapsed || !roomCode) && (
        <div
          translate="no"
          className="notranslate w-full max-w-7xl bg-gradient-to-r from-emerald-700 via-teal-700 to-indigo-800 text-white rounded-2xl shadow-md border border-emerald-400/50 px-3 sm:px-3.5 py-2.5 mb-2 flex flex-col gap-2.5 animate-fade-in"
        >
          {!roomCode ? (
            /* Study Mode Lobby: Create Room as Teacher OR Enter/Return by 2-digit code as Teacher or Student */
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="flex items-center gap-1.5 font-black text-xs sm:text-sm bg-white/15 px-3 py-1.5 rounded-xl">
                  <GraduationCap className="w-4 h-4 text-amber-300" />
                  <span>Режим «Учёба» (Учитель и Ученик)</span>
                </span>

                <input
                  type="text"
                  value={playerName}
                  onChange={(e) => onChangePlayerName(e.target.value)}
                  placeholder="Твоё имя..."
                  maxLength={20}
                  aria-label="Имя учителя или ученика"
                  className="px-3 py-1.5 rounded-xl bg-white/95 text-slate-800 text-xs font-bold w-36 sm:w-40 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-300"
                />

                <button
                  type="button"
                  data-testid="study-create-teacher-btn"
                  onClick={onCreateTeacherRoom}
                  className="px-3.5 py-1.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs rounded-xl shadow-sm transition active:scale-95 flex items-center gap-1.5 cursor-pointer"
                >
                  <GraduationCap className="w-4 h-4" />
                  <span>Создать комнату (Учитель)</span>
                </button>

                <form
                  onSubmit={handleJoinStudentSubmit}
                  className="flex items-center gap-1.5 flex-wrap bg-slate-950/30 border border-white/20 px-2.5 py-1.5 rounded-xl"
                >
                  <input
                    type="text"
                    data-testid="study-room-code-input"
                    inputMode="numeric"
                    maxLength={2}
                    value={joinCodeInput}
                    onChange={(e) => setJoinCodeInput(e.target.value.replace(/\D/g, '').slice(0, 2))}
                    placeholder="Код (10-99)"
                    aria-label="Код урока из 2 цифр"
                    className="w-24 px-2.5 py-1.5 rounded-xl bg-white/95 text-slate-900 font-mono font-black text-xs text-center placeholder:text-slate-400 placeholder:font-sans focus:outline-none focus:ring-2 focus:ring-amber-300"
                  />
                  <button
                    type="button"
                    data-testid="study-join-teacher-btn"
                    disabled={!isValidRoomCode(joinCodeInput)}
                    onClick={handleJoinTeacherClick}
                    className="px-3 py-1.5 bg-amber-300 hover:bg-amber-200 disabled:opacity-40 text-slate-950 font-black text-xs rounded-xl shadow-sm transition active:scale-95 flex items-center gap-1 cursor-pointer"
                    title="Войти или вернуться в комнату по коду как Учитель"
                  >
                    <GraduationCap className="w-3.5 h-3.5" />
                    <span>Войти по коду (Учитель)</span>
                  </button>
                  <button
                    type="submit"
                    data-testid="study-join-student-btn"
                    disabled={!isValidRoomCode(joinCodeInput)}
                    className="px-3 py-1.5 bg-emerald-400 hover:bg-emerald-300 disabled:opacity-40 text-slate-950 font-black text-xs rounded-xl shadow-sm transition active:scale-95 flex items-center gap-1 cursor-pointer"
                    title="Войти или вернуться в комнату по коду как Ученик"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    <span>Войти по коду (Ученик)</span>
                  </button>
                </form>
              </div>

              <button
                type="button"
                onClick={onCloseStudy}
                className="p-1.5 rounded-xl bg-white/10 hover:bg-rose-500/80 text-white/90 hover:text-white transition flex items-center gap-1 text-xs font-bold cursor-pointer"
                title="Закрыть панель учёбы"
              >
                <X className="w-4 h-4" />
                <span className="hidden sm:inline">Закрыть</span>
              </button>
            </div>
          ) : (
            /* Active Study Room (Teacher or Student view) */
            <div className="flex flex-col gap-2.5">
              {/* Top Status & Live Phone Microphone Row (Always visible on mobile & desktop, never hidden!) */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 flex-wrap">
                    <div
                      data-testid="study-room-status"
                      className="bg-slate-950/40 border border-white/25 px-3 py-1.5 rounded-xl font-mono font-black text-xs sm:text-sm flex items-center gap-2 shadow-inner"
                    >
                      <Wifi
                        className={`w-3.5 h-3.5 ${
                          connectionStatus === 'connected'
                            ? 'text-emerald-400'
                            : 'text-amber-300 animate-pulse'
                        }`}
                      />
                      <span>
                        Код урока: {roomCode} | {isTeacher ? '👩‍🏫 Учитель' : '🎒 Ученик'}
                      </span>
                    </div>

                    {/* Partner connection status */}
                    {partner ? (
                      <span className="text-xs font-bold bg-emerald-500/30 border border-emerald-300/50 px-2.5 py-1 rounded-xl flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                        <span>
                          {isTeacher
                            ? `Ученик: ${partner.name}`
                            : `Учитель: ${partner.name}`}
                        </span>
                      </span>
                    ) : (
                      <span className="text-xs font-bold bg-white/10 px-2.5 py-1 rounded-xl text-amber-200">
                        {isTeacher ? (
                          <>
                            ⏳ Скажи ученику код <b className="font-mono text-white">{roomCode}</b>
                          </>
                        ) : (
                          <>⏳ Ожидание подключения учителя...</>
                        )}
                      </span>
                    )}

                    {/* Two-Way Live Voice Button (Alt + 3) — ALWAYS rendered for both Student and Teacher on mobile & desktop */}
                    <button
                      type="button"
                      data-testid="study-mic-toggle"
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onToggleMic();
                      }}
                      className={`min-h-[40px] px-4 py-2 rounded-xl font-black text-xs sm:text-sm transition flex items-center gap-2 shadow-md active:scale-95 touch-manipulation cursor-pointer ${
                        isMicTalking
                          ? 'bg-rose-500 hover:bg-rose-600 text-white ring-2 ring-amber-300'
                          : 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                      }`}
                      title="Живая голосовая связь как по телефону (горячая клавиша Alt + 3)"
                    >
                      {isMicTalking ? (
                        <>
                          <Mic className="w-4 h-4 animate-bounce shrink-0" />
                          <span>🔴 Выкл. микрофон (В эфире)</span>
                          <span
                            className="w-10 sm:w-12 h-2.5 bg-rose-950/60 rounded-full overflow-hidden border border-white/30 inline-flex items-center"
                            title={`Уровень твоего голоса: ${micVolumePercent}%`}
                          >
                            <span
                              className="h-full bg-gradient-to-r from-emerald-300 via-amber-300 to-white rounded-full transition-all duration-75"
                              style={{ width: `${Math.max(12, micVolumePercent)}%` }}
                            />
                          </span>
                        </>
                      ) : (
                        <>
                          <MicOff className="w-4 h-4 shrink-0" />
                          <span>
                            {isTeacher ? '🎤 Говорить ученику' : '🎤 Сказать учителю'}
                          </span>
                          <span className="hidden md:inline text-[11px] opacity-75">(Alt+3)</span>
                        </>
                      )}
                    </button>

                    {/* Live indicator when the OTHER participant is talking or audio packets are arriving */}
                    {(partner?.isVoiceTalking || isReceivingPartnerAudio) && (
                      <span
                        data-testid="study-partner-talking-badge"
                        className="px-3 py-1.5 rounded-xl bg-rose-500/90 border border-amber-200 text-white font-black text-xs flex items-center gap-1.5 animate-pulse shadow"
                      >
                        <Volume2 className="w-4 h-4 shrink-0" />
                        <span>
                          {isTeacher
                            ? `🔊 Ученик (${partner?.name || 'Ребёнок'}) говорит...`
                            : `🔊 Учитель (${partner?.name || 'Учитель'}) говорит... Слушай!`}
                        </span>
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap">
                    {isStudent && (
                      <button
                        type="button"
                        data-testid="study-student-chat-toggle"
                        onClick={() => setIsStudentChatOpen((v) => !v)}
                        className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold text-xs flex items-center gap-1.5 transition cursor-pointer"
                      >
                        <MessageCircle className="w-4 h-4 text-amber-300" />
                        <span>Чат с учителем ({chatMessages.length})</span>
                      </button>
                    )}

                    <button
                      type="button"
                      data-testid="study-collapse-btn"
                      onClick={handleToggleCollapse}
                      className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold text-xs flex items-center gap-1 transition cursor-pointer"
                    >
                      {effectiveDashboardOpen ? (
                        <>
                          <ChevronUp className="w-4 h-4" />
                          <span>{isTeacher ? '^ Свернуть пульт' : 'Свернуть'}</span>
                        </>
                      ) : (
                        <>
                          <ChevronDown className="w-4 h-4" />
                          <span>{isTeacher ? 'Развернуть пульт' : 'Развернуть'}</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      data-testid="study-leave-room-btn"
                      onClick={onLeaveStudyRoom}
                      className="min-h-[38px] px-3 py-1.5 bg-rose-500/80 hover:bg-rose-500 text-white font-bold text-xs rounded-xl transition flex items-center gap-1 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Выйти</span>
                    </button>
                  </div>
                </div>

                {/* Microphone permission / browser error clearly shown right below the button on mobile & desktop */}
                {micError && (
                  <div
                    data-testid="study-mic-error"
                    className="w-full text-xs bg-rose-900/80 border border-rose-300/60 text-rose-100 px-3 py-2 rounded-xl font-bold flex items-center gap-2"
                  >
                    <span>⚠️ {micError}</span>
                  </div>
                )}
              </div>

              {/* TEACHER LIVE DASHBOARD: Live screen monitoring, Quick Notifications, Completed Work Inspection & Chat */}
              {isTeacher && effectiveDashboardOpen && (
                <div data-testid="teacher-dashboard" className="grid grid-cols-1 lg:grid-cols-3 gap-3 pt-1">
                  {/* Column 1: Live Student Screen & Remote Mode Control */}
                  <div className="bg-slate-950/35 border border-white/20 rounded-2xl p-3.5 flex flex-col justify-between gap-3">
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span className="text-xs font-black uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                          <Eye className="w-4 h-4" />
                          1. Что ученик делает сейчас
                        </span>
                        <span
                          data-testid="teacher-col1-student-mode-badge"
                          className="text-[11px] font-bold bg-white/15 px-2.5 py-0.5 rounded-full"
                        >
                          {partner
                            ? getStudyModeTitle(
                                partner.mode,
                                partner.readingSubMode,
                                partner.petDictationFormat,
                                partner.petActivityType,
                                partner.typingDictationFormat,
                                partner.speedDictationChunkMode
                              )
                            : 'Ожидание ученика'}
                        </span>
                      </div>

                      {partner ? (
                        partner.mode === 'reading' ? (
                          /* Live Student Reading Telemetry in Column 1 */
                          <div
                            data-testid="teacher-col1-reading-telemetry"
                            className="flex flex-col gap-2.5"
                          >
                            <div className="bg-slate-900/75 border border-white/15 rounded-xl p-3 flex flex-col gap-2">
                              <div className="flex items-center justify-between gap-1.5 flex-wrap">
                                <span className="text-[11px] font-black text-teal-200 flex items-center gap-1.5">
                                  <span>{partner.readingLang === 'en' ? '🇬🇧 EN' : '🇷🇺 RU'}</span>
                                  <span>•</span>
                                  <span className="truncate max-w-[170px]">
                                    {partner.readingTitle ||
                                      (partner.readingSubMode === 'karaoke'
                                        ? 'Караоке-чтение'
                                        : 'Слова и слоги')}
                                  </span>
                                </span>

                                {partner.readingIsMicListening ? (
                                  <span className="px-2 py-0.5 rounded-full bg-rose-500/90 text-white text-[10px] font-black animate-pulse">
                                    🔴 Слушает микрофон...
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded-full bg-white/10 text-slate-300 text-[10px] font-bold">
                                    Микрофон ждёт
                                  </span>
                                )}
                              </div>

                              <div>
                                <div className="text-[10px] font-bold uppercase text-slate-400">
                                  Текущее слово на экране ученика:
                                </div>
                                <div
                                  data-testid="teacher-student-reading-expected-word"
                                  className="font-mono text-xl sm:text-2xl font-black text-amber-300 tracking-wider break-words"
                                >
                                  {partner.readingExpectedWord || '—'}
                                </div>
                              </div>

                              {(partner.readingHeardText ||
                                partner.readingLastScore !== undefined ||
                                partner.readingLastFeedback) && (
                                <div className="pt-1.5 border-t border-white/10 flex flex-col gap-1">
                                  <div className="flex items-center justify-between gap-2 flex-wrap text-xs">
                                    <span className="text-slate-300 font-bold">
                                      Услышано:{' '}
                                      <b className="font-mono text-white">
                                        «{partner.readingHeardText || '—'}»
                                      </b>
                                    </span>
                                    {partner.readingLastScore !== undefined && (
                                      <span
                                        className={`px-2 py-0.5 rounded-md font-mono font-black text-[11px] ${
                                          partner.readingLastStatus === 'correct'
                                            ? 'bg-emerald-500/30 text-emerald-200 border border-emerald-400/50'
                                            : partner.readingLastStatus === 'close'
                                            ? 'bg-amber-500/30 text-amber-200 border border-amber-400/50'
                                            : 'bg-rose-500/30 text-rose-200 border border-rose-400/50'
                                        }`}
                                      >
                                        {partner.readingLastScore}%
                                      </span>
                                    )}
                                  </div>
                                  {partner.readingLastFeedback && (
                                    <div className="text-[11px] text-teal-100/90 leading-snug">
                                      {partner.readingLastFeedback}
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>

                            {/* Reading Metrics Grid */}
                            <div className="grid grid-cols-4 gap-1.5 text-center">
                              <div className="bg-white/10 rounded-xl p-2">
                                <div className="text-[10px] text-white/70">Точность</div>
                                <div className="text-sm font-mono font-black text-emerald-300">
                                  {partner.accuracy}%
                                </div>
                              </div>
                              <div className="bg-white/10 rounded-xl p-2">
                                <div className="text-[10px] text-white/70">Прогресс</div>
                                <div className="text-sm font-mono font-black text-sky-300">
                                  {partner.progressPercent}%
                                </div>
                              </div>
                              <div className="bg-white/10 rounded-xl p-2">
                                <div className="text-[10px] text-white/70">Прочитано</div>
                                <div className="text-sm font-mono font-black text-amber-300">
                                  {partner.readingWordsRead ?? partner.wordsCompleted ?? 0}
                                  {partner.readingWordsTotal ? `/${partner.readingWordsTotal}` : ''}
                                </div>
                              </div>
                              <div className="bg-white/10 rounded-xl p-2">
                                <div className="text-[10px] text-white/70">Ошибок</div>
                                <div className="text-sm font-mono font-black text-rose-300">
                                  {partner.readingErrorsCount ?? 0}
                                </div>
                              </div>
                            </div>
                          </div>
                        ) : (
                          /* Standard Typing Telemetry in Column 1 */
                          <div className="flex flex-col gap-2.5">
                            {/* Live word / text being typed by student */}
                            <div className="bg-slate-900/75 border border-white/15 rounded-xl p-3">
                              <div className="text-[10px] font-bold uppercase text-slate-400 mb-1 flex items-center justify-between gap-2">
                                <span>
                                  {(partner.mode === 'classic_pet' && partner.petActivityType === 'dictation_free') ||
                                  ((partner.mode === 'speed_text' || partner.mode === 'word_goal' || partner.mode === 'letter_sprint') &&
                                    partner.typingDictationFormat === 'free')
                                    ? 'Свободный диктант (загаданная фраза):'
                                    : (partner.mode === 'classic_pet' && partner.petActivityType === 'dictation_guided') ||
                                      ((partner.mode === 'speed_text' || partner.mode === 'word_goal' || partner.mode === 'letter_sprint') &&
                                        partner.typingDictationFormat === 'guided')
                                    ? 'Диктант на слух (звёздочки у ученика):'
                                    : 'Текущее слово / текст на экране у ребёнка:'}
                                </span>
                                {partner.petFreeDictationSubmitted &&
                                  partner.petFreeDictationAccuracy !== undefined && (
                                    <span className="px-2 py-0.5 rounded-md bg-emerald-500/25 text-emerald-200 border border-emerald-400/40 font-mono text-[10px] font-black">
                                      {partner.petFreeDictationAccuracy}%
                                    </span>
                                  )}
                              </div>
                              {partner.currentTargetWord ? (
                                (partner.mode === 'classic_pet' && partner.petActivityType === 'dictation_free') ||
                                ((partner.mode === 'speed_text' || partner.mode === 'word_goal' || partner.mode === 'letter_sprint') &&
                                  partner.typingDictationFormat === 'free') ? (
                                  <div className="flex flex-col gap-1.5">
                                    <div className="font-mono text-base sm:text-lg font-black tracking-wider text-amber-300 break-words leading-snug">
                                      {partner.currentTargetWord}
                                    </div>
                                    <div className="text-xs text-slate-300 font-bold border-t border-white/10 pt-1.5">
                                      Ученик пишет:{' '}
                                      <span className="font-mono text-white">
                                        {partner.petFreeDictationText || '…'}
                                      </span>
                                    </div>
                                  </div>
                                ) : (
                                  <div className="font-mono text-lg sm:text-xl font-black tracking-wider break-words leading-snug">
                                    {partner.currentTargetWord.slice(0, 100).split('').map((ch, idx) => {
                                      const typedLen = (partner.currentTypedText || '').length;
                                      const isDone = idx < typedLen;
                                      const isCurrent = idx === typedLen;
                                      return (
                                        <span
                                          key={idx}
                                          className={
                                            isDone
                                              ? 'text-emerald-400'
                                              : isCurrent
                                              ? 'text-amber-300 underline decoration-2'
                                              : 'text-slate-400'
                                          }
                                        >
                                          {ch}
                                        </span>
                                      );
                                    })}
                                  </div>
                                )
                              ) : (
                                <div className="text-xs text-slate-300 italic">
                                  Ученик выбирает задание или готовится к старту...
                                </div>
                              )}
                            </div>

                            {/* Live Metrics Grid */}
                            <div className="grid grid-cols-4 gap-1.5 text-center">
                              <div className="bg-white/10 rounded-xl p-2">
                                <div className="text-[10px] text-white/70">Скорость</div>
                                <div className="text-sm font-mono font-black text-amber-300">
                                  {partner.wpm} WPM
                                </div>
                              </div>
                              <div className="bg-white/10 rounded-xl p-2">
                                <div className="text-[10px] text-white/70">Точность</div>
                                <div className="text-sm font-mono font-black text-emerald-300">
                                  {partner.accuracy}%
                                </div>
                              </div>
                              <div className="bg-white/10 rounded-xl p-2">
                                <div className="text-[10px] text-white/70">Прогресс</div>
                                <div className="text-sm font-mono font-black text-sky-300">
                                  {partner.progressPercent}%
                                </div>
                              </div>
                              <div className="bg-white/10 rounded-xl p-2">
                                <div className="text-[10px] text-white/70">В текущем</div>
                                <div className="text-sm font-mono font-black text-white">
                                  {partner.wordsCompleted} сл.
                                </div>
                              </div>
                            </div>
                          </div>
                        )
                      ) : (
                        <div className="text-xs text-emerald-100/80 bg-white/5 rounded-xl p-4 text-center">
                          Когда ребёнок введёт код <b className="text-amber-300 font-mono">{roomCode}</b> в разделе «Учёба», здесь в реальном времени появится каждое слово и буква, которую он печатает или читает!
                        </div>
                      )}
                    </div>

                    {/* Teacher Remote Mode Switcher for Student (including Cat Dictation & Reading modes) */}
                    <div className="pt-2 border-t border-white/15 flex flex-col gap-2">
                      <div>
                        <div className="text-[10px] font-bold uppercase text-emerald-200 mb-1.5">
                          Переключить режим у ученика / запустить старт:
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {/* Classic Pet Standard */}
                          {(() => {
                            const effMode = partner?.mode || activeMode;
                            const effDict =
                              partner?.mode === 'classic_pet'
                                ? partner.petDictationFormat ||
                                  (partner.petActivityType === 'dictation_guided'
                                    ? 'guided'
                                    : partner.petActivityType === 'dictation_free'
                                    ? 'free'
                                    : 'off')
                                : activePetDictationFormat;
                            const isClassicStandard = effMode === 'classic_pet' && effDict === 'off';
                            const isDictGuided = effMode === 'classic_pet' && effDict === 'guided';
                            const isDictFree = effMode === 'classic_pet' && effDict === 'free';
                            return (
                              <>
                                <button
                                  type="button"
                                  data-testid="teacher-switch-mode-classic_pet"
                                  onClick={() => onSwitchStudentMode('classic_pet', undefined, 'off')}
                                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                                    isClassicStandard
                                      ? 'bg-emerald-400 text-slate-950 font-black shadow-2xs'
                                      : 'bg-white/15 hover:bg-white/25 text-white'
                                  }`}
                                >
                                  🐱 Котик
                                </button>

                                <button
                                  type="button"
                                  data-testid="teacher-switch-mode-dictation-guided"
                                  onClick={() => onSwitchStudentMode('classic_pet', undefined, 'guided')}
                                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                                    isDictGuided
                                      ? 'bg-sky-300 text-slate-950 font-black shadow-2xs ring-2 ring-white/50'
                                      : 'bg-sky-500/35 hover:bg-sky-500/50 text-sky-100 border border-sky-300/40'
                                  }`}
                                  title="Диктант на слух: скрытые буквы звёздочками с подсказками"
                                >
                                  🎧 Диктант
                                </button>

                                <button
                                  type="button"
                                  data-testid="teacher-switch-mode-dictation-free"
                                  onClick={() => onSwitchStudentMode('classic_pet', undefined, 'free')}
                                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                                    isDictFree
                                      ? 'bg-pink-300 text-slate-950 font-black shadow-2xs ring-2 ring-white/50'
                                      : 'bg-pink-500/35 hover:bg-pink-500/50 text-pink-100 border border-pink-300/40'
                                  }`}
                                  title="Свободный диктант на слух: ребёнок пишет как слышит с разбором ошибок"
                                >
                                  📝 Своб. диктант
                                </button>
                              </>
                            );
                          })()}

                          {(
                            [
                              { id: 'speed_text', label: '⚡ Текст' },
                              { id: 'word_goal', label: '🎯 Марафон' },
                              { id: 'letter_sprint', label: '🔤 Буквы' },
                            ] as { id: CoopActiveMode; label: string }[]
                          ).map((m) => {
                            const isActive = (partner?.mode || activeMode) === m.id;
                            return (
                              <button
                                key={m.id}
                                type="button"
                                data-testid={`teacher-switch-mode-${m.id}`}
                                onClick={() => onSwitchStudentMode(m.id)}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                                  isActive
                                    ? 'bg-emerald-400 text-slate-950 font-black shadow-2xs'
                                    : 'bg-white/15 hover:bg-white/25 text-white'
                                }`}
                              >
                                {m.label}
                              </button>
                            );
                          })}

                          {/* Reading Mode 1: Words & Syllables */}
                          <button
                            type="button"
                            data-testid="teacher-switch-mode-reading-words"
                            onClick={() => onSwitchStudentMode('reading', 'words')}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                              partner?.mode === 'reading' &&
                              (partner?.readingSubMode === 'words' || !partner?.readingSubMode)
                                ? 'bg-teal-300 text-slate-950 font-black shadow-2xs ring-2 ring-white/50'
                                : 'bg-teal-500/30 hover:bg-teal-500/45 text-teal-100 border border-teal-300/40'
                            }`}
                            title="Переключить ученика и учителя в режим Чтение: Слова и слоги"
                          >
                            🗣️ Слова
                          </button>

                          {/* Reading Mode 2: Karaoke Reading */}
                          <button
                            type="button"
                            data-testid="teacher-switch-mode-reading-karaoke"
                            onClick={() => onSwitchStudentMode('reading', 'karaoke')}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                              partner?.mode === 'reading' && partner?.readingSubMode === 'karaoke'
                                ? 'bg-teal-300 text-slate-950 font-black shadow-2xs ring-2 ring-white/50'
                                : 'bg-teal-500/30 hover:bg-teal-500/45 text-teal-100 border border-teal-300/40'
                            }`}
                            title="Переключить ученика и учителя в режим Чтение: Караоке-истории и свой текст"
                          >
                            🎤 Караоке
                          </button>

                          <button
                            type="button"
                            data-testid="teacher-start-round-btn"
                            onClick={onStartStudentRound}
                            className="px-2.5 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-black transition flex items-center gap-1 cursor-pointer ml-auto"
                          >
                            <Play className="w-3 h-3 fill-current" />
                            <span>Старт раунда</span>
                          </button>
                        </div>
                      </div>

                      {/* Teacher Dictation Format & Speed Chunk Controls for Typing Modes (speed_text / word_goal / letter_sprint) */}
                      {(() => {
                        const effTypingMode = partner?.mode || activeMode;
                        const isTypingDictationTarget =
                          effTypingMode === 'speed_text' ||
                          effTypingMode === 'word_goal' ||
                          effTypingMode === 'letter_sprint';
                        if (!isTypingDictationTarget || !onSetTypingDictationFormat) return null;
                        return (
                          <div
                            data-testid="teacher-typing-dictation-controls"
                            className="pt-2 border-t border-white/10 flex flex-col gap-1.5"
                          >
                            <div className="text-[10px] font-bold uppercase text-sky-200">
                              🎧 Формат диктанта для выбранного режима:
                            </div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <button
                                type="button"
                                data-testid="teacher-typing-dictation-off"
                                onClick={() => onSetTypingDictationFormat('off')}
                                className={`px-2 py-1 rounded-lg text-[10px] font-bold transition cursor-pointer ${
                                  activeTypingDictationFormat === 'off'
                                    ? 'bg-emerald-400 text-slate-950 font-black shadow-2xs'
                                    : 'bg-white/15 hover:bg-white/25 text-white'
                                }`}
                              >
                                Обычный
                              </button>
                              <button
                                type="button"
                                data-testid="teacher-typing-dictation-guided"
                                onClick={() => onSetTypingDictationFormat('guided')}
                                className={`px-2 py-1 rounded-lg text-[10px] font-bold transition cursor-pointer ${
                                  activeTypingDictationFormat === 'guided'
                                    ? 'bg-sky-300 text-slate-950 font-black shadow-2xs ring-2 ring-white/50'
                                    : 'bg-sky-500/35 hover:bg-sky-500/50 text-sky-100 border border-sky-300/40'
                                }`}
                              >
                                🎧 Диктант
                              </button>
                              <button
                                type="button"
                                data-testid="teacher-typing-dictation-free"
                                onClick={() => onSetTypingDictationFormat('free')}
                                className={`px-2 py-1 rounded-lg text-[10px] font-bold transition cursor-pointer ${
                                  activeTypingDictationFormat === 'free'
                                    ? 'bg-pink-300 text-slate-950 font-black shadow-2xs ring-2 ring-white/50'
                                    : 'bg-pink-500/35 hover:bg-pink-500/50 text-pink-100 border border-pink-300/40'
                                }`}
                              >
                                📝 Своб. диктант
                              </button>

                              {effTypingMode === 'speed_text' &&
                                activeTypingDictationFormat !== 'off' &&
                                onSetSpeedChunkMode && (
                                  <div className="flex items-center gap-1 ml-1 pl-1.5 border-l border-white/20 flex-wrap">
                                    {SPEED_CHUNK_OPTIONS.map((opt) => (
                                      <button
                                        key={opt.id}
                                        type="button"
                                        data-testid={`teacher-speed-chunk-${opt.id}`}
                                        onClick={() => onSetSpeedChunkMode(opt.id)}
                                        className={`px-2 py-1 rounded-lg text-[10px] font-bold transition cursor-pointer ${
                                          activeSpeedChunkMode === opt.id
                                            ? 'bg-amber-300 text-slate-950 font-black shadow-2xs'
                                            : 'bg-white/10 hover:bg-white/25 text-white/90'
                                        }`}
                                      >
                                        {opt.label}
                                      </button>
                                    ))}
                                  </div>
                                )}
                            </div>
                          </div>
                        );
                      })()}

                      {/* Teacher Cat Growth Stage Picker for Student (any stage at any moment!) */}
                      {onSetStudentCatLevel && (
                        <div
                          data-testid="teacher-cat-stage-picker"
                          className="pt-2 border-t border-white/10"
                        >
                          <div className="text-[10px] font-bold uppercase text-amber-200 mb-1.5 flex items-center justify-between gap-2">
                            <span>🐾 Рост котика ученика (сложность слов):</span>
                            {studentCatDisplayLevel && (
                              <span className="text-[10px] font-black text-white/85 normal-case">
                                {STUDY_CAT_STAGES.find((s) => s.id === studentCatDisplayLevel)?.emoji}{' '}
                                {STUDY_CAT_STAGES.find((s) => s.id === studentCatDisplayLevel)?.shortLabel}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1 flex-wrap">
                            {STUDY_CAT_STAGES.map((stage) => {
                              const isSelected = studentCatDisplayLevel === stage.id;
                              return (
                                <button
                                  key={stage.id}
                                  type="button"
                                  data-testid={`teacher-cat-stage-${stage.id}`}
                                  onClick={(e) => {
                                    e.currentTarget.blur();
                                    onSetStudentCatLevel(stage.id);
                                  }}
                                  title={stage.fullLabel}
                                  className={`px-2 py-1 rounded-lg text-[10px] font-bold transition cursor-pointer flex items-center gap-1 ${
                                    isSelected
                                      ? 'bg-amber-300 text-slate-950 font-black shadow-2xs ring-2 ring-white/50'
                                      : 'bg-white/10 hover:bg-white/25 text-white/90'
                                  }`}
                                >
                                  <span>{stage.emoji}</span>
                                  <span>{stage.shortLabel}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Column 2: Check What Student Already Completed + Send Instant Notifications */}
                  <div className="bg-slate-950/35 border border-white/20 rounded-2xl p-3.5 flex flex-col justify-between gap-3">
                    {/* Inspection of student's completed work */}
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span className="text-xs font-black uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                          <Award className="w-4 h-4" />
                          2. Проверка: что ученик уже сделал
                        </span>
                        {partner?.xp !== undefined && (
                          <span className="text-[11px] font-bold bg-amber-400/20 text-amber-200 border border-amber-300/30 px-2 py-0.5 rounded-full">
                            Котик: {partner.xp} XP
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-3 gap-1.5 text-center mb-2">
                        <div className="bg-white/10 rounded-xl p-2">
                          <div className="text-[10px] text-white/70">Слов за урок</div>
                          <div className="text-sm font-mono font-black text-emerald-300">
                            {partner?.sessionWordsTotal ?? 0}
                          </div>
                        </div>
                        <div className="bg-white/10 rounded-xl p-2">
                          <div className="text-[10px] text-white/70">Слов сегодня</div>
                          <div className="text-sm font-mono font-black text-amber-300">
                            {partner?.dailyWordsTyped ?? partner?.sessionWordsTotal ?? 0}
                          </div>
                        </div>
                        <div className="bg-white/10 rounded-xl p-2">
                          <div className="text-[10px] text-white/70">Выучено букв</div>
                          <div className="text-sm font-mono font-black text-sky-300">
                            {partner?.learnedLettersCount ?? partner?.lettersMastered ?? 0} / 33
                          </div>
                        </div>
                      </div>

                      {/* Student Daily Reward Goal in "Награда" — Visible & Configurable by Teacher */}
                      <div className="bg-slate-900/75 border border-amber-300/35 rounded-xl p-2.5 mb-2 flex flex-col gap-2">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="text-[11px] font-black text-amber-300 flex items-center gap-1">
                            <Gift className="w-3.5 h-3.5" />
                            <span>Цель ученика в «Награде» на сегодня:</span>
                          </span>
                          <span
                            data-testid="teacher-student-reward-goal-progress"
                            className={`text-xs font-mono font-black px-2 py-0.5 rounded-lg border ${
                              isStudentGoalReached
                                ? 'bg-emerald-500/30 text-emerald-200 border-emerald-400/50'
                                : 'bg-amber-400/20 text-amber-200 border-amber-300/40'
                            }`}
                          >
                            {studentDailyWords} / {studentGoalWords} слов ({studentGoalPercent}%)
                          </span>
                        </div>

                        <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden border border-white/10">
                          <div
                            className={`h-full transition-all duration-300 rounded-full ${
                              isStudentGoalReached
                                ? 'bg-gradient-to-r from-emerald-400 to-teal-300'
                                : 'bg-gradient-to-r from-amber-400 to-orange-500'
                            }`}
                            style={{ width: `${studentGoalPercent}%` }}
                          />
                        </div>

                        <div className="flex items-center gap-1 flex-wrap">
                          <span className="text-[10px] font-bold text-slate-300 mr-0.5">
                            Выставить цель:
                          </span>
                          {REWARD_GOAL_PRESETS.map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              data-testid={`teacher-goal-preset-${preset}`}
                              onClick={() => handleApplyStudentGoal(preset)}
                              className={`px-2 py-0.5 rounded-lg text-[10px] font-black transition cursor-pointer ${
                                studentGoalWords === preset
                                  ? 'bg-amber-400 text-slate-950 shadow-2xs'
                                  : 'bg-white/10 hover:bg-white/20 text-white border border-white/15'
                              }`}
                            >
                              {preset}
                            </button>
                          ))}

                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              const num = Number(teacherGoalInput);
                              if (Number.isFinite(num) && num >= 10) {
                                handleApplyStudentGoal(num);
                              }
                            }}
                            className="flex items-center gap-1 ml-auto"
                          >
                            <input
                              type="number"
                              min={10}
                              max={2000}
                              value={teacherGoalInput}
                              onChange={(e) => setTeacherGoalInput(e.target.value)}
                              aria-label="Выставить свою цель слов ученику"
                              placeholder="Цифра..."
                              className="w-16 px-2 py-0.5 rounded-lg bg-white/95 text-slate-900 font-mono font-black text-[11px] text-center focus:outline-none"
                            />
                            <button
                              type="submit"
                              data-testid="teacher-set-goal-btn"
                              className="px-2 py-0.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-[10px] font-black transition cursor-pointer"
                            >
                              Задать
                            </button>
                          </form>
                        </div>

                        {goalSavedFeedback && (
                          <div className="text-[10px] font-bold text-emerald-300">
                            ✓ {goalSavedFeedback}
                          </div>
                        )}
                      </div>

                      {/* Learned letters & Recent completed words */}
                      <div className="bg-slate-900/60 border border-white/10 rounded-xl p-2.5 text-xs flex flex-col gap-1.5">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-slate-300 flex items-center gap-1">
                            <BookOpen className="w-3.5 h-3.5 text-amber-300" />
                            Изученные буквы:
                          </span>
                          <span className="font-mono font-bold text-amber-200 truncate max-w-[180px]">
                            {partner?.learnedLettersList || 'пока нет'}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-slate-300 flex items-center gap-1">
                            <Sparkles className="w-3.5 h-3.5 text-emerald-300" />
                            Квестов выполнено / Отдых:
                          </span>
                          <span className="font-mono font-bold text-emerald-200">
                            {partner?.completedQuestsCount ?? 0} кв. • +{formatClock(partner?.rewardSecondsTotal ?? 0)}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-300 pt-1 border-t border-white/10">
                          <span className="block text-[10px] uppercase text-slate-400 mb-1">
                            Последние напечатанные слова ученика:
                          </span>
                          {partner?.recentCompletedWords && partner.recentCompletedWords.length > 0 ? (
                            <div className="flex items-center gap-1 flex-wrap">
                              {partner.recentCompletedWords.slice(-8).map((w, i) => (
                                <span
                                  key={`${w}-${i}`}
                                  className="px-2 py-0.5 rounded-md bg-emerald-500/25 border border-emerald-400/40 text-emerald-100 font-mono font-bold text-[11px]"
                                >
                                  ✓ {w}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="text-slate-400 italic text-[11px]">
                              Здесь появятся слова по мере печати ребёнка
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Quick Teacher Notifications ("Давай быстрей!", etc.) */}
                    <div className="pt-2 border-t border-white/15">
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-[11px] font-black uppercase text-amber-300 flex items-center gap-1">
                          <Bell className="w-3.5 h-3.5" />
                          Уведомление на экран ребёнку:
                        </span>
                        <label className="flex items-center gap-1 text-[10px] font-bold text-emerald-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={speakNotifyAloud}
                            onChange={(e) => setSpeakNotifyAloud(e.target.checked)}
                            className="rounded accent-amber-400"
                          />
                          <span>Озвучить голосом</span>
                        </label>
                      </div>

                      <div className="flex items-center gap-1 flex-wrap mb-2">
                        {QUICK_TEACHER_NOTIFICATIONS.map((item) => (
                          <button
                            key={item.label}
                            type="button"
                            onClick={() => handleTriggerNotification(item.text, item.tone)}
                            className="px-2.5 py-1 rounded-lg bg-amber-400/20 hover:bg-amber-400 hover:text-slate-950 text-amber-100 border border-amber-300/40 text-[11px] font-bold transition cursor-pointer flex items-center gap-1"
                          >
                            <span>{item.emoji}</span>
                            <span>{item.label}</span>
                          </button>
                        ))}
                      </div>

                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (customNotifyText.trim()) {
                            handleTriggerNotification(customNotifyText, 'hurry');
                            setCustomNotifyText('');
                          }
                        }}
                        className="flex items-center gap-1.5"
                      >
                        <input
                          type="text"
                          value={customNotifyText}
                          onChange={(e) => setCustomNotifyText(e.target.value)}
                          placeholder="Своё уведомление (напр. Давай быстрей!)..."
                          className="flex-1 px-2.5 py-1.5 rounded-xl bg-white/95 text-slate-900 text-xs font-bold placeholder:text-slate-400 focus:outline-none"
                        />
                        <button
                          type="submit"
                          disabled={!customNotifyText.trim()}
                          className="px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-slate-950 font-black text-xs transition flex items-center gap-1 cursor-pointer"
                        >
                          <Zap className="w-3.5 h-3.5" />
                          <span>Послать</span>
                        </button>
                      </form>

                      {sentNoticeFeedback && (
                        <div className="mt-1 text-[11px] font-bold text-emerald-300">
                          ✓ {sentNoticeFeedback}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Column 3: Teacher-Student Live Chat so Child Reads & Replies */}
                  <div className="bg-slate-950/35 border border-white/20 rounded-2xl p-3.5 flex flex-col justify-between gap-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black uppercase tracking-wider text-sky-300 flex items-center gap-1.5">
                        <MessageCircle className="w-4 h-4" />
                        3. Переписка с ребёнком
                      </span>
                      <span className="text-[10px] text-slate-300">
                        Появляется прямо на экране у ученика
                      </span>
                    </div>

                    <div className="bg-slate-900/70 border border-white/10 rounded-xl p-2.5 h-40 overflow-y-auto flex flex-col gap-1.5">
                      {chatMessages.length === 0 ? (
                        <div className="text-xs text-slate-400 italic m-auto text-center">
                          Напиши сообщение ребёнку — оно сразу откроется у него на экране для чтения!
                        </div>
                      ) : (
                        chatMessages.map((msg) => {
                          const isMine = msg.senderId === selfId;
                          return (
                            <div
                              key={msg.id}
                              className={`flex items-start justify-between gap-2 px-2.5 py-1.5 rounded-xl text-xs ${
                                isMine
                                  ? 'bg-emerald-600/80 text-white self-end max-w-[90%]'
                                  : 'bg-white/15 text-amber-100 self-start max-w-[90%]'
                              }`}
                            >
                              <div className="break-words">
                                <b className="text-[10px] uppercase opacity-80 block">
                                  {isMine ? 'Учитель (Ты):' : `${msg.senderName}:`}
                                </b>
                                <span>{msg.text}</span>
                              </div>
                              <button
                                type="button"
                                onClick={() => speakRussianText(msg.text)}
                                className="p-1 rounded hover:bg-white/20 text-white/90 shrink-0 cursor-pointer"
                                title="Озвучить сообщение"
                              >
                                <Volume2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          );
                        })
                      )}
                      <div ref={chatEndRef} />
                    </div>

                    <form onSubmit={handleSendChatSubmit} className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={chatInput}
                        onChange={(e) => setChatInput(e.target.value)}
                        placeholder="Написать сообщение для чтения ребёнку..."
                        className="flex-1 px-3 py-1.5 rounded-xl bg-white/95 text-slate-900 text-xs font-bold placeholder:text-slate-400 focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={!chatInput.trim()}
                        className="px-3.5 py-1.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 disabled:opacity-40 text-slate-950 font-black text-xs transition flex items-center gap-1 cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Отправить</span>
                      </button>
                    </form>
                  </div>
                </div>
              )}

              {/* STUDENT CHAT DRAWER: Shows Teacher's messages right in front of the child in any mode */}
              {isStudent && (isStudentChatOpen || chatMessages.length > 0) && (
                <div className="bg-slate-950/40 border border-white/20 rounded-2xl p-3 flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black uppercase text-amber-300 flex items-center gap-1.5">
                      <MessageCircle className="w-4 h-4" />
                      Сообщения от учителя (прочитай и ответь):
                    </span>
                    {chatMessages.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          speakRussianText(chatMessages[chatMessages.length - 1].text)
                        }
                        className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>Озвучить последнее</span>
                      </button>
                    )}
                  </div>

                  <div className="max-h-32 overflow-y-auto flex flex-col gap-1.5 bg-slate-900/60 rounded-xl p-2.5">
                    {chatMessages.length === 0 ? (
                      <div className="text-xs text-slate-300 italic">
                        Здесь появятся сообщения от учителя. Ты также можешь написать учителю!
                      </div>
                    ) : (
                      chatMessages.slice(-6).map((msg) => {
                        const isMine = msg.senderId === selfId;
                        return (
                          <div
                            key={msg.id}
                            className={`flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl text-xs sm:text-sm font-bold ${
                              isMine
                                ? 'bg-indigo-600/80 text-white self-end'
                                : 'bg-amber-400 text-slate-950 self-start shadow'
                            }`}
                          >
                            <span>
                              <b>{isMine ? 'Ты: ' : `👩‍🏫 ${msg.senderName}: `}</b>
                              {msg.text}
                            </span>
                            <button
                              type="button"
                              onClick={() => speakRussianText(msg.text)}
                              className="p-1 rounded hover:bg-black/10 shrink-0 cursor-pointer"
                              title="Озвучить сообщение"
                            >
                              <Volume2 className="w-4 h-4" />
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>

                  <form onSubmit={handleSendChatSubmit} className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      placeholder="Написать ответ учителю..."
                      className="flex-1 px-3 py-1.5 rounded-xl bg-white/95 text-slate-900 text-xs font-bold placeholder:text-slate-400 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={!chatInput.trim()}
                      className="px-3.5 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-slate-950 font-black text-xs transition flex items-center gap-1 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Ответить</span>
                    </button>
                  </form>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </>
  );
};
