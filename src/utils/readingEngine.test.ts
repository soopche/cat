import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  READING_WORDS,
  READING_TEXTS,
  getEnglishWordTranslation,
  getReadingWordsForCatStage,
} from '../data/readingData';
import { countWordsInPhrase } from '../data/words';
import {
  evaluateSpokenWord,
  computePhoneticSimilarity,
  matchKaraokeProgress,
  tokenizeStoryWords,
  sanitizeCustomReadingText,
  getSpeechLocale,
} from './readingEngine';

test('READING_WORDS includes typing database words for RU and full Russian translations for EN', () => {
  assert.ok(READING_WORDS.ru.easy.length >= 150);
  assert.ok(READING_WORDS.ru.medium.length >= 150);
  assert.ok(READING_WORDS.ru.hard.length >= 150);
  assert.ok(READING_WORDS.en.easy.length >= 80);
  assert.ok(READING_WORDS.en.medium.length >= 50);
  assert.ok(READING_WORDS.en.hard.length >= 50);

  // Verify every English word has a Russian translation hint
  for (const diff of ['easy', 'medium', 'hard'] as const) {
    for (const item of READING_WORDS.en[diff]) {
      assert.ok(item.hint && item.hint.trim().length > 0, `Missing Russian hint for ${item.word}`);
    }
  }

  assert.equal(getEnglishWordTranslation('kitten'), 'Котёнок');
  assert.equal(getEnglishWordTranslation('soup'), 'Суп');
  assert.equal(READING_TEXTS.ru.length, 6);
  assert.equal(READING_TEXTS.en.length, 6);
  assert.equal(getSpeechLocale('ru'), 'ru-RU');
  assert.equal(getSpeechLocale('en'), 'en-US');
});

test('getReadingWordsForCatStage scales word complexity with cat age (displayLevel) in RU and EN', () => {
  const babyRu = getReadingWordsForCatStage('HUNGER', 'baby', 'ru');
  assert.ok(babyRu.length > 0);
  assert.ok(babyRu.every((it) => it.word.length <= 3 && !it.word.includes(' ')));

  const kittenRu = getReadingWordsForCatStage('HUNGER', 'kitten', 'ru');
  assert.ok(kittenRu.length > 0);
  assert.ok(kittenRu.every((it) => it.word.length >= 4 && it.word.length <= 5));

  const masterRu = getReadingWordsForCatStage('HUNGER', 'master', 'ru');
  assert.ok(masterRu.length > 0);
  assert.ok(masterRu.every((it) => it.word.trim().split(/\s+/).length === 2));

  const cosmicRu = getReadingWordsForCatStage('HUNGER', 'cosmic', 'ru');
  assert.ok(cosmicRu.length > 0);
  assert.ok(cosmicRu.every((it) => it.word.trim().split(/\s+/).length === 3));

  const babyEn = getReadingWordsForCatStage('HUNGER', 'baby', 'en');
  assert.ok(babyEn.length > 0);
  assert.ok(babyEn.every((it) => it.word.length <= 3 && Boolean(it.hint)));

  const cosmicEn = getReadingWordsForCatStage('HUNGER', 'cosmic', 'en');
  assert.ok(cosmicEn.length > 0);
  assert.ok(cosmicEn.every((it) => it.word.trim().split(/\s+/).length === 3 && Boolean(it.hint)));
});

test('evaluateSpokenWord handles exact matches, syllable-by-syllable reading ("ко ро ва"), and phonetic smoothing', () => {
  const exact = evaluateSpokenWord('КОРОВА', ['корова'], 'ru', 'КО-РО-ВА');
  assert.equal(exact.status, 'correct');
  assert.equal(exact.score, 100);
  assert.ok(exact.charMatches.every((c) => c.matched));

  const bySyllables = evaluateSpokenWord('КОРОВА', ['ко ро ва'], 'ru', 'КО-РО-ВА');
  assert.equal(bySyllables.status, 'correct');
  assert.equal(bySyllables.score, 100);

  const phoneticRu = evaluateSpokenWord('КОРОВА', ['карова'], 'ru', 'КО-РО-ВА');
  assert.equal(phoneticRu.status, 'correct');
  assert.ok(phoneticRu.score >= 88);

  const missingEnd = evaluateSpokenWord('КОРОВА', ['кора'], 'ru', 'КО-РО-ВА');
  assert.notEqual(missingEnd.status, 'correct');
  assert.ok(missingEnd.feedback.includes('КО-РО-ВА'));

  const enSyllables = evaluateSpokenWord('BANANA', ['ba na na'], 'en', 'BA-NA-NA');
  assert.equal(enSyllables.status, 'correct');
  assert.equal(enSyllables.score, 100);

  // Spoken numbers transcribed by browser SpeechRecognition as digits ("14", "25") must match number words ("ЧЕТЫРНАДЦАТЬ", "ДВАДЦАТЬ ПЯТЬ", "FOURTEEN")
  const mathDigit14 = evaluateSpokenWord('ЧЕТЫРНАДЦАТЬ', ['14'], 'ru', 'ЧЕ-ТЫР-НАД-ЦАТЬ');
  assert.equal(mathDigit14.status, 'correct');
  assert.equal(mathDigit14.score, 100);

  const mathDigit25 = evaluateSpokenWord('ДВАДЦАТЬ ПЯТЬ', ['25'], 'ru', 'ДВАД-ЦАТЬ ПЯТЬ');
  assert.equal(mathDigit25.status, 'correct');
  assert.equal(mathDigit25.score, 100);

  const enDigit14 = evaluateSpokenWord('FOURTEEN', ['14'], 'en', 'FOUR-TEEN');
  assert.equal(enDigit14.status, 'correct');
  assert.equal(enDigit14.score, 100);

  assert.ok(computePhoneticSimilarity('МЕДВЕДЬ', 'медвет', 'ru') >= 85);
});

test('matchKaraokeProgress prevents false word skipping on duplicate/similar words ("рыжий котик. Утром котик пьёт") and requires confirmed bigram to skip', () => {
  const storyTokens = tokenizeStoryWords('У нас живёт рыжий котик. Утром котик пьёт тёплое молоко.');
  // 0: у, 1: нас, 2: живет, 3: рыжий, 4: котик, 5: утром, 6: котик, 7: пьет, 8: теплое, 9: молоко
  const expectedWords = storyTokens.map((t) => t.clean);

  // 1. Reading the first 4 words sequentially ("у нас живет рыжий")
  const step1 = matchKaraokeProgress(expectedWords, 0, 'у нас живет рыжий', 'ru');
  assert.equal(step1.nextIndex, 4);
  assert.equal(step1.consumedTokenCount, 4);
  assert.ok(step1.steps.every((s) => s.status === 'matched'));

  // 2. Child says "котик" at index 4 (first "котик"):
  // Must advance ONLY to index 5 ("утром"), NEVER skip "утром" or match the second "котик" at index 6!
  const step2 = matchKaraokeProgress(expectedWords, 4, 'котик', 'ru');
  assert.equal(step2.nextIndex, 5);
  assert.equal(step2.steps.length, 1);
  assert.equal(step2.steps[0].index, 4);
  assert.equal(step2.steps[0].status, 'matched');

  // 3. Even if an echo or single token "котик" arrives while pointer is at index 5 ("утром"),
  // single-word lookahead jump is strictly forbidden -> cursor stays calmly at index 5 ("утром")!
  const echoAttempt = matchKaraokeProgress(expectedWords, 5, 'котик', 'ru');
  assert.equal(echoAttempt.nextIndex, 5);
  assert.equal(echoAttempt.steps.length, 0);

  // 4. Skipping 1 word ("утром" at index 5) is allowed ONLY if a confirmed 2-word bigram
  // ("котик пьет", matching index 6 AND index 7) arrives consecutively:
  const confirmedBigram = matchKaraokeProgress(expectedWords, 5, 'котик пьет', 'ru');
  assert.equal(confirmedBigram.nextIndex, 8);
  assert.equal(confirmedBigram.steps.length, 3);
  assert.equal(confirmedBigram.steps[0].index, 5);
  assert.equal(confirmedBigram.steps[0].status, 'skipped');
  assert.equal(confirmedBigram.steps[1].index, 6);
  assert.equal(confirmedBigram.steps[1].status, 'matched');
  assert.equal(confirmedBigram.steps[2].index, 7);
  assert.equal(confirmedBigram.steps[2].status, 'matched');

  // 5. At the second-to-last word (index 8: "теплое", index 9: "молоко"),
  // saying the final word "молоко" advances to the end:
  const finalStep = matchKaraokeProgress(expectedWords, 8, 'молоко', 'ru');
  assert.equal(finalStep.nextIndex, 10);
  assert.equal(finalStep.steps[0].status, 'skipped');
  assert.equal(finalStep.steps[1].status, 'matched');

  // 6. English anti-skip check ("I have a little orange cat. My cat likes warm milk.")
  const enTokens = tokenizeStoryWords('I have a little orange cat. My cat likes warm milk.');
  const enExpected = enTokens.map((t) => t.clean);
  // index 5 is first "cat", index 6 is "my", index 7 is second "cat"
  const enAtFirstCat = matchKaraokeProgress(enExpected, 5, 'cat', 'en');
  assert.equal(enAtFirstCat.nextIndex, 6);
  const enEchoCat = matchKaraokeProgress(enExpected, 6, 'cat', 'en');
  assert.equal(enEchoCat.nextIndex, 6); // stays on "my", does NOT skip "my"
});

test('sanitizeCustomReadingText cleans line breaks and preserves punctuation on display tokens', () => {
  const raw = '  Привет,   пушистый\nкотик! \r\n Как   твои дела? ';
  const cleaned = sanitizeCustomReadingText(raw);
  assert.equal(cleaned, 'Привет, пушистый котик! Как твои дела?');
  const tokens = tokenizeStoryWords(cleaned);
  assert.equal(tokens.length, 6);
  assert.equal(tokens[0].display, 'Привет,');
  assert.equal(tokens[0].clean, 'привет');
  assert.equal(tokens[2].display, 'котик!');
  assert.equal(tokens[2].clean, 'котик');
});

test('countWordsInPhrase counts space-separated words accurately for 1, 2, and 3-word phrases', () => {
  assert.equal(countWordsInPhrase('КОТ'), 1);
  assert.equal(countWordsInPhrase('РЫЖИЙ КОТ'), 2);
  assert.equal(countWordsInPhrase('  ВКУСНЫЙ   СУП  '), 2);
  assert.equal(countWordsInPhrase('БОЛЬШОЙ РЫЖИЙ КОТ'), 3);
  assert.equal(countWordsInPhrase('ПРИСЕДАНИЯ 10'), 2);
  assert.equal(countWordsInPhrase(''), 1);
});

