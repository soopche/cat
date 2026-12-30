import React from 'react';
import {
  Trophy,
  HelpCircle,
  Volume2,
  VolumeX,
  LogOut,
  Sparkles,
  Zap,
  Target,
  Cat,
  Flame,
  CheckCircle2,
  BookmarkCheck,
  MessageCircle,
  Shirt,
  Users,
  GraduationCap,
  BookOpen,
  Mic,
  ChevronLeft,
  X,
} from 'lucide-react';
import { AppMode, CatLevel } from '../types';
import { getCatXpProgressInfo } from '../data/quests';
import { User } from 'firebase/auth';

export interface AppSidebarProps {
  isCollapsed: boolean;
  isMobileDrawerOpen: boolean;
  onToggleCollapse: () => void;
  onCloseMobileDrawer: () => void;
  currentMode: AppMode;
  activeReadingSubMode: 'words' | 'karaoke';
  onSelectMode: (mode: AppMode, readingSubMode?: 'words' | 'karaoke') => void;
  user: User | null;
  onLogin: () => void;
  onLogout: () => void;
  xp: number;
  level: CatLevel;
  displayLevel: CatLevel;
  onOpenGrowthWardrobe: () => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onOpenLeaderboard: () => void;
  onOpenQuests: () => void;
  unclaimedQuestsCount: number;
  onOpenHelp: () => void;
  streakDays: number;
  isCoopOpen?: boolean;
  coopRoomCode?: string | null;
  coopPlayersCount?: number;
  onToggleCoop?: () => void;
  showGlobalChatTab?: boolean;
  hasGlobalChatBadge?: boolean;
  isStudyOpen?: boolean;
  studyRoomCode?: string | null;
  studyRole?: 'player' | 'teacher' | 'student';
  onToggleStudy?: () => void;
}

function getNextLevelXp(lvl: CatLevel): number {
  switch (lvl) {
    case 'baby':
      return 300;
    case 'kitten':
      return 800;
    case 'teen':
      return 1800;
    case 'adult':
      return 3500;
    case 'grown':
      return 7000;
    case 'smart':
      return 14000;
    case 'master':
      return 30000;
    case 'cosmic':
      return 30000;
  }
}

function getStageMeta(lvl: CatLevel) {
  switch (lvl) {
    case 'baby':
      return {
        title: 'МАЛЫШ',
        subTitle: '1 месяц',
        emoji: '🍼',
        gradient: 'from-amber-400 to-orange-400',
      };
    case 'kitten':
      return {
        title: 'КОТЁНОК',
        subTitle: '3 месяца',
        emoji: '🐱',
        gradient: 'from-orange-400 to-amber-500',
      };
    case 'teen':
      return {
        title: 'ПОДРОСТОК',
        subTitle: '7 месяцев',
        emoji: '🛹',
        gradient: 'from-sky-400 to-blue-500',
      };
    case 'adult':
      return {
        title: 'ПУТЕШЕСТВЕННИК',
        subTitle: '1 год',
        emoji: '🧭',
        gradient: 'from-cyan-400 to-teal-500',
      };
    case 'grown':
      return {
        title: 'ВЗРОСЛЫЙ КОТ',
        subTitle: '2 года',
        emoji: '🦁',
        gradient: 'from-emerald-500 to-teal-600',
      };
    case 'smart':
      return {
        title: 'УЧЁНЫЙ',
        subTitle: '3.5 года',
        emoji: '🎓',
        gradient: 'from-purple-500 to-indigo-600',
      };
    case 'master':
      return {
        title: 'МАГИСТР',
        subTitle: '5+ лет',
        emoji: '👑',
        gradient: 'from-amber-400 to-rose-500',
      };
    case 'cosmic':
      return {
        title: 'ИМПЕРАТОР',
        subTitle: 'Космический',
        emoji: '🌌',
        gradient: 'from-indigo-600 via-purple-600 to-amber-400',
      };
  }
}

export const AppSidebar: React.FC<AppSidebarProps> = ({
  isCollapsed,
  isMobileDrawerOpen,
  onToggleCollapse,
  onCloseMobileDrawer,
  currentMode,
  activeReadingSubMode,
  onSelectMode,
  user,
  onLogin,
  onLogout,
  xp,
  level,
  displayLevel,
  onOpenGrowthWardrobe,
  soundEnabled,
  onToggleSound,
  onOpenLeaderboard,
  onOpenQuests,
  unclaimedQuestsCount,
  onOpenHelp,
  streakDays,
  isCoopOpen = false,
  coopRoomCode = null,
  coopPlayersCount = 1,
  onToggleCoop,
  showGlobalChatTab = false,
  hasGlobalChatBadge = false,
  isStudyOpen = false,
  studyRoomCode = null,
  studyRole = 'player',
  onToggleStudy,
}) => {
  const stageMeta = getStageMeta(displayLevel);
  const nextThreshold = getNextLevelXp(level);
  const xpInfo = getCatXpProgressInfo(xp);

  const isStudyActive = Boolean(
    studyRoomCode && (studyRole === 'teacher' || studyRole === 'student')
  );
  const isCoopActive = Boolean(coopRoomCode && studyRole === 'player');

  const handleNavAction = (fn: () => void) => {
    fn();
    onCloseMobileDrawer();
  };

  return (
    <>
      {/* Mobile Backdrop */}
      {isMobileDrawerOpen && (
        <div
          data-testid="sidebar-mobile-backdrop"
          onClick={onCloseMobileDrawer}
          className="fixed inset-0 bg-slate-900/45 backdrop-blur-xs z-40 lg:hidden animate-fade-in"
        />
      )}

      {/* Sidebar Container */}
      <aside
        data-testid="app-sidebar"
        className={`fixed lg:sticky top-0 left-0 z-40 h-screen lg:h-[calc(100vh-1rem)] lg:top-2 w-[248px] shrink-0 bg-white/95 backdrop-blur-md border-r lg:border border-slate-200/90 lg:rounded-2xl shadow-lg lg:shadow-xs flex flex-col justify-between p-3 transition-transform duration-200 ease-out ${
          isMobileDrawerOpen ? 'translate-x-0' : '-translate-x-full'
        } ${isCollapsed ? 'lg:hidden' : 'lg:translate-x-0 lg:flex'}`}
      >
        {/* Top Row: Brand Title + Collapse / Close Button */}
        <div className="flex flex-col gap-3 overflow-y-auto pr-0.5">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <span className="w-8 h-8 rounded-xl bg-gradient-to-tr from-amber-400 to-orange-500 text-white flex items-center justify-center text-lg shadow-2xs select-none">
                🐾
              </span>
              <span className="font-black text-sm sm:text-base text-slate-800 tracking-tight">
                Тайпинг-Котик
              </span>
            </div>

            {/* Desktop Collapse Button */}
            <button
              type="button"
              data-testid="sidebar-collapse-btn"
              onClick={onToggleCollapse}
              className="hidden lg:inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-slate-900 text-[11px] font-bold transition cursor-pointer"
              title="Свернуть боковое меню"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Свернуть</span>
            </button>

            {/* Mobile Drawer Close Button */}
            <button
              type="button"
              data-testid="sidebar-mobile-close-btn"
              onClick={onCloseMobileDrawer}
              className="lg:hidden inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-rose-100 text-slate-700 hover:text-rose-800 text-xs font-bold transition cursor-pointer"
              title="Закрыть меню"
            >
              <X className="w-4 h-4" />
              <span>Закрыть</span>
            </button>
          </div>

          {/* SECTION 1: 🐱 Питомец */}
          <div className="flex flex-col gap-1">
            <div className="px-2 text-[10px] font-black uppercase tracking-wider text-slate-400">
              🐱 Питомец
            </div>

            <button
              type="button"
              onClick={() => handleNavAction(() => onSelectMode('classic_pet'))}
              className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                currentMode === 'classic_pet'
                  ? 'bg-orange-50 text-orange-800 border border-orange-200 shadow-2xs font-black'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Cat className="w-4 h-4 text-orange-500 shrink-0" />
              <span>Питомец-Котик</span>
            </button>
          </div>

          {/* SECTION 2: ⌨️ Печать */}
          <div className="flex flex-col gap-1 pt-1 border-t border-slate-100">
            <div className="px-2 text-[10px] font-black uppercase tracking-wider text-slate-400">
              ⌨️ Печать
            </div>

            <button
              type="button"
              onClick={() => handleNavAction(() => onSelectMode('speed_text'))}
              className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                currentMode === 'speed_text'
                  ? 'bg-blue-50 text-blue-800 border border-blue-200 shadow-2xs font-black'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Zap className="w-4 h-4 text-blue-500 shrink-0" />
              <span>Скорость текста</span>
            </button>

            <button
              type="button"
              onClick={() => handleNavAction(() => onSelectMode('word_goal'))}
              className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                currentMode === 'word_goal'
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 shadow-2xs font-black'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Target className="w-4 h-4 text-emerald-500 shrink-0" />
              <span>Марафон слов</span>
            </button>

            <button
              type="button"
              onClick={() => handleNavAction(() => onSelectMode('letter_sprint'))}
              className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                currentMode === 'letter_sprint'
                  ? 'bg-purple-50 text-purple-800 border border-purple-200 shadow-2xs font-black'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <BookmarkCheck className="w-4 h-4 text-purple-500 shrink-0" />
              <span>Буквенный спринт</span>
            </button>
          </div>

          {/* SECTION 3: 📖 Чтение */}
          <div className="flex flex-col gap-1 pt-1 border-t border-slate-100">
            <div className="px-2 text-[10px] font-black uppercase tracking-wider text-slate-400">
              📖 Чтение
            </div>

            <button
              type="button"
              data-testid="reading-mode-tab"
              onClick={() => handleNavAction(() => onSelectMode('reading', 'words'))}
              className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                currentMode === 'reading' && activeReadingSubMode === 'words'
                  ? 'bg-teal-50 text-teal-900 border border-teal-300 shadow-2xs font-black'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <BookOpen className="w-4 h-4 text-teal-600 shrink-0" />
              <span>Слова и слоги</span>
            </button>

            <button
              type="button"
              data-testid="sidebar-reading-karaoke-btn"
              onClick={() => handleNavAction(() => onSelectMode('reading', 'karaoke'))}
              className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                currentMode === 'reading' && activeReadingSubMode === 'karaoke'
                  ? 'bg-teal-50 text-teal-900 border border-teal-300 shadow-2xs font-black'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Mic className="w-4 h-4 text-teal-600 shrink-0" />
              <span>Караоке-чтение</span>
            </button>
          </div>

          {/* SECTION 4: 👥 Вместе */}
          <div className="flex flex-col gap-1 pt-1 border-t border-slate-100">
            <div className="px-2 text-[10px] font-black uppercase tracking-wider text-slate-400">
              👥 Вместе
            </div>

            {onToggleCoop && (
              <button
                type="button"
                data-testid="open-coop-btn"
                onClick={() => handleNavAction(onToggleCoop)}
                className={`w-full flex items-center justify-between gap-1.5 px-2.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                  isCoopActive
                    ? 'bg-indigo-600 text-white shadow-2xs font-black'
                    : isCoopOpen
                    ? 'bg-indigo-50 text-indigo-800 border border-indigo-200 font-black'
                    : 'text-slate-700 hover:bg-indigo-50 hover:text-indigo-800'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Users
                    className={`w-4 h-4 shrink-0 ${
                      isCoopActive ? 'text-amber-300' : 'text-indigo-600'
                    }`}
                  />
                  <span>Кооператив</span>
                </span>
                {isCoopActive && (
                  <span className="px-1.5 py-0.5 rounded-md bg-white/20 text-white font-mono text-[10px] font-black">
                    {coopRoomCode} • {coopPlayersCount}
                  </span>
                )}
              </button>
            )}

            {onToggleStudy && (
              <button
                type="button"
                data-testid="study-mode-button"
                onClick={() => handleNavAction(onToggleStudy)}
                className={`w-full flex items-center justify-between gap-1.5 px-2.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                  isStudyActive
                    ? 'bg-emerald-600 text-white shadow-2xs font-black'
                    : isStudyOpen
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 font-black'
                    : 'text-slate-700 hover:bg-emerald-50 hover:text-emerald-800'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <GraduationCap
                    className={`w-4 h-4 shrink-0 ${
                      isStudyActive ? 'text-amber-300' : 'text-emerald-600'
                    }`}
                  />
                  <span>Учёба</span>
                </span>
                {isStudyActive && (
                  <span className="px-1.5 py-0.5 rounded-md bg-white/20 text-white font-mono text-[10px] font-black">
                    {studyRoomCode} • {studyRole === 'teacher' ? 'Учит.' : 'Учен.'}
                  </span>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => handleNavAction(() => onSelectMode('cat_chat'))}
              className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                currentMode === 'cat_chat'
                  ? 'bg-pink-50 text-pink-800 border border-pink-200 shadow-2xs font-black'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <MessageCircle className="w-4 h-4 text-pink-500 shrink-0" />
              <span>{coopRoomCode ? 'Диалог с другом' : 'Диалог с котиком'}</span>
            </button>

            {showGlobalChatTab && (
              <button
                type="button"
                data-testid="global-chat-mode-tab"
                onClick={() => handleNavAction(() => onSelectMode('global_chat'))}
                className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer relative ${
                  currentMode === 'global_chat'
                    ? 'bg-indigo-50 text-indigo-800 border border-indigo-200 shadow-2xs font-black'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Users className="w-4 h-4 text-indigo-500 shrink-0" />
                  <span>Общий чат</span>
                </span>
                {hasGlobalChatBadge && (
                  <span
                    data-testid="global-chat-green-badge"
                    className="flex h-2.5 w-2.5"
                  >
                    <span className="animate-ping absolute inline-flex h-2.5 w-2.5 rounded-full bg-emerald-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
                  </span>
                )}
              </button>
            )}
          </div>

          {/* Records below Together section */}
          <div className="flex flex-col gap-1 pt-1 border-t border-slate-100">
            <button
              type="button"
              data-testid="sidebar-leaderboard-btn"
              onClick={() => handleNavAction(onOpenLeaderboard)}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-bold text-slate-700 hover:bg-indigo-50 hover:text-indigo-800 transition cursor-pointer"
            >
              <Trophy className="w-4 h-4 text-indigo-600 shrink-0" />
              <span>Рекорды</span>
            </button>
          </div>
        </div>

        {/* Bottom Compact Cat Profile, Appearance Switcher, Quests & Account Card */}
        <div className="pt-2.5 mt-2 border-t border-slate-200/80 flex flex-col gap-2">
          {/* Unified Cat Stage, XP, Appearance Hint & Quests Panel */}
          <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-2 flex flex-col gap-1.5">
            <button
              type="button"
              data-testid="sidebar-xp-wardrobe-btn"
              onClick={() => handleNavAction(onOpenGrowthWardrobe)}
              title="Нажми, чтобы сменить внешний вид и рост котика"
              className="group w-full flex items-center gap-2.5 text-left rounded-lg p-1 -m-1 hover:bg-purple-50/80 transition cursor-pointer"
            >
              <div
                className={`w-10 h-10 rounded-xl bg-gradient-to-tr ${stageMeta.gradient} flex items-center justify-center text-xl text-white shadow-2xs shrink-0 select-none group-hover:scale-105 transition-transform`}
              >
                {stageMeta.emoji}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-1">
                  <span className="font-black text-xs text-slate-800 truncate">
                    {stageMeta.title}
                  </span>
                  {streakDays > 0 && (
                    <span className="inline-flex items-center gap-0.5 text-[10px] font-black text-orange-600 bg-orange-50 px-1.5 py-0.5 rounded-md shrink-0">
                      <Flame className="w-3 h-3 text-orange-500" />
                      {streakDays}д
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between text-[10px] font-extrabold text-purple-700 mt-0.5">
                  <span className="flex items-center gap-0.5">
                    <Sparkles className="w-3 h-3 text-amber-500" />
                    {xp} / {level === 'cosmic' ? 'МАКС' : `${nextThreshold} XP`}
                  </span>
                </div>
                <div className="w-full h-1.5 bg-purple-200/70 rounded-full overflow-hidden mt-1">
                  <div
                    className="h-full bg-gradient-to-r from-amber-400 via-orange-500 to-purple-600 rounded-full transition-all duration-500"
                    style={{ width: `${xpInfo.progressPercent}%` }}
                  />
                </div>
                <div className="mt-1 flex items-center gap-1 text-[10px] font-bold text-purple-600 group-hover:text-purple-800">
                  <Shirt className="w-3 h-3 shrink-0" />
                  <span className="truncate">Сменить облик</span>
                </div>
              </div>
            </button>

            <div className="pt-1.5 border-t border-slate-200/80">
              <button
                type="button"
                data-testid="sidebar-xp-quests-btn"
                onClick={() => handleNavAction(onOpenQuests)}
                className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg bg-white hover:bg-purple-50 text-xs font-bold text-slate-700 hover:text-purple-800 border border-slate-200/80 hover:border-purple-200 transition cursor-pointer"
                title="Открыть ежедневные квесты и награды за опыт"
              >
                <span className="flex items-center gap-2">
                  <Target className="w-3.5 h-3.5 text-purple-600 shrink-0" />
                  <span>Квесты</span>
                </span>
                {unclaimedQuestsCount > 0 && (
                  <span className="flex items-center gap-1 bg-emerald-100 text-emerald-800 border border-emerald-300 px-1.5 py-0.5 rounded-full text-[10px] font-black">
                    <span className="relative flex h-2 w-2">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                    </span>
                    <span>+{unclaimedQuestsCount}</span>
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* Account & Utility Row (Google Sign-In + Sound + Help) */}
          <div className="flex items-center justify-between gap-1.5">
            {user ? (
              <div className="flex-1 min-w-0 flex items-center justify-between gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2 py-1">
                <div className="flex items-center gap-1.5 min-w-0">
                  {user.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt={user.displayName || 'Игрок'}
                      className="w-6 h-6 rounded-full border border-purple-300 shrink-0"
                    />
                  ) : (
                    <div className="w-6 h-6 rounded-full bg-purple-500 text-white font-bold flex items-center justify-center text-[10px] shrink-0">
                      {user.displayName ? user.displayName[0] : 'U'}
                    </div>
                  )}
                  <div className="truncate">
                    <div className="text-[11px] font-bold text-slate-700 truncate">
                      {user.displayName?.split(' ')[0] || 'Игрок'}
                    </div>
                    <div className="text-[9px] text-emerald-600 flex items-center gap-0.5">
                      <CheckCircle2 className="w-2.5 h-2.5" /> В облаке
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onLogout}
                  className="p-1 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition cursor-pointer shrink-0"
                  title="Выйти из аккаунта"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onLogin}
                className="flex-1 flex items-center justify-center gap-1.5 bg-white border border-slate-300 hover:border-blue-400 hover:bg-blue-50/50 text-slate-700 font-bold px-2.5 py-1.5 rounded-xl text-[11px] shadow-2xs transition active:scale-95 cursor-pointer truncate"
                title="Войти через Google для синхронизации рекордов"
              >
                <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                  />
                </svg>
                <span className="truncate">Войти через Google</span>
              </button>
            )}

            <button
              type="button"
              onClick={onToggleSound}
              className={`p-1.5 rounded-xl border transition cursor-pointer shrink-0 ${
                soundEnabled
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                  : 'bg-rose-50 text-rose-600 border-rose-200 hover:bg-rose-100'
              }`}
              title={soundEnabled ? 'Звук включен' : 'Звук выключен'}
            >
              {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => handleNavAction(onOpenHelp)}
              className="p-1.5 rounded-xl bg-slate-100 text-slate-600 border border-slate-200 hover:bg-slate-200 transition cursor-pointer shrink-0"
              title="Справка и подсказки"
            >
              <HelpCircle className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
};
