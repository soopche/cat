import { test } from 'node:test';
import assert from 'node:assert/strict';
import { READING_WORDS, READING_TEXTS } from '../data/readingData';
import {
  evaluateSpokenWord,
  computePhoneticSimilarity,
  matchKaraokeProgress,
  tokenizeStoryWords,
  getSpeechLocale,
} from './readingEngine';

test('READING_WORDS has >= 24 words per level for RU and EN and READING_TEXTS has 6 stories per language', () => {
  assert.ok(READING_WORDS.ru.easy.length >= 24);
  assert.ok(READING_WORDS.ru.medium.length >= 24);
  assert.ok(READING_WORDS.ru.hard.length >= 24);
  assert.ok(READING_WORDS.en.easy.length >= 24);
  assert.ok(READING_WORDS.en.medium.length >= 24);
  assert.ok(READING_WORDS.en.hard.length >= 24);
  assert.equal(READING_TEXTS.ru.length, 6);
  assert.equal(READING_TEXTS.en.length, 6);
  assert.equal(getSpeechLocale('ru'), 'ru-RU');
  assert.equal(getSpeechLocale('en'), 'en-US');
});

test('evaluateSpokenWord handles exact matches, syllable-by-syllable reading ("ко ро ва"), and phonetic smoothing', () => {
  // Exact match
  const exact = evaluateSpokenWord('КОРОВА', ['корова'], 'ru', 'КО-РО-ВА');
  assert.equal(exact.status, 'correct');
  assert.equal(exact.score, 100);
  assert.ok(exact.charMatches.every((c) => c.matched));

  // Syllable-by-syllable reading ("ко ро ва" -> joined to "корова")
  const bySyllables = evaluateSpokenWord('КОРОВА', ['ко ро ва'], 'ru', 'КО-РО-ВА');
  assert.equal(bySyllables.status, 'correct');
  assert.equal(bySyllables.score, 100);

  // Soft phonetic variation in Russian (unstressed 'а' instead of 'о': "карова")
  const phoneticRu = evaluateSpokenWord('КОРОВА', ['карова'], 'ru', 'КО-РО-ВА');
  assert.equal(phoneticRu.status, 'correct');
  assert.ok(phoneticRu.score >= 88);

  // Missing ending ("кора" instead of "КОРОВА") -> status 'close' or 'retry' with specific missing ending feedback
  const missingEnd = evaluateSpokenWord('КОРОВА', ['кора'], 'ru', 'КО-РО-ВА');
  assert.notEqual(missingEnd.status, 'correct');
  assert.ok(missingEnd.feedback.includes('КО-РО-ВА'));

  // English evaluation and syllable concatenation ("ba na na" -> "BANANA")
  const enSyllables = evaluateSpokenWord('BANANA', ['ba na na'], 'en', 'BA-NA-NA');
  assert.equal(enSyllables.status, 'correct');
  assert.equal(enSyllables.score, 100);

  // Similarity check
  assert.ok(computePhoneticSimilarity('МЕДВЕДЬ', 'медвет', 'ru') >= 85);
});

test('matchKaraokeProgress advances pointer across matched and lookahead-skipped words at child tempo', () => {
  const storyTokens = tokenizeStoryWords('У нас живёт рыжий котик. Утром котик пьёт молоко.');
  const expectedWords = storyTokens.map((t) => t.clean);

  // Reading the first three words
  const step1 = matchKaraokeProgress(expectedWords, 0, 'у нас живет', 'ru');
  assert.equal(step1.nextIndex, 3);
  assert.equal(step1.steps.length, 3);
  assert.ok(step1.steps.every((s) => s.status === 'matched'));

  // Child skips "рыжий" and says "котик" (lookahead offset +1)
  const step2 = matchKaraokeProgress(expectedWords, 3, 'котик', 'ru');
  assert.equal(step2.nextIndex, 5);
  assert.equal(step2.steps[0].status, 'skipped');
  assert.equal(step2.steps[1].status, 'matched');
});
