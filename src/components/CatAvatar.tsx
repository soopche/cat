import React, { useEffect, useState } from 'react';
import { CatAction, CatLevel } from '../types';
import { WORD_EMOJIS } from '../data/words';

export const CAT_CHARACTERS_CONFIG = {
  characters: {
    standard: {
      id: 'ginger_standard',
      stage: 'kitten' as CatLevel,
      name: 'Основной котик',
      spriteSheet: 'image_1.png',
      envelope: '/assets/cat/kitten/envelope.png',
    },
    baby: {
      id: 'ginger_baby',
      stage: 'baby' as CatLevel,
      name: 'Малыш-котик',
      spriteSheet: 'image_0.png',
      envelope: '/assets/cat/baby/envelope.png',
    },
    teen: {
      id: 'ginger_teen',
      stage: 'teen' as CatLevel,
      name: 'Подросток-стиляга',
      spriteSheet: 'image_2.png',
      envelope: '/assets/cat/teen/envelope.png',
    },
    explorer: {
      id: 'ginger_explorer',
      stage: 'adult' as CatLevel,
      name: 'Кот-путешественник',
      spriteSheet: 'image_3.png',
      envelope: '/assets/cat/explorer/envelope.png',
    },
    grown: {
      id: 'ginger_grown',
      stage: 'grown' as CatLevel,
      name: 'Взрослый кот',
      spriteSheet: 'image_4.png',
      envelope: '/assets/cat/grown/envelope.png',
    },
    smart: {
      id: 'ginger_smart',
      stage: 'smart' as CatLevel,
      name: 'Учёный профессор',
      spriteSheet: 'image_5.png',
      envelope: '/assets/cat/smart/envelope.png',
    },
    master: {
      id: 'ginger_master',
      stage: 'master' as CatLevel,
      name: 'Великий Магистр',
      spriteSheet: 'image_6.png',
      envelope: '/assets/cat/master/envelope.png',
    },
    cosmic: {
      id: 'ginger_cosmic',
      stage: 'cosmic' as CatLevel,
      name: 'Космический Император',
      spriteSheet: 'image_7.png',
      envelope: '/assets/cat/cosmic/envelope.png',
    },
  },
  states: {
    1: 'idle',
    2: 'blink',
    3: 'eating',
    4: 'love',
    5: 'playing',
    6: 'jump',
    7: 'smart',
    8: 'talk',
  },
} as const;

export function getCharacterEnvelopeSrc(stage: CatLevel): string {
  switch (stage) {
    case 'baby':
      return CAT_CHARACTERS_CONFIG.characters.baby.envelope;
    case 'kitten':
      return CAT_CHARACTERS_CONFIG.characters.standard.envelope;
    case 'teen':
      return CAT_CHARACTERS_CONFIG.characters.teen.envelope;
    case 'adult':
      return CAT_CHARACTERS_CONFIG.characters.explorer.envelope;
    case 'grown':
      return CAT_CHARACTERS_CONFIG.characters.grown.envelope;
    case 'smart':
      return CAT_CHARACTERS_CONFIG.characters.smart.envelope;
    case 'master':
      return CAT_CHARACTERS_CONFIG.characters.master.envelope;
    case 'cosmic':
    default:
      return CAT_CHARACTERS_CONFIG.characters.cosmic.envelope;
  }
}

const CHARACTER_SPRITE_FILES: Record<CatLevel, Record<string, string>> = {
  baby: {
    idle: '/assets/cat/baby/idle.png',
    blink: '/assets/cat/baby/blink.png',
    eating: '/assets/cat/baby/eating.png',
    love: '/assets/cat/baby/love.png',
    playing: '/assets/cat/baby/playing.png',
    jump: '/assets/cat/baby/jump.png',
    smart: '/assets/cat/baby/smart.png',
    talk: '/assets/cat/baby/talk.png',
  },
  kitten: {
    idle: '/assets/cat/kitten/idle.png',
    blink: '/assets/cat/kitten/blink.png',
    eating: '/assets/cat/kitten/eating.png',
    love: '/assets/cat/kitten/love.png',
    playing: '/assets/cat/kitten/playing.png',
    jump: '/assets/cat/kitten/jump.png',
    smart: '/assets/cat/kitten/smart.png',
    talk: '/assets/cat/kitten/talk.png',
  },
  teen: {
    idle: '/assets/cat/teen/idle.png',
    blink: '/assets/cat/teen/blink.png',
    eating: '/assets/cat/teen/eating.png',
    love: '/assets/cat/teen/love.png',
    playing: '/assets/cat/teen/playing.png',
    jump: '/assets/cat/teen/jump.png',
    smart: '/assets/cat/teen/smart.png',
    talk: '/assets/cat/teen/talk.png',
  },
  adult: {
    idle: '/assets/cat/explorer/idle.png',
    blink: '/assets/cat/explorer/blink.png',
    eating: '/assets/cat/explorer/eating.png',
    love: '/assets/cat/explorer/love.png',
    playing: '/assets/cat/explorer/playing.png',
    jump: '/assets/cat/explorer/jump.png',
    smart: '/assets/cat/explorer/smart.png',
    talk: '/assets/cat/explorer/talk.png',
  },
  grown: {
    idle: '/assets/cat/grown/idle.png',
    blink: '/assets/cat/grown/blink.png',
    eating: '/assets/cat/grown/eating.png',
    love: '/assets/cat/grown/love.png',
    playing: '/assets/cat/grown/playing.png',
    jump: '/assets/cat/grown/jump.png',
    smart: '/assets/cat/grown/smart.png',
    talk: '/assets/cat/grown/talk.png',
  },
  smart: {
    idle: '/assets/cat/smart/idle.png',
    blink: '/assets/cat/smart/blink.png',
    eating: '/assets/cat/smart/eating.png',
    love: '/assets/cat/smart/love.png',
    playing: '/assets/cat/smart/playing.png',
    jump: '/assets/cat/smart/jump.png',
    smart: '/assets/cat/smart/smart.png',
    talk: '/assets/cat/smart/talk.png',
  },
  master: {
    idle: '/assets/cat/master/idle.png',
    blink: '/assets/cat/master/blink.png',
    eating: '/assets/cat/master/eating.png',
    love: '/assets/cat/master/love.png',
    playing: '/assets/cat/master/playing.png',
    jump: '/assets/cat/master/jump.png',
    smart: '/assets/cat/master/smart.png',
    talk: '/assets/cat/master/talk.png',
  },
  cosmic: {
    idle: '/assets/cat/cosmic/idle.png',
    blink: '/assets/cat/cosmic/blink.png',
    eating: '/assets/cat/cosmic/eating.png',
    love: '/assets/cat/cosmic/love.png',
    playing: '/assets/cat/cosmic/playing.png',
    jump: '/assets/cat/cosmic/jump.png',
    smart: '/assets/cat/cosmic/smart.png',
    talk: '/assets/cat/cosmic/talk.png',
  },
};

function getCharacterSpriteConfig(
  stage: CatLevel,
  action: CatAction,
  category: string,
  isAutoBlinking: boolean
): { src: string; animClass: string } {
  const sprites = CHARACTER_SPRITE_FILES[stage] || CHARACTER_SPRITE_FILES.baby;

  // 5. Играет (playing) — активная категория «Игра» (HAPPINESS)
  if (action === 'playing' || (category === 'HAPPINESS' && (action === 'idle' || action === 'bow'))) {
    return { src: sprites.playing, animClass: 'kitten-sprite-playing' };
  }
  // 8. Разговор (talk) — активная категория «Общение» (COMMUNICATION)
  if (action === 'talk' || action === 'magic' || (category === 'COMMUNICATION' && (action === 'idle' || action === 'bow'))) {
    return {
      src: sprites.talk,
      animClass: stage === 'kitten' && action === 'magic' ? 'kitten-sprite-magic' : 'kitten-sprite-smart',
    };
  }

  switch (action) {
    case 'idle':
    case 'bow':
      return {
        src: isAutoBlinking ? sprites.blink : sprites.idle,
        animClass: 'kitten-sprite-idle',
      };
    case 'blink':
      return { src: sprites.blink, animClass: 'kitten-sprite-idle' };
    case 'eating':
      return { src: sprites.eating, animClass: 'kitten-sprite-eating' };
    case 'love':
    case 'dance':
      return { src: sprites.love, animClass: 'kitten-sprite-love' };
    case 'run':
    case 'shake':
    case 'sway':
      return { src: sprites.playing, animClass: 'kitten-sprite-playing' };
    case 'jump':
    case 'spin':
      return { src: sprites.jump, animClass: 'kitten-sprite-jump' };
    case 'sleeping':
    case 'lying':
      return { src: sprites.blink, animClass: 'kitten-sprite-sleeping' };
    case 'smart':
      return { src: sprites.smart, animClass: 'kitten-sprite-smart' };
    default:
      return {
        src: isAutoBlinking ? sprites.blink : sprites.idle,
        animClass: 'kitten-sprite-idle',
      };
  }
}

interface CatAvatarProps {
  mood?: 'happy' | 'sad' | 'excited' | 'sleepy';
  action: CatAction;
  stage: CatLevel;
  currentWord?: string;
  category?: string;
  scaleOverride?: number;
  hideWordEmoji?: boolean;
  emojiOverride?: string;
  onClick?: () => void;
  petReactionKey?: number;
  petReactionText?: string;
}

export const CatAvatar: React.FC<CatAvatarProps> = ({
  action,
  stage,
  currentWord = '',
  category = '',
  scaleOverride,
  hideWordEmoji = false,
  emojiOverride,
  onClick,
  petReactionKey = 0,
  petReactionText = 'Мур-мяу! 💛',
}) => {
  const showEmoji = action !== 'idle' && action !== 'blink' && category !== 'QUIZ' && !hideWordEmoji;
  const activeEmoji = showEmoji ? (emojiOverride || WORD_EMOJIS[currentWord] || '') : '';
  const [isAutoBlinking, setIsAutoBlinking] = useState(false);

  // Preload all 8 sprites for the active illustrated character so pose transitions never flicker
  useEffect(() => {
    const files = CHARACTER_SPRITE_FILES[stage] || CHARACTER_SPRITE_FILES.baby;
    Object.values(files).forEach((url) => {
      const img = new Image();
      img.src = url;
    });
  }, [stage]);

  // Natural periodic blinking every 3–5 seconds for 180ms when sitting in 'idle' or 'bow'
  useEffect(() => {
    if (action !== 'idle' && action !== 'bow') {
      setIsAutoBlinking(false);
      return;
    }

    let blinkTimeoutId: number | undefined;
    let closeTimeoutId: number | undefined;

    const scheduleNextBlink = () => {
      const delayMs = 2800 + Math.floor(Math.random() * 1800);
      blinkTimeoutId = window.setTimeout(() => {
        setIsAutoBlinking(true);
        closeTimeoutId = window.setTimeout(() => {
          setIsAutoBlinking(false);
          scheduleNextBlink();
        }, 180);
      }, delayMs);
    };

    scheduleNextBlink();

    return () => {
      if (blinkTimeoutId !== undefined) window.clearTimeout(blinkTimeoutId);
      if (closeTimeoutId !== undefined) window.clearTimeout(closeTimeoutId);
    };
  }, [action]);

  let defaultScale = 1;
  if (stage === 'baby') defaultScale = 0.94;
  else if (stage === 'kitten') defaultScale = 0.96;
  else if (stage === 'teen') defaultScale = 0.98;
  else if (stage === 'adult') defaultScale = 1.0;
  else if (stage === 'grown') defaultScale = 1.02;
  else if (stage === 'smart') defaultScale = 1.04;
  else if (stage === 'master') defaultScale = 1.06;
  else if (stage === 'cosmic') defaultScale = 1.08;

  const finalScale = scaleOverride ?? defaultScale;

  const { src: spriteSrc, animClass: spriteAnimClass } = getCharacterSpriteConfig(
    stage,
    action,
    category,
    isAutoBlinking
  );
  const isJumping = action === 'jump' || action === 'spin';
  const isMagic = stage === 'kitten' && action === 'magic';
  const charLabel =
    stage === 'baby'
      ? 'Малыш-котик'
      : stage === 'kitten'
      ? 'Основной котик'
      : stage === 'teen'
      ? 'Подросток-стиляга'
      : stage === 'adult'
      ? 'Кот-путешественник'
      : stage === 'grown'
      ? 'Взрослый кот'
      : stage === 'smart'
      ? 'Учёный профессор'
      : stage === 'master'
      ? 'Великий Магистр'
      : 'Космический Император';

  return (
    <div
      data-testid="kitten-illustrated-container"
      data-stage={stage}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      title={onClick ? 'Погладить котика 🐾' : undefined}
      onMouseDown={onClick ? (e) => e.preventDefault() : undefined}
      onClick={onClick}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      className={`relative select-none flex items-center justify-center w-56 h-56 sm:w-64 sm:h-64 ${
        onClick ? 'cursor-pointer group transition-transform active:scale-95' : ''
      }`}
      style={{ transform: `scale(${finalScale})` }}
    >
      {/* Soft elliptical shadow under the paws — animated strictly via transform & opacity */}
      <div
        data-testid="kitten-sprite-shadow"
        className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center justify-center pointer-events-none"
      >
        <div
          className={`w-36 h-4.5 rounded-full bg-amber-950/20 blur-[3px] ${
            isJumping
              ? 'kitten-shadow-jump'
              : isMagic
              ? 'opacity-35 scale-70'
              : 'opacity-80 scale-100'
          }`}
        />
      </div>

      {/* Illustrated Character Sprite — GPU-accelerated transform without conflicting CSS transitions */}
      <img
        data-testid="kitten-illustrated-sprite"
        data-stage={stage}
        data-action={action}
        data-blinking={isAutoBlinking ? 'true' : 'false'}
        src={spriteSrc}
        alt={charLabel}
        draggable={false}
        className={`relative z-10 w-full h-full object-contain select-none pointer-events-none drop-shadow-md ${spriteAnimClass} ${
          onClick ? 'group-hover:brightness-[1.03]' : ''
        }`}
      />

      {/* Floating pet reaction badge when child clicks/pets the cat */}
      {petReactionKey > 0 && (
        <div
          key={petReactionKey}
          data-testid="cat-pet-reaction-badge"
          className="absolute -top-3 left-1/2 -translate-x-1/2 z-30 px-3 py-1 rounded-full bg-white/95 border-2 border-amber-300 shadow-md text-xs font-black text-amber-900 whitespace-nowrap animate-reward-pop-in pointer-events-none select-none"
        >
          {petReactionText}
        </div>
      )}

      {/* Floating word emoji bubble when active */}
      {activeEmoji && (
        <div
          data-testid="cat-word-emoji-bubble"
          className={`absolute top-1 ${
            action === 'talk' || category === 'COMMUNICATION' ? 'left-1' : 'right-1'
          } z-20 w-12 h-12 rounded-full bg-white border-2 border-amber-300 shadow-md flex items-center justify-center text-2xl animate-reward-pop-in pointer-events-none select-none`}
        >
          {activeEmoji}
        </div>
      )}
    </div>
  );
};
