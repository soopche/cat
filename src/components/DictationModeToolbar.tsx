import React from 'react';
import type { PetDictationFormat } from '../utils/mqttCoopRoom';
import {
  SPEED_CHUNK_OPTIONS,
  SpeedTextChunkMode,
} from '../utils/textDictationChunks';

interface DictationModeToolbarProps {
  dictationFormat: PetDictationFormat;
  onChangeFormat: (format: PetDictationFormat) => void;
  disabled?: boolean;
  showChunkSelector?: boolean;
  chunkMode?: SpeedTextChunkMode;
  onChangeChunkMode?: (mode: SpeedTextChunkMode) => void;
  testIdPrefix?: string;
}

export const DictationModeToolbar: React.FC<DictationModeToolbarProps> = ({
  dictationFormat,
  onChangeFormat,
  disabled = false,
  showChunkSelector = false,
  chunkMode = 'sentence',
  onChangeChunkMode,
  testIdPrefix = 'mode',
}) => {
  const isGuided = dictationFormat === 'guided';
  const isFree = dictationFormat === 'free';
  const isActive = isGuided || isFree;

  return (
    <div
      data-testid={`${testIdPrefix}-dictation-toolbar`}
      className="flex items-center gap-2 flex-wrap"
    >
      {/* Signature Headphones & Sheet badges matching ClassicPetMode */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          data-testid={`${testIdPrefix}-dictation-guided-btn`}
          aria-label="Диктант на слух: скрытые буквы (звёздочки)"
          aria-pressed={isGuided}
          disabled={disabled}
          onClick={(e) => {
            e.currentTarget.blur();
            onChangeFormat(isGuided ? 'off' : 'guided');
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') e.preventDefault();
          }}
          className={`w-9 h-9 rounded-2xl bg-gradient-to-tr from-sky-500 to-blue-600 hover:from-sky-600 hover:to-blue-700 disabled:opacity-55 text-white flex items-center justify-center text-base shadow-sm border transition-all transform hover:scale-105 active:scale-95 cursor-pointer ${
            isGuided
              ? 'border-amber-300 ring-4 ring-sky-300/80 scale-105'
              : 'border-sky-300'
          }`}
          title="Диктант на слух: скрытые буквы звёздочками и подсказки (нажми ещё раз, чтобы выключить)"
        >
          <span>🎧</span>
        </button>

        <button
          type="button"
          data-testid={`${testIdPrefix}-dictation-free-btn`}
          aria-label="Свободный диктант на слух с проверкой ошибок"
          aria-pressed={isFree}
          disabled={disabled}
          onClick={(e) => {
            e.currentTarget.blur();
            onChangeFormat(isFree ? 'off' : 'free');
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') e.preventDefault();
          }}
          className={`w-9 h-9 rounded-2xl bg-gradient-to-tr from-pink-500 to-rose-500 hover:from-pink-600 hover:to-rose-600 disabled:opacity-55 text-white flex items-center justify-center text-base shadow-sm border transition-all transform hover:scale-105 active:scale-95 cursor-pointer ${
            isFree
              ? 'border-amber-300 ring-4 ring-pink-300/80 scale-105'
              : 'border-pink-300'
          }`}
          title="Свободный диктант на слух: пишешь как слышишь, проверка ошибок по Enter (нажми ещё раз, чтобы выключить)"
        >
          <span>📝</span>
        </button>
      </div>

      {/* Active Dictation Status Pill + Exit */}
      {isActive && (
        <div className="flex items-center gap-1.5 flex-wrap">
          <span
            className={`px-2.5 py-1 rounded-xl text-[11px] font-black border ${
              isGuided
                ? 'bg-sky-50 border-sky-300 text-sky-900'
                : 'bg-pink-50 border-pink-300 text-pink-900'
            }`}
          >
            {isGuided ? '🎧 Диктант (звёздочки)' : '📝 Свободный диктант'}
          </span>

          {/* SpeedText Chunk Granularity Selector: Sentence / 2 words / 1 word */}
          {showChunkSelector && onChangeChunkMode && (
            <div
              data-testid={`${testIdPrefix}-dictation-chunk-selector`}
              className="inline-flex items-center gap-1 bg-slate-100 p-0.5 rounded-xl border border-slate-200"
            >
              <span className="text-[10px] font-bold text-slate-500 px-1.5 hidden sm:inline">
                Озвучивать:
              </span>
              {SPEED_CHUNK_OPTIONS.map((opt) => {
                const selected = chunkMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`${testIdPrefix}-dictation-chunk-${opt.id}`}
                    disabled={disabled}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onChangeChunkMode(opt.id);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') e.preventDefault();
                    }}
                    title={opt.description}
                    className={`px-2 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer disabled:opacity-55 ${
                      selected
                        ? isGuided
                          ? 'bg-sky-600 text-white shadow-2xs'
                          : 'bg-pink-600 text-white shadow-2xs'
                        : 'text-slate-700 hover:bg-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          )}

          {!disabled && (
            <button
              type="button"
              data-testid={`${testIdPrefix}-dictation-exit-btn`}
              onClick={(e) => {
                e.currentTarget.blur();
                onChangeFormat('off');
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') e.preventDefault();
              }}
              className="px-2 py-1 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 border border-slate-200 text-[11px] font-bold transition cursor-pointer"
              title="Вернуться в обычный режим с видимыми буквами"
            >
              ✕ Обычный
            </button>
          )}
        </div>
      )}
    </div>
  );
};
