import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateFreeDictation,
  calculateDictationXpReward,
  buildGuidedDictationPraise,
} from './dictationEvaluator';

test('evaluateFreeDictation returns 100% for exact match and treats Ё/Е gently', () => {
  const exact = evaluateFreeDictation('СОБАКА', 'собака', 0);
  assert.equal(exact.accuracyPercent, 100);
  assert.equal(exact.isPerfect, true);
  assert.equal(exact.isPassed, true);
  assert.equal(exact.tips.length, 0);
  assert.ok(exact.expectedChars.every((c) => c.status === 'correct'));
  assert.ok(exact.typedChars.every((c) => c.status === 'correct'));
  assert.ok(!exact.spokenFeedback.includes('%') && !exact.spokenFeedback.includes('XP'));

  const yoMatch = evaluateFreeDictation('КОТЁНОК', 'котенок', 0);
  assert.equal(yoMatch.accuracyPercent, 100);
  assert.equal(yoMatch.isPerfect, true);
});

test('evaluateFreeDictation highlights wrong, missing, and extra letters with clear Russian tips and natural spoken feedback', () => {
  // User screenshot case: ГОЛОС vs ВОЛО (60%) -> varies between praise openers and direct matter-of-fact correction
  const golosPraise = evaluateFreeDictation('ГОЛОС', 'ВОЛО', 0);
  assert.equal(golosPraise.accuracyPercent, 60);
  assert.equal(golosPraise.isPassed, true);
  assert.equal(
    golosPraise.spokenFeedback,
    'Хорошо, первую букву исправь на Г, добавь последнюю букву С.'
  );
  assert.ok(!golosPraise.spokenFeedback.includes('%'));
  assert.ok(!golosPraise.spokenFeedback.includes('XP'));

  // Direct matter-of-fact feedback (no praise prefix) on variantIndex 1
  const golosDirect = evaluateFreeDictation('ГОЛОС', 'ВОЛО', 1);
  assert.equal(
    golosDirect.spokenFeedback,
    'Первую букву исправь на Г, добавь последнюю букву С.'
  );

  // Alternate praise opener ("Молодец") on variantIndex 2
  const golosAltPraise = evaluateFreeDictation('ГОЛОС', 'ВОЛО', 2);
  assert.equal(
    golosAltPraise.spokenFeedback,
    'Молодец, первую букву исправь на Г, добавь последнюю букву С.'
  );

  // Middle missing letter in longer word: ПЕСЕНКА vs ПЕСЕКА -> "добавь пятую букву Н"
  const middleMissing = evaluateFreeDictation('ПЕСЕНКА', 'ПЕСЕКА', 0);
  assert.equal(middleMissing.isPassed, true);
  assert.ok(middleMissing.spokenFeedback.includes('добавь пятую букву Н'));
  assert.ok(middleMissing.spokenFeedback.startsWith('Отлично,'));

  // High-accuracy direct feedback (no praise prefix) on variantIndex 2
  const middleDirect = evaluateFreeDictation('ПЕСЕНКА', 'ПЕСЕКА', 2);
  assert.equal(middleDirect.spokenFeedback, 'Добавь пятую букву Н.');

  // Below 60%: no praise word prefix, straight into fix
  const lowAcc = evaluateFreeDictation('КОТ', 'КАД');
  assert.equal(lowAcc.accuracyPercent, 33);
  assert.equal(lowAcc.isPassed, false);
  assert.ok(!lowAcc.spokenFeedback.startsWith('Хорошо'));
  assert.ok(!lowAcc.spokenFeedback.startsWith('Отлично'));
  assert.ok(lowAcc.spokenFeedback.includes('Вторую букву исправь на О'));
  assert.ok(lowAcc.spokenFeedback.includes('последнюю букву исправь на Т'));

  // Wrong vowel + missing ending letter: СОБАКА vs САБАК
  const subAndMissing = evaluateFreeDictation('СОБАКА', 'САБАК');
  assert.equal(subAndMissing.isPerfect, false);
  assert.equal(subAndMissing.accuracyPercent, 67);
  assert.equal(subAndMissing.isPassed, true);
  assert.equal(subAndMissing.expectedChars[1].status, 'wrong');
  assert.equal(subAndMissing.expectedChars[1].char, 'О');
  assert.equal(subAndMissing.expectedChars[5].status, 'missing');
  assert.equal(subAndMissing.expectedChars[5].char, 'А');
  assert.ok(subAndMissing.tips.some((t) => t.includes('«А»') && t.includes('«О»')));
  assert.ok(subAndMissing.tips.some((t) => t.includes('Пропущена буква «А»')));

  // Extra letter: СОБАКА vs СОБАККА
  const extra = evaluateFreeDictation('СОБАКА', 'СОБАККА');
  assert.equal(extra.isPerfect, false);
  assert.equal(extra.accuracyPercent, 86);
  assert.ok(extra.typedChars.some((c) => c.status === 'extra' && c.char === 'К'));
  assert.ok(extra.tips.some((t) => t.includes('Лишняя буква «К»')));
  assert.ok(extra.spokenFeedback.toLowerCase().includes('убери лишнюю букву к'));

  // Missing space in a multi-word phrase
  const phrase = evaluateFreeDictation('РЫЖИЙ КОТ', 'РЫЖИЙКОТ');
  assert.equal(phrase.isPerfect, false);
  assert.ok(phrase.tips.some((t) => t.includes('пробел')));
  assert.ok(phrase.spokenFeedback.includes('пробел'));

  // Empty attempt
  const empty = evaluateFreeDictation('СОБАКА', '   ');
  assert.equal(empty.accuracyPercent, 0);
  assert.equal(empty.isPassed, false);
});

test('buildGuidedDictationPraise varies by hints used and never mentions XP or %', () => {
  const clean = buildGuidedDictationPraise({ hintsUsed: 0, hadErrors: false, variantIndex: 0 });
  assert.ok(clean.includes('без подсказок'));
  assert.ok(!clean.includes('XP') && !clean.includes('%'));

  const oneHint = buildGuidedDictationPraise({ hintsUsed: 1, hadErrors: true, variantIndex: 0 });
  assert.ok(oneHint.includes('1 подсказк'));
  assert.ok(!oneHint.includes('XP') && !oneHint.includes('%'));

  const twoHints = buildGuidedDictationPraise({ hintsUsed: 2, hadErrors: true, variantIndex: 0 });
  assert.ok(twoHints.includes('2 подсказк'));
  assert.ok(!twoHints.includes('XP') && !twoHints.includes('%'));
});

test('calculateDictationXpReward grants higher XP than standard typing and rewards accuracy', () => {
  const guidedClean = calculateDictationXpReward({
    mode: 'dictation_guided',
    wordLength: 6,
    accuracyPercent: 100,
    hintsUsed: 0,
    hadErrors: false,
  });
  const guidedWithHints = calculateDictationXpReward({
    mode: 'dictation_guided',
    wordLength: 6,
    accuracyPercent: 100,
    hintsUsed: 2,
    hadErrors: true,
  });
  assert.ok(guidedClean > guidedWithHints);
  assert.ok(guidedClean >= 60);

  const freePerfect = calculateDictationXpReward({
    mode: 'dictation_free',
    wordLength: 6,
    accuracyPercent: 100,
  });
  const freeGood = calculateDictationXpReward({
    mode: 'dictation_free',
    wordLength: 6,
    accuracyPercent: 85,
  });
  const freeLow = calculateDictationXpReward({
    mode: 'dictation_free',
    wordLength: 6,
    accuracyPercent: 20,
  });
  assert.ok(freePerfect > freeGood);
  assert.ok(freePerfect >= 80);
  assert.equal(freeLow, 0);
});
