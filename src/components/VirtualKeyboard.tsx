import React, { useState, useRef } from 'react';
import { ZoomIn, ZoomOut, Smartphone, Lightbulb } from 'lucide-react';

const KEYBOARD_LAYOUT = [
  ['Ё', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '='],
  ['Й', 'Ц', 'У', 'К', 'Е', 'Н', 'Г', 'Ш', 'Щ', 'З', 'Х', 'Ъ'],
  ['Ф', 'Ы', 'В', 'А', 'П', 'Р', 'О', 'Л', 'Д', 'Ж', 'Э'],
  ['Я', 'Ч', 'С', 'М', 'И', 'Т', 'Ь', 'Б', 'Ю', '.']
];

interface VirtualKeyboardProps {
  currentExpectedChar?: string;
  hintKey?: string | null;
  onKeyPress: (char: string) => void;
  isMobileMode: boolean;
  onToggleMobileMode: () => void;
  kbScale: number;
  onSetKbScale: (scale: number) => void;
  disabled?: boolean;
}

export const VirtualKeyboard: React.FC<VirtualKeyboardProps> = ({
  currentExpectedChar,
  hintKey,
  onKeyPress,
  isMobileMode,
  onToggleMobileMode,
  kbScale,
  onSetKbScale,
  disabled = false
}) => {
  // Blue target-key highlight is OFF by default; user can toggle it with the compact "Буква" button
  const [isBlueHighlightEnabled, setIsBlueHighlightEnabled] = useState<boolean>(false);
  const lastPointerFireTimeRef = useRef<number>(0);

  const expectedLower =
    currentExpectedChar === '\u00A0' || currentExpectedChar === ' '
      ? ' '
      : currentExpectedChar
      ? currentExpectedChar.toLowerCase()
      : undefined;
  const hintLower =
    hintKey === '\u00A0' || hintKey === ' '
      ? ' '
      : hintKey
      ? hintKey.toLowerCase()
      : undefined;

  const triggerVirtualKey = (char: string) => {
    if (!isMobileMode || disabled) return;
    onKeyPress(char);
  };

  const getKeyProps = (char: string) => {
    const charLower = char.toLowerCase();
    const isHint = Boolean(hintLower && hintLower === charLower);
    const isBlueTarget = Boolean(
      isBlueHighlightEnabled && expectedLower && expectedLower === charLower
    );
    const isYellowTarget = Boolean(!disabled && !isBlueTarget && isHint);

    const baseClass =
      "m-0.5 rounded-xl font-bold flex items-center justify-center transition-all duration-150 select-none border-b-4 touch-manipulation ";

    let colorClass = "bg-white text-slate-700 border-slate-300 shadow-sm ";

    if (disabled) {
      colorClass = "bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed ";
    } else if (isBlueTarget) {
      colorClass = "bg-sky-500 text-white border-sky-700 ring-2 ring-sky-300 shadow-md ";
    } else if (isYellowTarget) {
      colorClass = "bg-amber-300 text-amber-950 border-amber-500 ring-4 ring-amber-200/90 shadow-md animate-pulse ";
    } else if (isMobileMode) {
      colorClass = "bg-white text-slate-700 border-slate-300 hover:bg-amber-50 active:scale-95 ";
    }

    const sizeStyle = {
      width: `${2.3 * kbScale}rem`,
      height: `${2.5 * kbScale}rem`,
      fontSize: `${1.1 * kbScale}rem`
    };

    return {
      className: baseClass + colorClass + (isMobileMode && !disabled ? "cursor-pointer" : "cursor-default"),
      style: sizeStyle,
      isBlueTarget,
      isYellowTarget
    };
  };

  const isSpaceHint = hintLower === ' ';
  const isSpaceBlueTarget = Boolean(!disabled && isBlueHighlightEnabled && expectedLower === ' ');
  const isSpaceYellowTarget = Boolean(!disabled && !isSpaceBlueTarget && isSpaceHint);

  return (
    <div data-testid="virtual-keyboard-container" className="w-full max-w-4xl flex flex-col items-center">
      {/* Zoom, mobile input, and blue letter-highlight controls toolbar */}
      <div className="w-full flex items-center justify-between px-2 mb-1.5 text-xs text-slate-500 flex-wrap gap-1.5">
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            data-testid="toggle-mobile-input-btn"
            onClick={onToggleMobileMode}
            className={`flex items-center gap-1 px-2.5 py-1 rounded-lg border font-medium transition cursor-pointer ${
              isMobileMode
                ? 'bg-purple-600 text-white border-purple-600 shadow-sm'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
            }`}
            title="Экранная клавиатура: нажимать кнопки мышкой или пальцем"
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>Экранный ввод: {isMobileMode ? 'ВКЛ' : 'ВЫКЛ'}</span>
          </button>

          {/* Compact blue letter-highlight toggle right next to 'Экранный ввод' */}
          <button
            type="button"
            data-testid="toggle-key-highlight-btn"
            aria-pressed={isBlueHighlightEnabled}
            onClick={() => setIsBlueHighlightEnabled(prev => !prev)}
            className={`flex items-center gap-1 px-2.5 py-1 rounded-lg border font-medium transition cursor-pointer ${
              isBlueHighlightEnabled
                ? 'bg-sky-500 text-white border-sky-600 shadow-sm ring-2 ring-sky-200'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
            }`}
            title="Подсвечивать синим цветом текущую нужную букву на клавиатуре"
          >
            <Lightbulb className="w-3.5 h-3.5" />
            <span>Буква</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5 bg-white/80 backdrop-blur px-2 py-0.5 rounded-lg border border-slate-200">
          <span className="text-[11px] font-medium text-slate-400 mr-1">Размер:</span>
          <button
            type="button"
            onClick={() => onSetKbScale(Math.max(0.65, Number((kbScale - 0.1).toFixed(2))))}
            className="p-1 rounded hover:bg-slate-100 text-slate-600"
            title="Уменьшить клавиши"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="font-mono text-[11px] w-8 text-center text-slate-700">
            {Math.round(kbScale * 100)}%
          </span>
          <button
            type="button"
            onClick={() => onSetKbScale(Math.min(1.4, Number((kbScale + 0.1).toFixed(2))))}
            className="p-1 rounded hover:bg-slate-100 text-slate-600"
            title="Увеличить клавиши"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Main Keys Container */}
      <div className="bg-slate-200/80 backdrop-blur p-2.5 rounded-2xl shadow-inner border border-slate-300/80 w-full flex flex-col items-center select-none overflow-x-auto">
        {KEYBOARD_LAYOUT.map((row, rIdx) => (
          <div key={rIdx} className="flex justify-center mb-1 w-full gap-0.5">
            {row.map(char => {
              const kProps = getKeyProps(char);
              return (
                <button
                  key={char}
                  type="button"
                  data-testid={`vk-key-${char}`}
                  data-blue-highlighted={kProps.isBlueTarget ? 'true' : 'false'}
                  data-yellow-highlighted={kProps.isYellowTarget ? 'true' : 'false'}
                  tabIndex={-1}
                  disabled={disabled}
                  className={kProps.className}
                  style={kProps.style}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    if (e.button !== 0 && e.pointerType === 'mouse') return;
                    lastPointerFireTimeRef.current = Date.now();
                    triggerVirtualKey(char);
                  }}
                  onClick={() => {
                    // Fallback for synthetic/programmatic clicks that did not trigger onPointerDown
                    if (Date.now() - lastPointerFireTimeRef.current < 350) return;
                    triggerVirtualKey(char);
                  }}
                >
                  {char}
                </button>
              );
            })}
          </div>
        ))}

        {/* Space bar row */}
        <div className="flex justify-center mt-1 w-full">
          <button
            type="button"
            data-testid="vk-key-SPACE"
            data-blue-highlighted={isSpaceBlueTarget ? 'true' : 'false'}
            data-yellow-highlighted={isSpaceYellowTarget ? 'true' : 'false'}
            tabIndex={-1}
            disabled={disabled}
            onPointerDown={(e) => {
              e.preventDefault();
              if (e.button !== 0 && e.pointerType === 'mouse') return;
              lastPointerFireTimeRef.current = Date.now();
              triggerVirtualKey(' ');
            }}
            onClick={() => {
              if (Date.now() - lastPointerFireTimeRef.current < 350) return;
              triggerVirtualKey(' ');
            }}
            className={`rounded-xl font-bold flex items-center justify-center transition-all duration-150 select-none border-b-4 touch-manipulation ${
              disabled
                ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                : isSpaceBlueTarget
                ? 'bg-sky-500 text-white border-sky-700 ring-2 ring-sky-300 shadow-md'
                : isSpaceYellowTarget
                ? 'bg-amber-300 text-amber-950 border-amber-500 ring-4 ring-amber-200/90 shadow-md animate-pulse'
                : 'bg-white text-slate-500 border-slate-300 shadow-sm hover:bg-amber-50'
            } ${isMobileMode && !disabled ? 'cursor-pointer active:scale-95' : 'cursor-default'}`}
            style={{
              width: `${16 * kbScale}rem`,
              height: `${2.4 * kbScale}rem`,
              fontSize: `${0.95 * kbScale}rem`
            }}
          >
            ПРОБЕЛ
          </button>
        </div>
      </div>
    </div>
  );
};
