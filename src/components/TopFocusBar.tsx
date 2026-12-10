import React from 'react';
import {
  Menu,
  Target,
  Gift,
  Volume2,
  VolumeX,
  Mic,
  MicOff,
  GraduationCap,
  Users,
  ChevronDown,
  ChevronUp,
  Minimize2,
  Maximize2,
} from 'lucide-react';
import { AppMode } from '../types';

export interface TopFocusBarProps {
  currentMode: AppMode;
  activeReadingSubMode?: 'words' | 'karaoke';
  isSidebarCollapsed: boolean;
  onOpenSidebar: () => void;
  isFocusMode: boolean;
  onToggleFocusMode: () => void;
  // Study room quick controls (critical for mobile Student microphone!)
  isStudyRoomActive: boolean;
  studyRoomCode: string | null;
  studyRole: 'player' | 'teacher' | 'student';
  isStudyPanelExpanded: boolean;
  onToggleStudyPanel: () => void;
  isMicTalking: boolean;
  micVolumePercent?: number;
  isReceivingPartnerAudio?: boolean;
  onToggleStudyMic: () => void;
  // Co-op room quick controls
  isCoopRoomActive: boolean;
  coopRoomCode: string | null;
  coopPlayersCount: number;
  isCoopPanelExpanded: boolean;
  onToggleCoopPanel: () => void;
  // Reward, Quests & Sound
  onToggleReward: () => void;
  isRewardMode: boolean;
  rewardSeconds: number;
  sessionWordCount: number;
  rewardGoalWords: number;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onOpenQuests: () => void;
  unclaimedQuestsCount: number;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
}

function getActiveModeShortTitle(
  mode: AppMode,
  readingSubMode?: 'words' | 'karaoke'
): string {
  switch (mode) {
    case 'classic_pet':
      return '🐱 Питомец-Котик';
    case 'speed_text':
      return '⚡ Скорость текста';
    case 'word_goal':
      return '🎯 Марафон слов';
    case 'letter_sprint':
      return '🔤 Буквенный спринт';
    case 'cat_chat':
      return '💬 Диалог';
    case 'global_chat':
      return '🌍 Общий чат';
    case 'reading':
      return readingSubMode === 'karaoke' ? '🎤 Караоке-чтение' : '📖 Чтение: Слова и слоги';
    default:
      return '🐱 Тайпинг-Котик';
  }
}

export const TopFocusBar: React.FC<TopFocusBarProps> = ({
  currentMode,
  activeReadingSubMode = 'words',
  isSidebarCollapsed,
  onOpenSidebar,
  isFocusMode,
  onToggleFocusMode,
  isStudyRoomActive,
  studyRoomCode,
  studyRole,
  isStudyPanelExpanded,
  onToggleStudyPanel,
  isMicTalking,
  micVolumePercent = 0,
  isReceivingPartnerAudio = false,
  onToggleStudyMic,
  isCoopRoomActive,
  coopRoomCode,
  coopPlayersCount,
  isCoopPanelExpanded,
  onToggleCoopPanel,
  onToggleReward,
  isRewardMode,
  rewardSeconds,
  sessionWordCount,
  rewardGoalWords,
  soundEnabled,
  onToggleSound,
  onOpenQuests,
  unclaimedQuestsCount,
  isFullscreen = false,
  onToggleFullscreen,
}) => {
  const formatTimerClock = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const showCoopPill = isCoopRoomActive && studyRole === 'player' && Boolean(coopRoomCode);
  const showStudyControls =
    isStudyRoomActive && (studyRole === 'teacher' || studyRole === 'student');

  const rewardButtonElement = (
    <button
      type="button"
      data-testid="header-reward-btn"
      onClick={onToggleReward}
      className={`relative flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-black transition shadow-2xs border active:scale-95 cursor-pointer ${
        isRewardMode
          ? 'bg-amber-500 text-white border-amber-600 ring-2 ring-amber-300'
          : sessionWordCount >= rewardGoalWords
          ? 'bg-emerald-100 text-emerald-900 border-emerald-400 hover:bg-emerald-200'
          : rewardSeconds > 0 || sessionWordCount > 0
          ? 'bg-amber-100 text-amber-900 border-amber-300 hover:bg-amber-200'
          : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
      }`}
      title={`Награда и цель на сегодня: ${sessionWordCount} из ${rewardGoalWords} слов (отдых: ${formatTimerClock(rewardSeconds)})`}
    >
      <Gift
        className={`w-3.5 h-3.5 shrink-0 ${
          isRewardMode
            ? 'text-white'
            : sessionWordCount >= rewardGoalWords
            ? 'text-emerald-600'
            : 'text-amber-600'
        }`}
      />
      <span className="tabular-nums">
        Награда ({sessionWordCount}/{rewardGoalWords})
        {rewardSeconds > 0 ? ` • ${formatTimerClock(rewardSeconds)}` : ''}
      </span>
      {sessionWordCount >= rewardGoalWords && (
        <span
          data-testid="reward-goal-reached-badge"
          className="absolute -top-1 -right-1 flex h-2.5 w-2.5"
        >
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
          <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500 border border-white"></span>
        </span>
      )}
    </button>
  );

  const fullscreenButtonElement = onToggleFullscreen ? (
    <button
      type="button"
      data-testid="top-fullscreen-btn"
      onClick={onToggleFullscreen}
      className={`p-1.5 rounded-xl border transition active:scale-95 cursor-pointer ${
        isFullscreen
          ? 'bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100'
          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
      }`}
      title={isFullscreen ? 'Выйти из полноэкранного режима' : 'На весь экран'}
      aria-label={isFullscreen ? 'Выйти из полноэкранного режима' : 'На весь экран'}
    >
      {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
    </button>
  ) : null;

  if (isFocusMode) {
    return (
      <div
        data-testid="focus-mode-floating-bar"
        className="w-full flex items-center justify-end gap-2 mb-1 px-1 flex-wrap"
      >
        {showStudyControls && (
          <button
            type="button"
            data-testid="top-study-mic-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleStudyMic();
            }}
            className={`min-h-[34px] px-2.5 py-1 rounded-xl font-black text-xs transition flex items-center gap-1.5 shadow-xs active:scale-95 touch-manipulation cursor-pointer ${
              isMicTalking
                ? 'bg-rose-600 hover:bg-rose-700 text-white ring-2 ring-rose-300 animate-pulse'
                : 'bg-amber-400 hover:bg-amber-300 text-slate-950 border border-amber-500/40'
            }`}
            title="Включить или выключить микрофон связи с учителем/учеником (Alt + 3)"
          >
            {isMicTalking ? (
              <>
                <Mic className="w-3.5 h-3.5 animate-bounce shrink-0" />
                <span>🔴 В эфире</span>
              </>
            ) : (
              <>
                <MicOff className="w-3.5 h-3.5 shrink-0" />
                <span>🎤 Говорить</span>
              </>
            )}
          </button>
        )}

        {/* Reward word progress stays visible in Focus Mode across all modes */}
        {rewardButtonElement}

        <button
          type="button"
          data-testid="top-focus-mode-btn"
          onClick={onToggleFocusMode}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[11px] font-black bg-teal-600/90 hover:bg-teal-700 text-white border border-teal-700 shadow-xs transition active:scale-95 cursor-pointer"
          title="Выйти из режима фокуса и вернуть верхнюю шапку (Escape)"
        >
          <Maximize2 className="w-3 h-3" />
          <span>🎯 Фокус: ВКЛ (выйти)</span>
        </button>

        {fullscreenButtonElement}
      </div>
    );
  }

  return (
    <header
      data-testid="top-focus-bar"
      className="w-full bg-white/95 backdrop-blur-md rounded-2xl shadow-2xs border border-slate-200/80 px-2.5 sm:px-3.5 py-1.5 mb-2 flex items-center justify-between gap-2 flex-wrap min-h-[48px]"
    >
      {/* Left: Menu Trigger + Active Mode Title + Focus Mode Toggle */}
      <div className="flex items-center gap-2 flex-wrap">
        <button
          type="button"
          data-testid="top-open-menu-btn"
          onClick={onOpenSidebar}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-black transition active:scale-95 cursor-pointer ${
            isSidebarCollapsed ? '' : 'lg:hidden'
          }`}
          title="Открыть меню разделов"
        >
          <Menu className="w-4 h-4 text-slate-700" />
          <span>Меню</span>
        </button>

        <span
          data-testid="top-active-mode-title"
          className="text-xs sm:text-sm font-black text-slate-800 px-2 py-1 rounded-xl bg-slate-50 border border-slate-200/80 whitespace-nowrap"
        >
          {getActiveModeShortTitle(currentMode, activeReadingSubMode)}
        </span>

        <button
          type="button"
          data-testid="top-focus-mode-btn"
          onClick={onToggleFocusMode}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-black border transition active:scale-95 cursor-pointer ${
            isFocusMode
              ? 'bg-teal-600 text-white border-teal-700 shadow-2xs ring-2 ring-teal-300'
              : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
          }`}
          title="Режим фокуса: скрыть лишние панели и оставить только игру (повторный клик или Escape — вернуть)"
        >
          {isFocusMode ? (
            <>
              <Maximize2 className="w-3.5 h-3.5" />
              <span>🎯 Фокус: ВКЛ</span>
            </>
          ) : (
            <>
              <Minimize2 className="w-3.5 h-3.5 text-teal-600" />
              <span>🎯 Фокус</span>
            </>
          )}
        </button>
      </div>

      {/* Right: Study Mic + Study/Coop Pills + Reward + Quests + Sound */}
      <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
        {/* Study Mode Controls: ALWAYS VISIBLE ON MOBILE & DESKTOP for both Student & Teacher */}
        {showStudyControls && (
          <div className="flex items-center gap-1.5 flex-wrap">
            {/* Prominent 1-Tap Microphone Button for Phone & Desktop */}
            <button
              type="button"
              data-testid="top-study-mic-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleStudyMic();
              }}
              className={`min-h-[38px] px-3 py-1.5 rounded-xl font-black text-xs transition flex items-center gap-1.5 shadow-xs active:scale-95 touch-manipulation cursor-pointer ${
                isMicTalking
                  ? 'bg-rose-600 hover:bg-rose-700 text-white ring-2 ring-rose-300 animate-pulse'
                  : 'bg-amber-400 hover:bg-amber-300 text-slate-950 border border-amber-500/40'
              }`}
              title="Включить или выключить микрофон связи с учителем/учеником (Alt + 3)"
            >
              {isMicTalking ? (
                <>
                  <Mic className="w-4 h-4 animate-bounce shrink-0" />
                  <span>🔴 В эфире</span>
                  <span className="w-7 h-2 bg-rose-950/60 rounded-full overflow-hidden border border-white/30 inline-flex items-center">
                    <span
                      className="h-full bg-emerald-300 rounded-full transition-all duration-75"
                      style={{ width: `${Math.max(15, micVolumePercent)}%` }}
                    />
                  </span>
                </>
              ) : (
                <>
                  <MicOff className="w-4 h-4 shrink-0" />
                  <span>🎤 Говорить</span>
                  <span className="hidden md:inline text-[10px] opacity-75">(Alt+3)</span>
                </>
              )}
            </button>

            {isReceivingPartnerAudio && (
              <span
                data-testid="top-study-partner-talking"
                className="px-2 py-1 rounded-xl bg-rose-500 text-white font-black text-[11px] flex items-center gap-1 animate-pulse"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>{studyRole === 'teacher' ? 'Ученик говорит' : 'Учитель говорит'}</span>
              </span>
            )}

            {/* Emerald Pill: Study Code + Expand/Collapse Panel */}
            <button
              type="button"
              data-testid="top-study-panel-toggle"
              onClick={onToggleStudyPanel}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow-2xs transition active:scale-95 cursor-pointer"
              title="Развернуть или свернуть панель Учёбы"
            >
              <GraduationCap className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span className="font-mono">Код {studyRoomCode}</span>
              <span className="inline-flex items-center gap-0.5 bg-white/20 px-1.5 py-0.5 rounded-md text-[11px]">
                <span>{isStudyPanelExpanded ? 'Скрыть' : studyRole === 'teacher' ? 'Пульт' : 'Связь'}</span>
                {isStudyPanelExpanded ? (
                  <ChevronUp className="w-3 h-3" />
                ) : (
                  <ChevronDown className="w-3 h-3" />
                )}
              </span>
            </button>
          </div>
        )}

        {/* Active Co-op Room Pill + Collapse/Expand Toggle */}
        {showCoopPill && (
          <button
            type="button"
            data-testid="top-coop-panel-toggle"
            onClick={onToggleCoopPanel}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black shadow-2xs transition active:scale-95 cursor-pointer"
            title="Развернуть или свернуть панель Кооператива"
          >
            <Users className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            <span className="font-mono">
              Кооп {coopRoomCode} ({coopPlayersCount})
            </span>
            <span className="inline-flex items-center gap-0.5 bg-white/20 px-1.5 py-0.5 rounded-md text-[11px]">
              <span>{isCoopPanelExpanded ? 'Скрыть' : 'Панель'}</span>
              {isCoopPanelExpanded ? (
                <ChevronUp className="w-3 h-3" />
              ) : (
                <ChevronDown className="w-3 h-3" />
              )}
            </span>
          </button>
        )}

        {/* Compact Reward Button */}
        <button
          type="button"
          data-testid="header-reward-btn"
          onClick={onToggleReward}
          className={`relative flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-black transition shadow-2xs border active:scale-95 cursor-pointer ${
            isRewardMode
              ? 'bg-amber-500 text-white border-amber-600 ring-2 ring-amber-300'
              : sessionWordCount >= rewardGoalWords
              ? 'bg-emerald-100 text-emerald-900 border-emerald-400 hover:bg-emerald-200'
              : rewardSeconds > 0 || sessionWordCount > 0
              ? 'bg-amber-100 text-amber-900 border-amber-300 hover:bg-amber-200'
              : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
          }`}
          title={`Награда и цель на сегодня: ${sessionWordCount} из ${rewardGoalWords} слов (отдых: ${formatTimerClock(rewardSeconds)})`}
        >
          <Gift
            className={`w-3.5 h-3.5 ${
              isRewardMode
                ? 'text-white'
                : sessionWordCount >= rewardGoalWords
                ? 'text-emerald-600'
                : 'text-amber-600'
            }`}
          />
          <span className="tabular-nums">
            Награда ({sessionWordCount}/{rewardGoalWords})
            {rewardSeconds > 0 ? ` • ${formatTimerClock(rewardSeconds)}` : ''}
          </span>
          {sessionWordCount >= rewardGoalWords && (
            <span
              data-testid="reward-goal-reached-badge"
              className="absolute -top-1 -right-1 flex h-2.5 w-2.5"
            >
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500 border border-white"></span>
            </span>
          )}
        </button>

        {/* Compact Quests Button (always handy when sidebar is collapsed or on mobile) */}
        {(isSidebarCollapsed || unclaimedQuestsCount > 0) && (
          <button
            type="button"
            data-testid="top-quests-btn"
            onClick={onOpenQuests}
            className="relative flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold bg-purple-50 hover:bg-purple-100 text-purple-800 border border-purple-200 transition active:scale-95 cursor-pointer"
            title="Ежедневные квесты и задания"
          >
            <Target className="w-3.5 h-3.5 text-purple-600" />
            <span className="hidden sm:inline">Квесты</span>
            {unclaimedQuestsCount > 0 && (
              <span className="flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-2.5 w-2.5 rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
              </span>
            )}
          </button>
        )}

        {/* Sound Toggle */}
        <button
          type="button"
          data-testid="top-sound-btn"
          onClick={onToggleSound}
          className={`p-1.5 rounded-xl border transition cursor-pointer ${
            soundEnabled
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
              : 'bg-rose-50 text-rose-600 border-rose-200 hover:bg-rose-100'
          }`}
          title={soundEnabled ? 'Звук включен' : 'Звук выключен'}
        >
          {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
        </button>

        {/* Small Fullscreen Icon Button at Top-Right */}
        {fullscreenButtonElement}
      </div>
    </header>
  );
};
