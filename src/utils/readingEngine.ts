import { ReadingLanguage } from '../data/readingData';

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
  // Russian final consonant devoicing or soft sign
  if (lang === 'ru' && isWordEnd && (a === 'ь' || b === 'ь')) {
    return true;
  }
  return false;
}

/**
 * Computes weighted phonetic Levenshtein similarity score (0..100).
 * Soft phonetic substitutions (unstressed vowels, voiced/unvoiced consonant pairs)
 * incur a tiny penalty (0.25 - 0.35) instead of a full substitution cost (1.0).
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

  // Soft-sign / silent trailing 'e' pre-smoothing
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

  // Filter letter positions (skip spaces/hyphens in alignment, mark them matched automatically)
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

  // Case 1: Child read the beginning of the word, but missed the ending
  if (totalLetters >= 4 && prefixMatchedCount >= Math.ceil(totalLetters * 0.45) && !lastMatched) {
    const missingEnding = lettersOnly
      .slice(prefixMatchedCount)
      .map((c) => c.char.toLowerCase())
      .join('');
    return `Почти! Послышалось «${bestHeard}», а в конце спряталось «-${missingEnding}». Попробуй по слогам: ${displaySyllables}!`;
  }

  // Case 2: Ending matches, but the first letter/beginning was confused
  if (totalLetters >= 3 && !firstMatched && lastMatched && score >= 50) {
    const firstChar = lettersOnly[0]?.char.toUpperCase() || '';
    return `Очень близко! Послышалось «${bestHeard}» — обрати внимание на первую букву «${firstChar}». Попробуй по слогам: ${displaySyllables}!`;
  }

  // Case 3: First and last letters matched, but letters in the middle were skipped
  if (totalLetters >= 4 && firstMatched && lastMatched && score >= 55) {
    return `Почти получилось! Послышалось «${bestHeard}», но в середине потерялся звук. Прочитай плавно по слогам: ${displaySyllables}!`;
  }

  // Case 4: Close match (60..84%)
  if (status === 'close') {
    return `Хорошая попытка! Котику послышалось «${bestHeard}». Давай прочитаем чётко по слогам: ${displaySyllables}!`;
  }

  // Case 5: Retry (< 60%)
  const listenAdvice =
    lang === 'en'
      ? 'Нажми «Послушать слово», чтобы услышать английское произношение, и повтори'
      : 'Нажми «Послушать слово» и попробуй прочитать по слогам';
  return `Послышалось «${bestHeard}», а на карточке «${upperExpected}». ${listenAdvice}: ${displaySyllables}!`;
}

/**
 * Evaluates a spoken word against expectedWord using all recognition alternatives,
 * syllable concatenation ("ко ро ва" -> "корова"), and sub-phrase tokens.
 */
export function evaluateSpokenWord(
  expectedWord: string,
  transcripts: string[],
  lang: ReadingLanguage,
  expectedSyllables?: string
): WordEvaluationResult {
  const cleanExpected = stripSpaces(expectedWord, lang);
  const candidates: Array<{ raw: string; normalized: string }> = [];

  for (const rawTranscript of transcripts) {
    if (!rawTranscript || !rawTranscript.trim()) continue;
    const normFull = normalizeReadingWord(rawTranscript, lang);
    if (!normFull) continue;

    // 1. Full normalized transcript
    candidates.push({ raw: normFull, normalized: stripSpaces(normFull, lang) });

    // 2. Individual words and adjacent syllable combinations inside the transcript
    const tokens = normFull.split(' ').filter(Boolean);
    if (tokens.length > 1) {
      // Joined syllables across all tokens (e.g. "ко ро ва" -> "корова")
      candidates.push({
        raw: tokens.join(' '),
        normalized: tokens.join(''),
      });

      // Individual tokens & sliding window of 2..4 tokens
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
  const rawTokens = (text || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  const result: StoryToken[] = [];
  rawTokens.forEach((raw) => {
    const clean = raw
      .toLowerCase()
      .replace(/ё/g, 'е')
      .replace(/[^а-яa-z0-9]/g, '');
    if (!clean) {
      // Attach standalone dash/punctuation to previous token if present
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

/**
 * Matches a stream of spoken words (interim + final) against expectedWords starting
 * from currentIndex within a sliding lookahead window (current word + 2 words ahead),
 * with similarity threshold >= 72%.
 */
export function matchKaraokeProgress(
  expectedWords: string[],
  currentIndex: number,
  spokenText: string,
  lang: ReadingLanguage
): KaraokeProgressMatch {
  const normSpoken = normalizeReadingWord(spokenText, lang);
  const spokenTokens = normSpoken ? normSpoken.split(' ').filter(Boolean) : [];
  const lastHeardWords = spokenTokens.slice(-5);

  if (
    currentIndex >= expectedWords.length ||
    spokenTokens.length === 0
  ) {
    return {
      nextIndex: currentIndex,
      steps: [],
      lastHeardWords,
    };
  }

  const steps: KaraokeWordStep[] = [];
  let pointer = currentIndex;

  // Build candidate units from spokenTokens (individual tokens + 2-token syllable joins)
  let tokenIdx = 0;
  while (tokenIdx < spokenTokens.length && pointer < expectedWords.length) {
    const token = spokenTokens[tokenIdx];
    const nextToken = tokenIdx + 1 < spokenTokens.length ? spokenTokens[tokenIdx + 1] : '';
    const joinedTwo = nextToken ? token + nextToken : '';

    let matchedOffset = -1;
    let matchedScore = 0;
    let usedJoinedTwo = false;

    const maxLookahead = Math.min(2, expectedWords.length - 1 - pointer);
    for (let offset = 0; offset <= maxLookahead; offset++) {
      const targetWord = stripSpaces(expectedWords[pointer + offset], lang);
      if (!targetWord) continue;

      const threshold = targetWord.length <= 2 ? 85 : 72;
      const singleScore = computePhoneticSimilarity(targetWord, token, lang);
      const joinedScore = joinedTwo
        ? computePhoneticSimilarity(targetWord, joinedTwo, lang)
        : 0;

      const bestForTarget = Math.max(singleScore, joinedScore);
      if (bestForTarget >= threshold) {
        matchedOffset = offset;
        matchedScore = bestForTarget;
        usedJoinedTwo = joinedScore > singleScore;
        break;
      }
    }

    if (matchedOffset !== -1) {
      // Mark any bypassed words in the lookahead window as 'skipped'
      for (let skipIdx = 0; skipIdx < matchedOffset; skipIdx++) {
        const idx = pointer + skipIdx;
        steps.push({
          index: idx,
          word: expectedWords[idx],
          status: 'skipped',
          score: 0,
        });
      }
      const hitIdx = pointer + matchedOffset;
      steps.push({
        index: hitIdx,
        word: expectedWords[hitIdx],
        status: 'matched',
        score: matchedScore,
      });
      pointer = hitIdx + 1;
      tokenIdx += usedJoinedTwo ? 2 : 1;
    } else {
      tokenIdx++;
    }
  }

  return {
    nextIndex: pointer,
    steps,
    lastHeardWords,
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

  const cleaned = (text || '').replace(/-/g, '').trim();
  if (!cleaned) {
    if (onEnd) onEnd();
    return;
  }

  const locale = getSpeechLocale(lang);
  const langPrefix = lang === 'en' ? 'en' : 'ru';

  const utterance = new SpeechSynthesisUtterance(cleaned);
  utterance.lang = locale;
  utterance.rate = lang === 'en' ? 0.88 : 0.92;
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

// --- Web Speech Recognition Wrapper ---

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
  onError?: (friendlyMessage: string, rawCode: string) => void;
  onEnd?: () => void;
}

export interface SpeechRecognitionController {
  start: () => void;
  stop: () => void;
  abort: () => void;
  isActive: () => boolean;
}

export function createSpeechRecognitionSession(
  callbacks: SpeechRecognitionSessionCallbacks
): SpeechRecognitionController {
  let instance: BrowserSpeechRecognitionInstance | null = null;
  let active = false;
  let intentionalStop = false;

  const cleanupInstance = () => {
    if (!instance) return;
    instance.onstart = null;
    instance.onresult = null;
    instance.onerror = null;
    instance.onend = null;
    instance = null;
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
        if (res.isFinal) {
          hasFinalInBatch = true;
        }
        if (res[0]?.transcript) {
          latestChunk += (latestChunk ? ' ' : '') + res[0].transcript;
        }
        for (let altIdx = 0; altIdx < res.length; altIdx++) {
          const altText = res[altIdx]?.transcript?.trim();
          if (altText && !allAlternatives.includes(altText)) {
            allAlternatives.push(altText);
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
  };
}
