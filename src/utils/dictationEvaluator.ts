export interface DictationExpectedChar {
  char: string;
  status: 'correct' | 'wrong' | 'missing';
  typedChar?: string;
}

export interface DictationTypedChar {
  char: string;
  status: 'correct' | 'wrong' | 'extra';
  expectedChar?: string;
}

export interface DictationEvaluationResult {
  expectedWord: string;
  typedWord: string;
  accuracyPercent: number;
  isPerfect: boolean;
  isPassed: boolean;
  expectedChars: DictationExpectedChar[];
  typedChars: DictationTypedChar[];
  tips: string[];
  summary: string;
  /** Natural Russian phrase for the narrator & cat bubble (no XP, no percentages). */
  spokenFeedback: string;
}

function normalizeCharForDictation(ch: string): string {
  const upper = ch.toUpperCase();
  return upper === 'Ё' ? 'Е' : upper;
}

function cleanInputText(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').toUpperCase();
}

function russianOrdinalAccusativeFeminine(pos1Based: number): string {
  const map: Record<number, string> = {
    1: 'первую',
    2: 'вторую',
    3: 'третью',
    4: 'четвёртую',
    5: 'пятую',
    6: 'шестую',
    7: 'седьмую',
    8: 'восьмую',
    9: 'девятую',
    10: 'десятую',
    11: 'одиннадцатую',
    12: 'двенадцатую',
  };
  return map[pos1Based] || `${pos1Based}-ю`;
}

function capitalizeFirst(text: string): string {
  if (!text) return text;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const FREE_PERFECT_PRAISES = [
  'Молодец! Написал без единой ошибки!',
  'Отлично! Всё правильно!',
  'Супер! Идеально на слух!',
  'Умничка! Ни одной ошибки!',
  'Браво! Всё точно!',
  'Здорово! Безупречный диктант!',
  'Класс! Слово написано идеально!',
  'Умница! Точно в цель!',
  'Великолепно! Отличный слух!',
  'Потрясающе! Всё до последней буквы верно!',
  'Круто! Настоящий мастер диктанта!',
  'Замечательно! Чистая победа!',
];

// Mix of varied 1-word praises and null (straight to the point without praise prefix)
const FREE_HIGH_OPENERS: Array<string | null> = [
  'Отлично',
  'Молодец',
  null,
  'Умница',
  'Супер',
  null,
  'Здорово',
  'Класс',
  null,
  'Браво',
];

const FREE_MID_OPENERS: Array<string | null> = [
  'Хорошо',
  null,
  'Молодец',
  'Неплохо',
  null,
  'Здорово',
  'Умничка',
  null,
  'Стараешься',
  'Почти',
  null,
];

/**
 * Evaluates a child's free-form dictation attempt against the expected word or phrase.
 * Uses optimal Levenshtein alignment (DP backtrace) to highlight matched, wrong,
 * missing, and extra letters, calculate accuracy %, produce written tips, and build
 * natural spoken Russian feedback (no XP, no percentages).
 */
export function evaluateFreeDictation(
  expectedRaw: string,
  typedRaw: string,
  praiseVariantIndex?: number
): DictationEvaluationResult {
  const expectedWord = cleanInputText(expectedRaw);
  const typedWord = cleanInputText(typedRaw);

  const expArr = Array.from(expectedWord);
  const typArr = Array.from(typedWord);
  const n = expArr.length;
  const m = typArr.length;

  if (n === 0) {
    return {
      expectedWord: '',
      typedWord,
      accuracyPercent: 100,
      isPerfect: true,
      isPassed: true,
      expectedChars: [],
      typedChars: [],
      tips: [],
      summary: 'Отлично! 🎉',
      spokenFeedback: 'Отлично! Всё правильно!',
    };
  }

  if (m === 0) {
    return {
      expectedWord,
      typedWord: '',
      accuracyPercent: 0,
      isPerfect: false,
      isPassed: false,
      expectedChars: expArr.map((char) => ({
        char,
        status: char === ' ' ? 'correct' : 'missing',
      })),
      typedChars: [],
      tips: ['Послушай диктора ещё раз (Alt + 1) и напечатай слово или фразу!'],
      summary: 'Ты пока ничего не написал. Послушай котика и попробуй написать на слух! 🎧',
      spokenFeedback: 'Сначала напиши слово, которое услышал.',
    };
  }

  // DP edit distance table
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = 0; i <= n; i++) dp[i][0] = i;
  for (let j = 0; j <= m; j++) dp[0][j] = j;

  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const same = normalizeCharForDictation(expArr[i - 1]) === normalizeCharForDictation(typArr[j - 1]);
      const subCost = same ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j - 1] + subCost,
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1
      );
    }
  }

  const editDistance = dp[n][m];
  const maxLen = Math.max(n, m);
  const accuracyPercent =
    editDistance === 0 ? 100 : Math.max(0, Math.min(99, Math.round((1 - editDistance / maxLen) * 100)));
  const isPerfect = editDistance === 0;
  const isPassed = accuracyPercent >= 60;

  // Backtrace alignment operations
  type Op =
    | { kind: 'match'; expIdx: number; typIdx: number }
    | { kind: 'sub'; expIdx: number; typIdx: number }
    | { kind: 'del'; expIdx: number }
    | { kind: 'ins'; typIdx: number };

  const ops: Op[] = [];
  let i = n;
  let j = m;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0) {
      const same = normalizeCharForDictation(expArr[i - 1]) === normalizeCharForDictation(typArr[j - 1]);
      const subCost = same ? 0 : 1;
      if (dp[i][j] === dp[i - 1][j - 1] + subCost) {
        ops.push(same ? { kind: 'match', expIdx: i - 1, typIdx: j - 1 } : { kind: 'sub', expIdx: i - 1, typIdx: j - 1 });
        i--;
        j--;
        continue;
      }
    }
    if (i > 0 && dp[i][j] === dp[i - 1][j] + 1) {
      ops.push({ kind: 'del', expIdx: i - 1 });
      i--;
    } else {
      ops.push({ kind: 'ins', typIdx: j - 1 });
      j--;
    }
  }
  ops.reverse();

  const expectedChars: DictationExpectedChar[] = [];
  const typedChars: DictationTypedChar[] = [];
  const tips: string[] = [];
  const spokenClauses: string[] = [];

  for (const op of ops) {
    if (op.kind === 'match') {
      expectedChars.push({ char: expArr[op.expIdx], status: 'correct' });
      typedChars.push({ char: typArr[op.typIdx], status: 'correct' });
    } else if (op.kind === 'sub') {
      const expectedCh = expArr[op.expIdx];
      const typedCh = typArr[op.typIdx];
      expectedChars.push({ char: expectedCh, status: 'wrong', typedChar: typedCh });
      typedChars.push({ char: typedCh, status: 'wrong', expectedChar: expectedCh });

      if (tips.length < 4) {
        if (expectedCh === ' ') {
          tips.push(`На месте буквы «${typedCh}» нужен пробел между словами`);
        } else if (typedCh === ' ') {
          tips.push(`Вместо пробела нужна буква «${expectedCh}»`);
        } else {
          tips.push(`Вместо «${typedCh}» нужна буква «${expectedCh}» (${op.expIdx + 1}-й знак)`);
        }
      }

      if (spokenClauses.length < 3) {
        if (expectedCh === ' ') {
          spokenClauses.push(`вместо буквы ${typedCh} поставь пробел`);
        } else if (typedCh === ' ') {
          spokenClauses.push(`вместо пробела напиши букву ${expectedCh}`);
        } else if (op.expIdx === 0) {
          spokenClauses.push(`первую букву исправь на ${expectedCh}`);
        } else if (op.expIdx === n - 1 && n > 1) {
          spokenClauses.push(`последнюю букву исправь на ${expectedCh}`);
        } else {
          spokenClauses.push(`${russianOrdinalAccusativeFeminine(op.expIdx + 1)} букву исправь на ${expectedCh}`);
        }
      }
    } else if (op.kind === 'del') {
      const expectedCh = expArr[op.expIdx];
      expectedChars.push({ char: expectedCh, status: 'missing' });

      if (tips.length < 4) {
        if (expectedCh === ' ') {
          tips.push('Пропущен пробел между словами');
        } else if (op.expIdx === n - 1) {
          tips.push(`Пропущена буква «${expectedCh}» в конце`);
        } else if (op.expIdx === 0) {
          tips.push(`Пропущена первая буква «${expectedCh}»`);
        } else {
          tips.push(`Пропущена буква «${expectedCh}» (${op.expIdx + 1}-я позиция)`);
        }
      }

      if (spokenClauses.length < 3) {
        if (expectedCh === ' ') {
          spokenClauses.push('добавь пробел между словами');
        } else if (op.expIdx === 0) {
          spokenClauses.push(`добавь первую букву ${expectedCh}`);
        } else if (op.expIdx === n - 1 && n > 1) {
          spokenClauses.push(`добавь последнюю букву ${expectedCh}`);
        } else {
          spokenClauses.push(`добавь ${russianOrdinalAccusativeFeminine(op.expIdx + 1)} букву ${expectedCh}`);
        }
      }
    } else {
      const typedCh = typArr[op.typIdx];
      typedChars.push({ char: typedCh, status: 'extra' });

      if (tips.length < 4) {
        if (typedCh === ' ') {
          tips.push('Лишний пробел — его нужно убрать');
        } else {
          tips.push(`Лишняя буква «${typedCh}» — её нужно убрать`);
        }
      }

      if (spokenClauses.length < 3) {
        if (typedCh === ' ') {
          spokenClauses.push('убери лишний пробел');
        } else {
          spokenClauses.push(`убери лишнюю букву ${typedCh}`);
        }
      }
    }
  }

  let summary: string;
  if (isPerfect) {
    summary = `Идеально! 100% — ты записал на слух без единой ошибки! 🎉`;
  } else if (accuracyPercent >= 85) {
    summary = `Отлично! Попадание ${accuracyPercent}% — почти без ошибок, посмотри мелкие правки 🌟`;
  } else if (accuracyPercent >= 60) {
    summary = `Хорошо! Попадание ${accuracyPercent}% — посмотри выделенные буквы и попробуй улучшить 💪`;
  } else {
    summary = `Попадание ${accuracyPercent}%. Послушай фразу ещё раз, посмотри подсказки и попробуй снова! 🎧`;
  }

  // Natural Russian spoken feedback: NEVER mentions XP or percentages!
  // Varies between short 1-word praises and direct matter-of-fact corrections when accuracyPercent >= 60.
  let spokenFeedback: string;
  if (isPerfect) {
    const idx =
      praiseVariantIndex !== undefined
        ? Math.abs(praiseVariantIndex) % FREE_PERFECT_PRAISES.length
        : Math.floor(Math.random() * FREE_PERFECT_PRAISES.length);
    spokenFeedback = FREE_PERFECT_PRAISES[idx];
  } else if (accuracyPercent < 30 && editDistance > 3) {
    const retryVariants = [
      'Послушай слово ещё раз и попробуй написать снова.',
      'Давай послушаем ещё разок и напишем заново.',
      'Ничего страшного, послушай ещё раз и попробуй снова.',
    ];
    const rIdx =
      praiseVariantIndex !== undefined
        ? Math.abs(praiseVariantIndex) % retryVariants.length
        : Math.floor(Math.random() * retryVariants.length);
    spokenFeedback = retryVariants[rIdx];
  } else {
    const fixesJoined = spokenClauses.join(', ');
    if (accuracyPercent >= 85) {
      const idx =
        praiseVariantIndex !== undefined
          ? Math.abs(praiseVariantIndex) % FREE_HIGH_OPENERS.length
          : Math.floor(Math.random() * FREE_HIGH_OPENERS.length);
      const opener = FREE_HIGH_OPENERS[idx];
      spokenFeedback = opener ? `${opener}, ${fixesJoined}.` : `${capitalizeFirst(fixesJoined)}.`;
    } else if (accuracyPercent >= 60) {
      const idx =
        praiseVariantIndex !== undefined
          ? Math.abs(praiseVariantIndex) % FREE_MID_OPENERS.length
          : Math.floor(Math.random() * FREE_MID_OPENERS.length);
      const opener = FREE_MID_OPENERS[idx];
      spokenFeedback = opener ? `${opener}, ${fixesJoined}.` : `${capitalizeFirst(fixesJoined)}.`;
    } else {
      spokenFeedback = `${capitalizeFirst(fixesJoined)}.`;
    }
  }

  return {
    expectedWord,
    typedWord,
    accuracyPercent,
    isPerfect,
    isPassed,
    expectedChars,
    typedChars,
    tips,
    summary,
    spokenFeedback,
  };
}

/**
 * Generates warm, varied, hint-aware Russian praise for Guided Blind Dictation (no XP, no percentages).
 */
export function buildGuidedDictationPraise(params: {
  hintsUsed: number;
  hadErrors: boolean;
  variantIndex?: number;
}): string {
  const pick = (list: string[]) => {
    const idx =
      params.variantIndex !== undefined
        ? Math.abs(params.variantIndex) % list.length
        : Math.floor(Math.random() * list.length);
    return list[idx];
  };

  if (params.hintsUsed === 0 && !params.hadErrors) {
    return pick([
      'Молодец! Написал без подсказок!',
      'Супер! Без подсказок и без ошибок!',
      'Умничка! Отличный слух — ни одной подсказки!',
      'Браво! Чистый диктант без подсказок!',
      'Отлично! Справился полностью сам!',
      'Здорово! Ни одной ошибки и ни одной подсказки!',
      'Класс! Ты отлично слышишь каждую букву!',
      'Круто! Безупречно и полностью сам!',
    ]);
  }
  if (params.hintsUsed === 0) {
    return pick([
      'Молодец! Справился сам, без подсказок!',
      'Хорошо! Написал без подсказок!',
      'Умница! Получилось без подсказок!',
      'Здорово! Догадался сам, без единой подсказки!',
      'Отлично! Подсказки даже не понадобились!',
    ]);
  }
  if (params.hintsUsed === 1) {
    return pick([
      'Молодец! Использовал только 1 подсказку!',
      'Хорошо! Всего 1 подсказка — так держать!',
      'Умничка! Почти сам, только 1 подсказка!',
      'Здорово! Лишь 1 подсказка — отличный результат!',
      'Отлично! Почти всё написал сам, всего 1 подсказка!',
    ]);
  }
  if (params.hintsUsed === 2) {
    return pick([
      'Хорошо! Использовал только 2 подсказки!',
      'Молодец! Всего 2 подсказки — отличный результат!',
      'Умница! Только 2 подсказки — с каждым разом всё лучше!',
      'Здорово! Всего 2 подсказки понадобилось!',
    ]);
  }
  return pick([
    'Молодец, что дописал слово до конца!',
    'Хорошая тренировка! Дальше будет ещё легче!',
    'Умница! Не сдался и закончил слово!',
    'Отличная практика! С каждым словом всё увереннее!',
  ]);
}

/**
 * Calculates higher XP rewards for dictation modes since writing by ear is harder
 * than copying visible words.
 */
export function calculateDictationXpReward(params: {
  mode: 'dictation_guided' | 'dictation_free';
  wordLength: number;
  accuracyPercent: number;
  hintsUsed?: number;
  hadErrors?: boolean;
}): number {
  const lengthBonus = Math.max(0, (params.wordLength - 3) * 8);
  const base = 26 + lengthBonus;

  if (params.mode === 'dictation_guided') {
    const cleanBonus = !params.hadErrors && (params.hintsUsed || 0) === 0 ? 14 : 0;
    const hintPenalty = Math.min(10, (params.hintsUsed || 0) * 3);
    return Math.max(28, Math.round(base * 1.45) + cleanBonus - hintPenalty);
  }

  // Free dictation: highest reward for 100% accuracy, scaled fairly by accuracy
  if (params.accuracyPercent >= 100) {
    return Math.max(45, Math.round(base * 1.85));
  }
  if (params.accuracyPercent >= 80) {
    return Math.max(32, Math.round(base * 1.45));
  }
  if (params.accuracyPercent >= 60) {
    return Math.max(22, Math.round(base * 1.1));
  }
  return params.accuracyPercent >= 30 ? 10 : 0;
}
