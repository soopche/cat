import React from 'react';
import { Volume2, ArrowRight } from 'lucide-react';
import type { DictationEvaluationResult } from '../utils/dictationEvaluator';

interface FreeDictationArenaProps {
  typedText: string;
  evaluation: DictationEvaluationResult | null;
  onListen: () => void;
  onBackspace: () => void;
  onSubmit: () => void;
  onRetry: () => void;
  onNext: () => void;
  disabled?: boolean;
  nextButtonLabel?: string;
  testIdPrefix?: string;
  placeholder?: string;
}

export const FreeDictationArena: React.FC<FreeDictationArenaProps> = ({
  typedText,
  evaluation,
  onListen,
  onBackspace,
  onSubmit,
  onRetry,
  onNext,
  disabled = false,
  nextButtonLabel = 'Дальше (Enter)',
  testIdPrefix = 'mode',
  placeholder = 'Пиши с клавиатуры то, что услышал...',
}) => {
  if (!evaluation) {
    return (
      <div className="w-full flex items-center justify-center gap-2 sm:gap-3 flex-wrap">
        <button
          type="button"
          data-testid={`${testIdPrefix}-free-dictation-listen-btn`}
          onClick={(e) => {
            e.currentTarget.blur();
            onListen();
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') e.preventDefault();
          }}
          className="px-4 py-2.5 rounded-2xl bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 font-black text-xs sm:text-sm flex items-center gap-1.5 transition cursor-pointer shadow-2xs"
          title="Послушать ещё раз (Alt + 1)"
        >
          <Volume2 className="w-5 h-5" />
          <span>Послушать</span>
        </button>

        <div
          data-testid={`${testIdPrefix}-free-dictation-display`}
          translate="no"
          className="notranslate min-w-[220px] sm:min-w-[320px] max-w-full px-5 py-3 rounded-2xl bg-slate-50 border-2 border-pink-300 text-2xl sm:text-4xl font-mono font-black tracking-wider text-center text-slate-900 min-h-[64px] flex items-center justify-center break-words shadow-inner"
        >
          {typedText ? (
            <span>
              {typedText}
              {!disabled && (
                <span className="inline-block w-1 h-7 sm:h-9 bg-pink-500 ml-1 align-middle animate-pulse" />
              )}
            </span>
          ) : (
            <span className="text-sm sm:text-base font-sans font-bold text-slate-400 tracking-normal">
              {placeholder}
            </span>
          )}
        </div>

        <button
          type="button"
          data-testid={`${testIdPrefix}-free-dictation-backspace-btn`}
          onClick={(e) => {
            e.currentTarget.blur();
            onBackspace();
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') e.preventDefault();
          }}
          disabled={disabled || !typedText}
          aria-label="Стереть последнюю букву"
          className="px-3 py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-slate-700 border border-slate-200 font-black text-sm transition cursor-pointer"
          title="Стереть последнюю букву (Backspace)"
        >
          ⌫
        </button>

        <button
          type="button"
          data-testid={`${testIdPrefix}-free-dictation-submit-btn`}
          onClick={(e) => {
            e.currentTarget.blur();
            onSubmit();
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') e.preventDefault();
          }}
          disabled={disabled || !typedText.trim()}
          className="px-5 py-2.5 rounded-2xl bg-gradient-to-r from-pink-500 to-rose-500 hover:from-pink-600 hover:to-rose-600 disabled:opacity-40 text-white font-black text-sm shadow-md transition transform hover:scale-105 active:scale-95 cursor-pointer"
          title="Проверить диктант (Enter)"
        >
          ✓ Проверить (Enter)
        </button>
      </div>
    );
  }

  return (
    <div
      data-testid={`${testIdPrefix}-dictation-evaluation`}
      className={`w-full max-w-2xl rounded-2xl p-4 sm:p-5 border-2 flex flex-col gap-3 shadow-sm ${
        evaluation.isPerfect
          ? 'bg-emerald-50/70 border-emerald-300'
          : evaluation.isPassed
          ? 'bg-amber-50/70 border-amber-300'
          : 'bg-rose-50/70 border-rose-300'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap min-w-0 flex-1">
          <span
            data-testid={`${testIdPrefix}-dictation-accuracy-badge`}
            className={`px-3 py-1 rounded-full text-sm font-black shadow-2xs shrink-0 ${
              evaluation.accuracyPercent >= 90
                ? 'bg-emerald-500 text-white'
                : evaluation.accuracyPercent >= 60
                ? 'bg-amber-400 text-amber-950'
                : 'bg-rose-500 text-white'
            }`}
          >
            Точность: {evaluation.accuracyPercent}%
          </span>
          <span className="text-sm font-black text-slate-800">{evaluation.summary}</span>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.blur();
            onListen();
          }}
          className="p-2 rounded-xl bg-white/90 hover:bg-white text-sky-600 border border-slate-200 transition cursor-pointer shrink-0"
          title="Послушать правильную фразу (Alt + 1)"
        >
          <Volume2 className="w-4 h-4" />
        </button>
      </div>

      {/* Typed vs Expected color-coded letter tiles */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div className="bg-white/95 rounded-xl p-3 border border-slate-200">
          <div className="text-[11px] font-black uppercase text-slate-500 mb-1.5">
            Ты написал:
          </div>
          <div
            translate="no"
            className="notranslate flex items-center flex-wrap gap-1 font-mono text-lg sm:text-xl font-black"
          >
            {evaluation.typedChars.map((item, idx) => (
              <span
                key={idx}
                className={`inline-flex items-center justify-center min-w-[24px] h-8 px-1.5 rounded-lg border ${
                  item.char === ' '
                    ? 'bg-slate-100 border-slate-200 text-slate-400 min-w-[14px]'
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
            className="notranslate flex items-center flex-wrap gap-1 font-mono text-lg sm:text-xl font-black"
          >
            {evaluation.expectedChars.map((item, idx) => (
              <span
                key={idx}
                className={`inline-flex items-center justify-center min-w-[24px] h-8 px-1.5 rounded-lg border ${
                  item.char === ' '
                    ? 'bg-slate-100 border-slate-200 text-slate-400 min-w-[14px]'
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
      {evaluation.tips.length > 0 && (
        <div className="bg-white/95 rounded-xl p-3 border border-slate-200 flex flex-col gap-1">
          {evaluation.tips.map((tip, idx) => (
            <p key={idx} className="text-xs sm:text-sm font-bold text-slate-700 leading-snug">
              • {tip}
            </p>
          ))}
        </div>
      )}

      {/* Action Buttons */}
      <div className="flex items-center justify-end gap-2 flex-wrap pt-1">
        {!evaluation.isPerfect && (
          <button
            type="button"
            data-testid={`${testIdPrefix}-free-dictation-retry-btn`}
            onClick={(e) => {
              e.currentTarget.blur();
              onRetry();
            }}
            className="px-4 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-xs sm:text-sm font-black transition cursor-pointer"
          >
            🔄 Попробовать ещё
          </button>
        )}
        <button
          type="button"
          data-testid={`${testIdPrefix}-free-dictation-next-btn`}
          onClick={(e) => {
            e.currentTarget.blur();
            onNext();
          }}
          className="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs sm:text-sm font-black shadow-md transition transform hover:scale-105 active:scale-95 flex items-center gap-1.5 cursor-pointer"
        >
          <span>{nextButtonLabel}</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
