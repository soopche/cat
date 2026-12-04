import React, { useState } from 'react';
import {
  Trophy,
  Clock,
  Mic,
  Sparkles,
  Crown,
  RotateCcw,
  Users,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  CoopPlayerState,
  RoomParticipantRole,
  determineCoopWinner,
} from '../../utils/mqttCoopRoom';

export interface ReadingCoopRaceBannerProps {
  isCoopRoomActive?: boolean;
  roomRole?: RoomParticipantRole;
  isCoopHost?: boolean;
  coopPartner?: CoopPlayerState | null;
  subModeLabel: string;
  selfProgressPercent: number;
  selfWordsRead: number;
  selfWordsTotal: number;
  selfAccuracy: number;
  selfElapsedSeconds: number;
  selfIsFinished: boolean;
  selfFinishedAt?: number;
  selfExpectedWord?: string;
  selfIsListening?: boolean;
  isFocusMode?: boolean;
  onStartNewRound?: () => void;
}

export const ReadingCoopRaceBanner: React.FC<ReadingCoopRaceBannerProps> = ({
  isCoopRoomActive = false,
  roomRole = 'player',
  isCoopHost = false,
  coopPartner = null,
  subModeLabel,
  selfProgressPercent,
  selfWordsRead,
  selfWordsTotal,
  selfAccuracy,
  selfElapsedSeconds,
  selfIsFinished,
  selfFinishedAt,
  selfExpectedWord,
  selfIsListening = false,
  isFocusMode = false,
  onStartNewRound,
}) => {
  const [manualExpanded, setManualExpanded] = useState<boolean | null>(null);

  if (!isCoopRoomActive || roomRole !== 'player') {
    return null;
  }

  const formatTimer = (sec: number) => {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${m}:${rem < 10 ? '0' : ''}${rem}`;
  };

  const partnerInReading = coopPartner?.mode === 'reading';
  const partnerWordsRead = partnerInReading
    ? coopPartner?.readingWordsRead ?? coopPartner?.wordsCompleted ?? 0
    : coopPartner?.wordsCompleted ?? 0;
  const partnerWordsTotal =
    (partnerInReading && coopPartner?.readingWordsTotal) || selfWordsTotal || 1;
  const partnerProgress = partnerInReading
    ? Math.min(100, Math.max(0, coopPartner?.progressPercent ?? 0))
    : 0;
  const partnerAccuracy = partnerInReading ? coopPartner?.accuracy ?? 100 : 100;
  const partnerElapsed = partnerInReading ? coopPartner?.elapsedSeconds ?? 0 : 0;
  const partnerFinished = Boolean(partnerInReading && coopPartner?.isFinished);

  const syntheticSelf: CoopPlayerState = {
    playerId: 'self',
    name: 'Ты',
    isHost: isCoopHost,
    color: isCoopHost ? 'orange' : 'blue',
    mode: 'reading',
    progressPercent: selfProgressPercent,
    wordsCompleted: selfWordsRead,
    lettersMastered: 0,
    wpm: 0,
    cpm: 0,
    accuracy: selfAccuracy,
    elapsedSeconds: selfElapsedSeconds,
    isFinished: selfIsFinished,
    finishedAt: selfFinishedAt,
    sessionWordsTotal: selfWordsRead,
    rewardSecondsTotal: 0,
    readingWordsRead: selfWordsRead,
    readingWordsTotal: selfWordsTotal,
    updatedAt: Date.now(),
  };

  const winner = determineCoopWinner(
    syntheticSelf,
    partnerInReading ? coopPartner : null
  );

  // Automatically switch to 1-line slim mode during active reading or Focus Mode (unless finished)
  const isActivelyReading =
    selfIsListening || selfWordsRead > 0 || selfElapsedSeconds > 0 || isFocusMode;
  const isSlimBar =
    !selfIsFinished &&
    !partnerFinished &&
    (manualExpanded !== null ? !manualExpanded : isActivelyReading);

  const getPartnerStatusBadge = () => {
    if (!coopPartner) {
      return (
        <span className="text-xs font-bold text-slate-500">
          ⏳ Ожидание напарника...
        </span>
      );
    }
    if (partnerFinished) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-100 text-emerald-900 text-xs font-black border border-emerald-300">
          🏆 {partnerElapsed} сек!
        </span>
      );
    }
    if (coopPartner.readingIsMicListening) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-rose-100 text-rose-900 text-xs font-black border border-rose-300 animate-pulse">
          <Mic className="w-3 h-3 text-rose-600" />
          <span>
            🎤 Читает{coopPartner.readingExpectedWord ? ` «${coopPartner.readingExpectedWord}»` : ''}...
          </span>
        </span>
      );
    }
    if (partnerWordsRead > 0 || partnerElapsed > 0) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-indigo-100 text-indigo-900 text-xs font-bold border border-indigo-200">
          📖 Читает
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-100 text-slate-600 text-xs font-bold border border-slate-200">
        ⏳ Ждёт старта
      </span>
    );
  };

  return (
    <div
      data-testid="reading-coop-race-banner"
      className="w-full bg-gradient-to-r from-indigo-50 via-teal-50/80 to-amber-50/70 border border-indigo-200/90 rounded-2xl px-3 py-2 shadow-2xs flex flex-col gap-2"
    >
      {isSlimBar ? (
        /* Ultra-compact single horizontal line (~42px) during active reading / Focus Mode */
        <div className="flex items-center justify-between gap-2 flex-wrap min-h-[34px]">
          {/* Self compact progress */}
          <div className="flex items-center gap-2 flex-1 min-w-[180px]">
            <span className="text-xs font-black text-teal-900 whitespace-nowrap">
              🐱 Ты{' '}
              <span data-testid="reading-coop-self-stats" className="font-mono">
                {selfWordsRead}/{selfWordsTotal} ({selfProgressPercent}%)
              </span>
            </span>
            <div className="flex-1 h-2.5 bg-white rounded-full overflow-hidden border border-teal-200 max-w-[160px]">
              <div
                className="h-full bg-gradient-to-r from-teal-500 to-emerald-500 rounded-full transition-all duration-300"
                style={{ width: `${Math.min(100, Math.max(0, selfProgressPercent))}%` }}
              />
            </div>
          </div>

          <span className="text-slate-300 font-bold hidden sm:inline">|</span>

          {/* Partner compact progress */}
          <div className="flex items-center gap-2 flex-1 min-w-[180px]">
            <div className="flex-1 h-2.5 bg-white rounded-full overflow-hidden border border-indigo-200 max-w-[160px]">
              <div
                className="h-full bg-gradient-to-r from-indigo-500 to-purple-500 rounded-full transition-all duration-300"
                style={{ width: `${partnerProgress}%` }}
              />
            </div>
            <span className="text-xs font-black text-indigo-900 whitespace-nowrap flex items-center gap-1">
              <span>🐾 {coopPartner ? coopPartner.name : 'Напарник'}</span>
              <span data-testid="reading-coop-partner-stats" className="font-mono">
                {partnerWordsRead}/{partnerWordsTotal} ({partnerProgress}%)
              </span>
              {coopPartner?.readingIsMicListening && (
                <span className="text-rose-600 animate-pulse" title="Читает в микрофон">
                  🎤
                </span>
              )}
            </span>
          </div>

          {/* Timer + Expand button */}
          <div className="flex items-center gap-1.5">
            {!isCoopHost && (
              <span data-testid="reading-coop-guest-hint" className="hidden">
                Гость
              </span>
            )}
            <span
              data-testid="reading-coop-timer"
              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-white border border-slate-200 text-slate-800 font-mono font-black text-xs tabular-nums"
            >
              <Clock className="w-3 h-3 text-teal-600" />
              <span>{formatTimer(selfElapsedSeconds)}</span>
            </span>
            <button
              type="button"
              onClick={() => setManualExpanded(true)}
              className="p-1 rounded-lg bg-white/80 hover:bg-white text-slate-600 border border-slate-200 text-xs cursor-pointer"
              title="Развернуть подробности гонки"
            >
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Top Row: Race Title + Timer + Host/Guest Hint */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-xl bg-indigo-600 text-white text-xs font-black shadow-2xs">
                <Users className="w-3.5 h-3.5 text-amber-300" />
                <span>Гонка: {subModeLabel}</span>
              </span>

              {isCoopHost ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-900 bg-amber-100 border border-amber-300 px-2 py-0.5 rounded-xl">
                  <Crown className="w-3 h-3 text-amber-600" />
                  <span>Ты Хост — выбирай правила и запускай старт</span>
                </span>
              ) : (
                <span
                  data-testid="reading-coop-guest-hint"
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-900 bg-indigo-100/80 border border-indigo-200 px-2 py-0.5 rounded-xl"
                >
                  <Sparkles className="w-3 h-3 text-indigo-600" />
                  <span>Правила и старт задаёт Хост комнаты</span>
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <span
                data-testid="reading-coop-timer"
                className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-xl bg-white border border-slate-200 text-slate-800 font-mono font-black text-xs tabular-nums"
              >
                <Clock className="w-3.5 h-3.5 text-teal-600" />
                <span>{formatTimer(selfElapsedSeconds)}</span>
              </span>
              <button
                type="button"
                onClick={() => setManualExpanded(false)}
                className="p-1 rounded-lg bg-white/80 hover:bg-white text-slate-600 border border-slate-200 text-xs cursor-pointer"
                title="Свернуть баннер гонки в одну строку"
              >
                <ChevronUp className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Two Player Progress Bars (Self vs Partner) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {/* Self Card */}
            <div className="bg-white/95 border border-teal-200 rounded-xl p-2.5 flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-xs font-black text-slate-800 flex items-center gap-1.5">
                  <span>🐱 Ты {isCoopHost ? '(Хост)' : '(Гость)'}</span>
                  {selfIsFinished ? (
                    <span className="px-2 py-0.5 rounded-lg bg-emerald-100 text-emerald-900 text-[11px] font-black border border-emerald-300">
                      🏆 {selfElapsedSeconds} сек!
                    </span>
                  ) : selfIsListening ? (
                    <span className="px-2 py-0.5 rounded-lg bg-rose-100 text-rose-900 text-[11px] font-black border border-rose-300 animate-pulse">
                      🎤 {selfExpectedWord ? `«${selfExpectedWord}»` : 'Слушаю...'}
                    </span>
                  ) : null}
                </span>

                <span
                  data-testid="reading-coop-self-stats"
                  className="text-xs font-mono font-black text-teal-800 tabular-nums"
                >
                  {selfWordsRead}/{selfWordsTotal} ({selfProgressPercent}%) · {selfAccuracy}%
                </span>
              </div>

              <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden border border-slate-200">
                <div
                  className="h-full bg-gradient-to-r from-teal-500 to-emerald-500 rounded-full transition-all duration-300"
                  style={{ width: `${Math.min(100, Math.max(0, selfProgressPercent))}%` }}
                />
              </div>
            </div>

            {/* Partner Card */}
            <div className="bg-white/95 border border-indigo-200 rounded-xl p-2.5 flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-xs font-black text-slate-800">
                    🐾 {coopPartner ? coopPartner.name : 'Напарник'}
                  </span>
                  {getPartnerStatusBadge()}
                </div>

                {coopPartner && (
                  <span
                    data-testid="reading-coop-partner-stats"
                    className="text-xs font-mono font-black text-indigo-800 tabular-nums"
                  >
                    {partnerWordsRead}/{partnerWordsTotal} ({partnerProgress}%) · {partnerAccuracy}%
                  </span>
                )}
              </div>

              <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden border border-slate-200">
                <div
                  className="h-full bg-gradient-to-r from-indigo-500 to-purple-500 rounded-full transition-all duration-300"
                  style={{ width: `${partnerProgress}%` }}
                />
              </div>
            </div>
          </div>
        </>
      )}

      {/* Winner Banner when one or both finished */}
      {(selfIsFinished || partnerFinished) && (
        <div
          data-testid="reading-coop-winner-banner"
          className={`rounded-xl px-3.5 py-2.5 border-2 flex items-center justify-between gap-3 flex-wrap ${
            winner === 'self'
              ? 'bg-emerald-50 border-emerald-400 text-emerald-950'
              : winner === 'partner'
              ? 'bg-amber-50 border-amber-400 text-amber-950'
              : 'bg-indigo-50 border-indigo-300 text-indigo-950'
          }`}
        >
          <div className="flex items-center gap-2 text-xs sm:text-sm font-black">
            <Trophy className="w-4 h-4 text-amber-500 shrink-0" />
            <div>
              {winner === 'self' ? (
                <span>
                  🎉 Победа! Ты прочитал(а) быстрее ({selfElapsedSeconds} сек, точность {selfAccuracy}%)!
                </span>
              ) : winner === 'partner' ? (
                <span>
                  🐾 Напарник {coopPartner?.name || 'Друг'} финишировал первым ({partnerElapsed} сек, точность {partnerAccuracy}%)!
                </span>
              ) : (
                <span>
                  🤝 Дружеская ничья! Оба игрока показали отличное чтение ({selfElapsedSeconds} сек)!
                </span>
              )}
            </div>
          </div>

          {isCoopHost && onStartNewRound && (
            <button
              type="button"
              data-testid="reading-coop-new-round-btn"
              onClick={onStartNewRound}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs shadow-2xs transition active:scale-95 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>🔄 Новый раунд гонки</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
