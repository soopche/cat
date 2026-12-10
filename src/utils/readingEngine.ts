import { ReadingLanguage } from '../data/readingData';
import { stripEmojis } from './soundAndEffects';

export type WordEvaluationStatus = 'correct' | 'close' | 'retry';

export interface CharMatchItem {
  char: string;
  matched: boolean;
}

export interface WordEvaluationResult {
  status: WordEvaluationStatus;
  score: number;
  heard: string;
  feedback: string;
  charMatches: CharMatchItem[];
}

export interface KaraokeWordStep {
  index: number;
  word: string;
  status: 'matched' | 'skipped';
  score: number;
}

export interface KaraokeProgressMatch {
  nextIndex: number;
  steps: KaraokeWordStep[];
  lastHeardWords: string[];
  consumedTokenCount: number;
}

export interface StoryToken {
  index: number;
  display: string;
  clean: string;
}

export function getSpeechLocale(lang: ReadingLanguage): string {
  return lang === 'en' ? 'en-US' : 'ru-RU';
}

export function normalizeReadingWord(raw: string, lang: ReadingLanguage): string {
  let cleaned = (raw || '').toLowerCase().trim();
  if (lang === 'ru') {
    cleaned = cleaned.replace(/ё/g, 'е');
    cleaned = cleaned.replace(/[^а-яa-z0-9\s]/g, '');
  } else {
    cleaned = cleaned.replace(/[^a-zа-я0-9\s]/g, '');
  }
  return cleaned.replace(/\s+/g, ' ').trim();
}

export function stripSpaces(raw: string, lang: ReadingLanguage): string {
  return normalizeReadingWord(raw, lang).replace(/\s+/g, '');
}

export function sanitizeCustomReadingText(raw: string): string {
  return (raw || '')
    .replace(/\r\n/g, ' ')
    .replace(/\n/g, ' ')
    .replace(/\u00A0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 3000);
}

const RU_VOWEL_GROUPS: Array<[string, string]> = [
  ['о', 'а'],
  ['е', 'и'],
  ['е', 'я'],
  ['и', 'ы'],
  ['у', 'ю'],
];

const RU_CONSONANT_PAIRS: Array<[string, string]> = [
  ['б', 'п'],
  ['в', 'ф'],
  ['г', 'к'],
  ['д', 'т'],
  ['ж', 'ш'],
  ['з', 'с'],
  ['щ', 'ш'],
  ['ч', 'щ'],
];

const EN_PHONETIC_PAIRS: Array<[string, string]> = [
  ['c', 'k'],
  ['c', 's'],
  ['s', 'z'],
  ['v', 'w'],
  ['e', 'i'],
  ['a', 'e'],
  ['o', 'u'],
  ['f', 'v'],
  ['d', 't'],
  ['b', 'p'],
  ['g', 'k'],
];

export function areCharsPhoneticallyClose(
  a: string,
  b: string,
  lang: ReadingLanguage,
  isWordEnd: boolean = false
): boolean {
  if (a === b) return true;
  const pairs = lang === 'ru' ? [...RU_VOWEL_GROUPS, ...RU_CONSONANT_PAIRS] : EN_PHONETIC_PAIRS;
  for (const [p1, p2] of pairs) {
    if ((a === p1 && b === p2) || (a === p2 && b === p1)) {
      return true;
    }
  }
  if (lang === 'ru' && isWordEnd && (a === 'ь' || b === 'ь')) {
    return true;
  }
  return false;
}

/**
 * Computes weighted phonetic Levenshtein similarity score (0..100).
 * Soft phonetic substitutions (unstressed vowels, voiced/unvoiced consonant pairs)
 * incur a small penalty (0.20 - 0.30) instead of a full substitution cost (1.0).
 */
export function computePhoneticSimilarity(
  expectedRaw: string,
  candidateRaw: string,
  lang: ReadingLanguage
): number {
  const expected = stripSpaces(expectedRaw, lang);
  const candidate = stripSpaces(candidateRaw, lang);

  if (!expected && !candidate) return 100;
  if (!expected || !candidate) return 0;
  if (expected === candidate) return 100;

  const expSmooth =
    lang === 'ru'
      ? expected.replace(/ь/g, '')
      : expected.replace(/e$/, '');
  const candSmooth =
    lang === 'ru'
      ? candidate.replace(/ь/g, '')
      : candidate.replace(/e$/, '');

  if (expSmooth.length >= 2 && expSmooth === candSmooth) {
    return 97;
  }

  const n = expected.length;
  const m = candidate.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));

  for (let i = 0; i <= n; i++) dp[i][0] = i;
  for (let j = 0; j <= m; j++) dp[0][j] = j;

  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const ca = expected[i - 1];
      const cb = candidate[j - 1];
      const isEnd = i === n || j === m;

      let subCost = 1;
      if (ca === cb) {
        subCost = 0;
      } else if (areCharsPhoneticallyClose(ca, cb, lang, isEnd)) {
        subCost = isEnd ? 0.2 : 0.3;
      }

      const delCost =
        (lang === 'ru' && ca === 'ь') || (lang === 'en' && ca === 'e' && i === n)
          ? 0.2
          : i > 1 && expected[i - 1] === expected[i - 2]
          ? 0.25
          : 1;

      const insCost =
        (lang === 'ru' && cb === 'ь') || (lang === 'en' && cb === 'e' && j === m)
          ? 0.2
          : j > 1 && candidate[j - 1] === candidate[j - 2]
          ? 0.25
          : 1;

      dp[i][j] = Math.min(
        dp[i - 1][j] + delCost,
        dp[i][j - 1] + insCost,
        dp[i - 1][j - 1] + subCost
      );
    }
  }

  const distance = dp[n][m];
  const maxLen = Math.max(n, m);
  const rawRatio = Math.max(0, 1 - distance / maxLen);
  return Math.round(rawRatio * 100);
}

/**
 * Aligns characters of expectedWord against bestHeard to mark each character
 * as matched (true) or missed (false) for visual green/orange per-letter feedback.
 */
export function buildCharMatches(
  expectedWord: string,
  heardWord: string,
  lang: ReadingLanguage
): CharMatchItem[] {
  const displayChars = Array.from(expectedWord.trim());
  const normHeard = stripSpaces(heardWord, lang);

  if (!normHeard) {
    return displayChars.map((char) => ({ char, matched: char === ' ' || char === '-' }));
  }

  const letterIndices: number[] = [];
  const normExpectedChars: string[] = [];
  displayChars.forEach((ch, idx) => {
    if (ch === ' ' || ch === '-') return;
    letterIndices.push(idx);
    normExpectedChars.push(normalizeReadingWord(ch, lang) || ch.toLowerCase());
  });

  const n = normExpectedChars.length;
  const m = normHeard.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));

  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const ca = normExpectedChars[i - 1];
      const cb = normHeard[j - 1];
      const isEnd = i === n || j === m;
      if (ca === cb || areCharsPhoneticallyClose(ca, cb, lang, isEnd)) {
        dp[i][j] = dp[i - 1][j - 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);
      }
    }
  }

  const matchedLetterSet = new Set<number>();
  let i = n;
  let j = m;
  while (i > 0 && j > 0) {
    const ca = normExpectedChars[i - 1];
    const cb = normHeard[j - 1];
    const isEnd = i === n || j === m;
    if (ca === cb || areCharsPhoneticallyClose(ca, cb, lang, isEnd)) {
      matchedLetterSet.add(letterIndices[i - 1]);
      i--;
      j--;
    } else if (dp[i - 1][j] >= dp[i][j - 1]) {
      i--;
    } else {
      j--;
    }
  }

  return displayChars.map((char, idx) => ({
    char,
    matched: char === ' ' || char === '-' || matchedLetterSet.has(idx),
  }));
}

function buildKindRussianFeedback(
  expectedWord: string,
  syllablesHint: string,
  bestHeard: string,
  score: number,
  status: WordEvaluationStatus,
  charMatches: CharMatchItem[],
  lang: ReadingLanguage
): string {
  const upperExpected = expectedWord.toUpperCase();
  const displaySyllables = (syllablesHint || upperExpected).toUpperCase();

  if (status === 'correct') {
    if (score === 100) {
      return `Умница! Слово «${upperExpected}» прочитано чётко и абсолютно правильно! 🎉`;
    }
    return `Молодец! Котик отлично расслышал слово «${upperExpected}»! 🌟`;
  }

  if (!bestHeard) {
    return `Котик не успел расслышать голос. Нажми на микрофон и громко прочитай: ${displaySyllables}!`;
  }

  const lettersOnly = charMatches.filter((c) => c.char !== ' ' && c.char !== '-');
  const totalLetters = lettersOnly.length;
  const firstMatched = lettersOnly[0]?.matched ?? false;
  const lastMatched = lettersOnly[totalLetters - 1]?.matched ?? false;
  const prefixMatchedCount = (() => {
    let count = 0;
    for (const item of lettersOnly) {
      if (item.matched) count++;
      else break;
    }
    return count;
  })();

  if (totalLetters >= 4 && prefixMatchedCount >= Math.ceil(totalLetters * 0.45) && !lastMatched) {
    const missingEnding = lettersOnly
      .slice(prefixMatchedCount)
      .map((c) => c.char.toLowerCase())
      .join('');
    return `Почти! Послышалось «${bestHeard}», а в конце спряталось «-${missingEnding}». Попробуй по слогам: ${displaySyllables}!`;
  }

  if (totalLetters >= 3 && !firstMatched && lastMatched && score >= 50) {
    const firstChar = lettersOnly[0]?.char.toUpperCase() || '';
    return `Очень близко! Послышалось «${bestHeard}» — обрати внимание на первую букву «${firstChar}». Попробуй по слогам: ${displaySyllables}!`;
  }

  if (totalLetters >= 4 && firstMatched && lastMatched && score >= 55) {
    return `Почти получилось! Послышалось «${bestHeard}», но в середине потерялся звук. Прочитай плавно по слогам: ${displaySyllables}!`;
  }

  if (status === 'close') {
    return `Хорошая попытка! Котику послышалось «${bestHeard}». Давай прочитаем чётко по слогам: ${displaySyllables}!`;
  }

  const listenAdvice =
    lang === 'en'
      ? 'Нажми «Послушать слово», чтобы услышать английское произношение, и повтори'
      : 'Нажми «Послушать слово» и попробуй прочитать по слогам';
  return `Послышалось «${bestHeard}», а на карточке «${upperExpected}». ${listenAdvice}: ${displaySyllables}!`;
}

const RU_NUMBER_WORDS_MAP: Record<number, string> = {
  0: 'ноль',
  1: 'один',
  2: 'два',
  3: 'три',
  4: 'четыре',
  5: 'пять',
  6: 'шесть',
  7: 'семь',
  8: 'восемь',
  9: 'девять',
  10: 'десять',
  11: 'одиннадцать',
  12: 'двенадцать',
  13: 'тринадцать',
  14: 'четырнадцать',
  15: 'пятнадцать',
  16: 'шестнадцать',
  17: 'семнадцать',
  18: 'восемнадцать',
  19: 'девятнадцать',
  20: 'двадцать',
  30: 'тридцать',
  40: 'сорок',
  50: 'пятьдесят',
  60: 'шестьдесят',
  70: 'семьдесят',
  80: 'восемьдесят',
  90: 'девяносто',
  100: 'сто',
};

const EN_NUMBER_WORDS_MAP: Record<number, string> = {
  0: 'zero',
  1: 'one',
  2: 'two',
  3: 'three',
  4: 'four',
  5: 'five',
  6: 'six',
  7: 'seven',
  8: 'eight',
  9: 'nine',
  10: 'ten',
  11: 'eleven',
  12: 'twelve',
  13: 'thirteen',
  14: 'fourteen',
  15: 'fifteen',
  16: 'sixteen',
  17: 'seventeen',
  18: 'eighteen',
  19: 'nineteen',
  20: 'twenty',
  30: 'thirty',
  40: 'forty',
  50: 'fifty',
  60: 'sixty',
  70: 'seventy',
  80: 'eighty',
  90: 'ninety',
  100: 'one hundred',
};

export function integerToSpokenWords(n: number, lang: ReadingLanguage): string | null {
  if (!Number.isInteger(n) || n < 0 || n > 100) return null;
  const map = lang === 'en' ? EN_NUMBER_WORDS_MAP : RU_NUMBER_WORDS_MAP;
  if (map[n]) return map[n];
  const tens = Math.floor(n / 10) * 10;
  const ones = n % 10;
  if (map[tens] && map[ones]) {
    return `${map[tens]} ${map[ones]}`;
  }
  return null;
}

function expandTranscriptWithNumbers(rawTranscript: string, lang: ReadingLanguage): string[] {
  const results = [rawTranscript];
  if (/\d+/.test(rawTranscript)) {
    const replacedWithWords = rawTranscript.replace(/\d+/g, (match) => {
      const parsed = Number.parseInt(match, 10);
      const word = integerToSpokenWords(parsed, lang);
      return word || match;
    });
    if (replacedWithWords !== rawTranscript) {
      results.push(replacedWithWords);
    }
    if (lang === 'ru') {
      if (/\b1\b/.test(rawTranscript)) {
        results.push(rawTranscript.replace(/\b1\b/g, 'одна'));
        results.push(rawTranscript.replace(/\b1\b/g, 'раз'));
      }
      if (/\b2\b/.test(rawTranscript)) {
        results.push(rawTranscript.replace(/\b2\b/g, 'две'));
      }
    }
  }
  return results;
}

/**
 * Evaluates a spoken word against expectedWord using all recognition alternatives,
 * syllable concatenation ("ко ро ва" -> "корова"), digit-to-word expansion ("14" -> "четырнадцать"),
 * and sub-phrase tokens.
 */
export function evaluateSpokenWord(
  expectedWord: string,
  transcripts: string[],
  lang: ReadingLanguage,
  expectedSyllables?: string
): WordEvaluationResult {
  const cleanExpected = stripSpaces(expectedWord, lang);
  const candidates: Array<{ raw: string; normalized: string }> = [];

  const expandedTranscripts: string[] = [];
  for (const rawTranscript of transcripts) {
    if (!rawTranscript || !rawTranscript.trim()) continue;
    for (const variant of expandTranscriptWithNumbers(rawTranscript, lang)) {
      if (!expandedTranscripts.includes(variant)) {
        expandedTranscripts.push(variant);
      }
    }
  }

  for (const rawTranscript of expandedTranscripts) {
    const normFull = normalizeReadingWord(rawTranscript, lang);
    if (!normFull) continue;

    candidates.push({ raw: normFull, normalized: stripSpaces(normFull, lang) });

    const tokens = normFull.split(' ').filter(Boolean);
    if (tokens.length > 1) {
      candidates.push({
        raw: tokens.join(' '),
        normalized: tokens.join(''),
      });

      for (let start = 0; start < tokens.length; start++) {
        let acc = '';
        for (let end = start; end < Math.min(tokens.length, start + 5); end++) {
          acc += tokens[end];
          candidates.push({
            raw: tokens.slice(start, end + 1).join(' '),
            normalized: acc,
          });
        }
      }
    }
  }

  if (candidates.length === 0) {
    const emptyMatches = buildCharMatches(expectedWord, '', lang);
    return {
      status: 'retry',
      score: 0,
      heard: '',
      feedback: buildKindRussianFeedback(
        expectedWord,
        expectedSyllables || expectedWord,
        '',
        0,
        'retry',
        emptyMatches,
        lang
      ),
      charMatches: emptyMatches,
    };
  }

  let bestScore = -1;
  let bestCandidate = candidates[0];

  for (const cand of candidates) {
    const score = computePhoneticSimilarity(cleanExpected, cand.normalized, lang);
    if (score > bestScore) {
      bestScore = score;
      bestCandidate = cand;
    }
  }

  const finalScore = Math.max(0, Math.min(100, bestScore));
  const status: WordEvaluationStatus =
    finalScore >= 85 ? 'correct' : finalScore >= 60 ? 'close' : 'retry';

  const charMatches = buildCharMatches(expectedWord, bestCandidate.normalized, lang);
  const feedback = buildKindRussianFeedback(
    expectedWord,
    expectedSyllables || expectedWord,
    bestCandidate.raw,
    finalScore,
    status,
    charMatches,
    lang
  );

  return {
    status,
    score: finalScore,
    heard: bestCandidate.raw,
    feedback,
    charMatches,
  };
}

/**
 * Splits a story text into tokens preserving display punctuation while storing
 * a clean word for speech matching.
 */
export function tokenizeStoryWords(text: string): StoryToken[] {
  const rawTokens = sanitizeCustomReadingText(text)
    .split(/\s+/)
    .filter(Boolean);

  const result: StoryToken[] = [];
  rawTokens.forEach((raw) => {
    const clean = raw
      .toLowerCase()
      .replace(/ё/g, 'е')
      .replace(/[^а-яa-z0-9]/g, '');
    if (!clean) {
      if (result.length > 0) {
        result[result.length - 1].display += ` ${raw}`;
      }
      return;
    }
    result.push({
      index: result.length,
      display: raw,
      clean,
    });
  });

  return result;
}

function getWordMatchThreshold(targetWord: string): number {
  return targetWord.length <= 2 ? 85 : 72;
}

function scoreSpokenTokenAgainstTarget(
  targetWord: string,
  token: string,
  nextToken: string,
  lang: ReadingLanguage
): { matched: boolean; score: number; usedTwoTokens: boolean } {
  const cleanTarget = stripSpaces(targetWord, lang);
  if (!cleanTarget || !token) {
    return { matched: false, score: 0, usedTwoTokens: false };
  }
  const threshold = getWordMatchThreshold(cleanTarget);
  const singleScore = computePhoneticSimilarity(cleanTarget, token, lang);

  // Only attempt 2-token syllable join if single token wasn't already a strong match
  // and combined length is comparable to target word length
  let joinedScore = 0;
  if (nextToken && token.length + nextToken.length <= cleanTarget.length + 3) {
    joinedScore = computePhoneticSimilarity(cleanTarget, token + nextToken, lang);
  }

  if (singleScore >= threshold && singleScore >= joinedScore) {
    return { matched: true, score: singleScore, usedTwoTokens: false };
  }
  if (joinedScore >= threshold) {
    return { matched: true, score: joinedScore, usedTwoTokens: true };
  }
  return { matched: false, score: Math.max(singleScore, joinedScore), usedTwoTokens: false };
}

/**
 * Matches a stream of newly spoken words against expectedWords starting from currentIndex.
 *
 * Strict Anti-Skip Rules (identical for RU and EN):
 * 1. One-time consumption: each spoken token that closes an expected word is consumed once
 *    and never re-evaluated against subsequent expected words.
 * 2. Current word (`expectedWords[pointer]`): matched immediately when a new token has
 *    similarity >= 72% (85% for 1-2 char words).
 * 3. No single-word lookahead jumps: NEVER skip `expectedWords[pointer]` just because a single
 *    spoken word matches `expectedWords[pointer + 1]` or `expectedWords[pointer + 2]`.
 * 4. Confirmed bigram skip: skipping 1 word (`expectedWords[pointer]`) is allowed ONLY when
 *    two consecutive new spoken tokens match `expectedWords[pointer + 1]` AND `expectedWords[pointer + 2]`.
 * 5. Last word edge case (`pointer === expectedWords.length - 2`): allowed only if the new token
 *    matches the final word AND does NOT match the just-read word `expectedWords[pointer - 1]`.
 */
export function matchKaraokeProgress(
  expectedWords: string[],
  currentIndex: number,
  spokenInput: string | string[],
  lang: ReadingLanguage
): KaraokeProgressMatch {
  const spokenTokens: string[] = Array.isArray(spokenInput)
    ? spokenInput
        .map((w) => normalizeReadingWord(w, lang))
        .join(' ')
        .split(' ')
        .filter(Boolean)
    : normalizeReadingWord(spokenInput, lang)
        .split(' ')
        .filter(Boolean);

  const lastHeardWords = spokenTokens.slice(-5);

  if (currentIndex >= expectedWords.length || spokenTokens.length === 0) {
    return {
      nextIndex: currentIndex,
      steps: [],
      lastHeardWords,
      consumedTokenCount: 0,
    };
  }

  const steps: KaraokeWordStep[] = [];
  let pointer = currentIndex;
  let tokenIdx = 0;
  let consumedTokenCount = 0;

  while (tokenIdx < spokenTokens.length && pointer < expectedWords.length) {
    const token = spokenTokens[tokenIdx];
    const nextToken = tokenIdx + 1 < spokenTokens.length ? spokenTokens[tokenIdx + 1] : '';

    // 1. Check current expected word (offset = 0)
    const currentTarget = expectedWords[pointer];
    const currentCheck = scoreSpokenTokenAgainstTarget(currentTarget, token, nextToken, lang);

    if (currentCheck.matched) {
      steps.push({
        index: pointer,
        word: currentTarget,
        status: 'matched',
        score: currentCheck.score,
      });
      pointer += 1;
      tokenIdx += currentCheck.usedTwoTokens ? 2 : 1;
      consumedTokenCount = tokenIdx;
      continue;
    }

    // 2. Confirmed Bigram Skip: skipping 1 word (`expectedWords[pointer]`) requires TWO consecutive
    // new spoken tokens matching `expectedWords[pointer + 1]` AND `expectedWords[pointer + 2]`
    if (pointer + 2 < expectedWords.length && tokenIdx + 1 < spokenTokens.length) {
      const targetPlus1 = expectedWords[pointer + 1];
      const targetPlus2 = expectedWords[pointer + 2];

      const check1 = scoreSpokenTokenAgainstTarget(targetPlus1, token, '', lang);
      const secondToken = spokenTokens[tokenIdx + 1];
      const thirdToken = tokenIdx + 2 < spokenTokens.length ? spokenTokens[tokenIdx + 2] : '';
      const check2 = scoreSpokenTokenAgainstTarget(targetPlus2, secondToken, thirdToken, lang);

      if (check1.matched && check2.matched) {
        steps.push({
          index: pointer,
          word: expectedWords[pointer],
          status: 'skipped',
          score: 0,
        });
        steps.push({
          index: pointer + 1,
          word: targetPlus1,
          status: 'matched',
          score: check1.score,
        });
        steps.push({
          index: pointer + 2,
          word: targetPlus2,
          status: 'matched',
          score: check2.score,
        });
        pointer += 3;
        tokenIdx += 1 + (check2.usedTwoTokens ? 2 : 1);
        consumedTokenCount = tokenIdx;
        continue;
      }
    }

    // 3. Last word of the story (`pointer === expectedWords.length - 2`), where a 2-word forward
    // bigram is impossible: allow advancing to the final word ONLY if the token matches the final
    // word AND does NOT match the just-read previous word `expectedWords[pointer - 1]`.
    if (pointer === expectedWords.length - 2) {
      const finalTarget = expectedWords[pointer + 1];
      const finalCheck = scoreSpokenTokenAgainstTarget(finalTarget, token, nextToken, lang);
      if (finalCheck.matched) {
        const prevReadWord = pointer > 0 ? expectedWords[pointer - 1] : '';
        const prevCheck = prevReadWord
          ? scoreSpokenTokenAgainstTarget(prevReadWord, token, '', lang)
          : { matched: false };

        if (!prevCheck.matched) {
          steps.push({
            index: pointer,
            word: expectedWords[pointer],
            status: 'skipped',
            score: 0,
          });
          steps.push({
            index: pointer + 1,
            word: finalTarget,
            status: 'matched',
            score: finalCheck.score,
          });
          pointer += 2;
          tokenIdx += finalCheck.usedTwoTokens ? 2 : 1;
          consumedTokenCount = tokenIdx;
          continue;
        }
      }
    }

    // Otherwise, do NOT skip the current word—calmly wait and inspect the next spoken token
    tokenIdx += 1;
  }

  return {
    nextIndex: pointer,
    steps,
    lastHeardWords,
    consumedTokenCount,
  };
}

// --- Bilingual Web Speech Synthesis Wrapper ---

export function cancelReadingSpeech(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

export function speakReadingText(
  text: string,
  lang: ReadingLanguage,
  onEnd?: () => void
): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    if (onEnd) onEnd();
    return;
  }

  cancelReadingSpeech();

  const cleaned = stripEmojis(text || '')
    .replace(/-/g, '')
    .replace(/[«»„“”"]/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  if (!cleaned) {
    if (onEnd) onEnd();
    return;
  }

  const locale = getSpeechLocale(lang);
  const langPrefix = lang === 'en' ? 'en' : 'ru';

  const utterance = new SpeechSynthesisUtterance(cleaned);
  utterance.lang = locale;
  utterance.rate = lang === 'en' ? 0.88 : 0.94;
  utterance.pitch = 1.05;

  try {
    const voices = window.speechSynthesis.getVoices();
    const preferredVoice =
      voices.find((v) => v.lang.toLowerCase().startsWith(langPrefix) && v.name.includes('Google')) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(langPrefix));
    if (preferredVoice) {
      utterance.voice = preferredVoice;
    }
  } catch {
    // ignore voice enumeration errors
  }

  if (onEnd) {
    utterance.onend = () => onEnd();
    utterance.onerror = () => onEnd();
  }

  window.speechSynthesis.speak(utterance);
}

// --- Web Speech Recognition Wrapper with One-Time Token Consumption Cursor ---

interface BrowserSpeechRecognitionAlternative {
  transcript: string;
  confidence: number;
}

interface BrowserSpeechRecognitionResult {
  isFinal: boolean;
  length: number;
  [index: number]: BrowserSpeechRecognitionAlternative;
}

interface BrowserSpeechRecognitionResultList {
  length: number;
  [index: number]: BrowserSpeechRecognitionResult;
}

interface BrowserSpeechRecognitionEvent {
  resultIndex: number;
  results: BrowserSpeechRecognitionResultList;
}

interface BrowserSpeechRecognitionErrorEvent {
  error: string;
  message?: string;
}

interface BrowserSpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((event: BrowserSpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => BrowserSpeechRecognitionInstance;

function getSpeechRecognitionConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

export function isSpeechRecognitionSupported(): boolean {
  return getSpeechRecognitionConstructor() !== null;
}

export function mapSpeechErrorToMessage(errorCode: string): string {
  switch (errorCode) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Доступ к микрофону запрещён браузером. Разрешите доступ к микрофону в адресной строке или используйте кнопку «Прочитал(а) вслух».';
    case 'no-speech':
      return 'Котик ничего не услышал. Попробуй сказать слово чуть громче и ближе к микрофону!';
    case 'audio-capture':
      return 'Микрофон не найден. Проверьте, подключён ли микрофон к устройству.';
    case 'network':
      return 'Для распознавания речи браузеру нужен интернет. Проверьте соединение или используйте кнопку проверки с родителем.';
    default:
      return 'Не удалось распознать голос. Попробуй нажать на микрофон ещё раз!';
  }
}

export interface SpeechRecognitionSessionCallbacks {
  lang: ReadingLanguage;
  continuous?: boolean;
  onStart?: () => void;
  onInterim?: (transcripts: string[], latestChunk: string) => void;
  onFinal?: (transcripts: string[], latestChunk: string) => void;
  /**
   * Incremental token stream callback for Karaoke mode:
   * passes only unconsumed tokens for each recognition result index, and accepts
   * the number of tokens consumed (or 'all' to mark the current result snapshot consumed)
   * so already-matched words never echo against subsequent expected words.
   */
  onKaraokeTokens?: (
    unconsumedTokens: string[],
    isFinalResult: boolean
  ) => number | 'all';
  onError?: (friendlyMessage: string, rawCode: string) => void;
  onEnd?: () => void;
}

export interface SpeechRecognitionController {
  start: () => void;
  stop: () => void;
  abort: () => void;
  isActive: () => boolean;
  consumeCurrentTranscriptTail: () => void;
}

export function createSpeechRecognitionSession(
  callbacks: SpeechRecognitionSessionCallbacks
): SpeechRecognitionController {
  let instance: BrowserSpeechRecognitionInstance | null = null;
  let active = false;
  let intentionalStop = false;

  // Tracks how many tokens of each resultIndex have already been consumed
  const consumedCountByResultIndex = new Map<number, number>();
  // Tracks the latest token length seen for each resultIndex so manual advances can flush the tail
  const latestTokenLengthByResultIndex = new Map<number, number>();

  const cleanupInstance = () => {
    if (!instance) return;
    instance.onstart = null;
    instance.onresult = null;
    instance.onerror = null;
    instance.onend = null;
    instance = null;
  };

  const consumeCurrentTranscriptTail = () => {
    for (const [resIdx, len] of latestTokenLengthByResultIndex.entries()) {
      consumedCountByResultIndex.set(resIdx, len);
    }
  };

  const abort = () => {
    intentionalStop = true;
    active = false;
    if (instance) {
      try {
        instance.abort();
      } catch {
        // ignore
      }
      cleanupInstance();
    }
  };

  const stop = () => {
    intentionalStop = true;
    active = false;
    if (instance) {
      try {
        instance.stop();
      } catch {
        // ignore
      }
    }
  };

  const start = () => {
    const Ctor = getSpeechRecognitionConstructor();
    if (!Ctor) {
      callbacks.onError?.(
        'Ваш браузер не поддерживает распознавание речи Web Speech API. Откройте приложение в Chrome, Edge или Safari.',
        'unsupported'
      );
      return;
    }

    abort();
    // Always cancel speechSynthesis before starting the microphone so it never hears itself
    cancelReadingSpeech();

    consumedCountByResultIndex.clear();
    latestTokenLengthByResultIndex.clear();
    intentionalStop = false;

    const rec = new Ctor();
    rec.lang = getSpeechLocale(callbacks.lang);
    rec.continuous = Boolean(callbacks.continuous);
    rec.interimResults = true;
    rec.maxAlternatives = 5;

    rec.onstart = () => {
      active = true;
      callbacks.onStart?.();
    };

    rec.onresult = (event: BrowserSpeechRecognitionEvent) => {
      const allAlternatives: string[] = [];
      let latestChunk = '';
      let hasFinalInBatch = false;

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        if (!res || res.length === 0) continue;
        const isFinal = Boolean(res.isFinal);
        if (isFinal) {
          hasFinalInBatch = true;
        }
        const primaryTranscript = res[0]?.transcript || '';
        if (primaryTranscript) {
          latestChunk += (latestChunk ? ' ' : '') + primaryTranscript;
        }
        for (let altIdx = 0; altIdx < res.length; altIdx++) {
          const altText = res[altIdx]?.transcript?.trim();
          if (altText && !allAlternatives.includes(altText)) {
            allAlternatives.push(altText);
          }
        }

        // Incremental one-time token consumption for Karaoke mode
        if (callbacks.onKaraokeTokens && primaryTranscript) {
          const norm = normalizeReadingWord(primaryTranscript, callbacks.lang);
          const tokens = norm ? norm.split(' ').filter(Boolean) : [];
          latestTokenLengthByResultIndex.set(i, tokens.length);

          let alreadyConsumed = consumedCountByResultIndex.get(i) ?? 0;
          if (alreadyConsumed > tokens.length) {
            alreadyConsumed = Math.max(0, tokens.length - 1);
          }

          const unconsumedTokens = tokens.slice(alreadyConsumed);
          if (unconsumedTokens.length > 0) {
            const consumedResp = callbacks.onKaraokeTokens(unconsumedTokens, isFinal);
            if (consumedResp === 'all') {
              consumedCountByResultIndex.set(i, tokens.length);
            } else if (typeof consumedResp === 'number' && consumedResp > 0) {
              consumedCountByResultIndex.set(
                i,
                Math.min(tokens.length, alreadyConsumed + consumedResp)
              );
            } else if (isFinal) {
              // When a segment is finalized, consume all its tokens so it never re-fires
              consumedCountByResultIndex.set(i, tokens.length);
            }
          } else if (isFinal) {
            consumedCountByResultIndex.set(i, tokens.length);
          }
        }
      }

      if (hasFinalInBatch) {
        callbacks.onFinal?.(allAlternatives, latestChunk.trim());
      } else {
        callbacks.onInterim?.(allAlternatives, latestChunk.trim());
      }
    };

    rec.onerror = (event: BrowserSpeechRecognitionErrorEvent) => {
      if (intentionalStop || event.error === 'aborted') {
        return;
      }
      callbacks.onError?.(mapSpeechErrorToMessage(event.error), event.error);
    };

    rec.onend = () => {
      active = false;
      cleanupInstance();
      callbacks.onEnd?.();
    };

    instance = rec;
    try {
      rec.start();
    } catch {
      active = false;
      cleanupInstance();
      callbacks.onError?.('Не удалось запустить микрофон. Попробуйте ещё раз.', 'start-failed');
    }
  };

  return {
    start,
    stop,
    abort,
    isActive: () => active,
    consumeCurrentTranscriptTail,
  };
}
