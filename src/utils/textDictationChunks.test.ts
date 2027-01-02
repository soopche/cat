import test from 'node:test';
import assert from 'node:assert/strict';
import {
  splitTextIntoDictationChunks,
  findChunkIndexForOffset,
  getDictationBadgeLabel,
  isValidSpeedChunkMode,
  formatSpeedDictationSpeech,
} from './textDictationChunks';

test('splitTextIntoDictationChunks splits sentences with accurate character offsets', () => {
  const sample = 'Кот спит. Пёс бежит! Мышка играет?';
  const chunks = splitTextIntoDictationChunks(sample, 'sentence');
  assert.equal(chunks.length, 3);
  assert.deepEqual(
    chunks.map((c) => c.text),
    ['Кот спит.', 'Пёс бежит!', 'Мышка играет?']
  );
  for (const ch of chunks) {
    assert.equal(sample.slice(ch.startIndex, ch.endIndex), ch.text);
  }
});

test('splitTextIntoDictationChunks splits into 2-word chunks preserving punctuation and offsets', () => {
  const sample = 'Маленький солнечный зайчик прыгал по комнате.';
  const chunks = splitTextIntoDictationChunks(sample, 'two_words');
  assert.deepEqual(
    chunks.map((c) => c.text),
    ['Маленький солнечный', 'зайчик прыгал', 'по комнате.']
  );
  for (const ch of chunks) {
    assert.equal(sample.slice(ch.startIndex, ch.endIndex), ch.text);
  }
});

test('splitTextIntoDictationChunks splits into 1-word chunks with odd word count support', () => {
  const sample = 'Один два три';
  const chunks = splitTextIntoDictationChunks(sample, 'one_word');
  assert.deepEqual(
    chunks.map((c) => c.text),
    ['Один', 'два', 'три']
  );
  const twoWordChunks = splitTextIntoDictationChunks(sample, 'two_words');
  assert.deepEqual(
    twoWordChunks.map((c) => c.text),
    ['Один два', 'три']
  );
});

test('findChunkIndexForOffset tracks active chunk across spaces accurately', () => {
  const sample = 'Кот спит. Пёс бежит!';
  const chunks = splitTextIntoDictationChunks(sample, 'sentence');
  assert.equal(findChunkIndexForOffset(chunks, 0), 0);
  assert.equal(findChunkIndexForOffset(chunks, 8), 0); // '.'
  assert.equal(findChunkIndexForOffset(chunks, 9), 1); // space before second sentence
  assert.equal(findChunkIndexForOffset(chunks, 10), 1); // 'П'
  assert.equal(findChunkIndexForOffset(chunks, 20), 1); // end of string
});

test('getDictationBadgeLabel and isValidSpeedChunkMode format labels cleanly', () => {
  assert.equal(isValidSpeedChunkMode('sentence'), true);
  assert.equal(isValidSpeedChunkMode('two_words'), true);
  assert.equal(isValidSpeedChunkMode('one_word'), true);
  assert.equal(isValidSpeedChunkMode('other'), false);
  assert.equal(getDictationBadgeLabel('off'), null);
  assert.equal(getDictationBadgeLabel('guided', 'two_words'), '🎧 Диктант (2 слова)');
  assert.equal(getDictationBadgeLabel('free', 'one_word'), '📝 Своб. диктант (1 слово)');
});

test('formatSpeedDictationSpeech verbalizes periods, commas, exclamation and question marks', () => {
  assert.equal(
    formatSpeedDictationSpeech('Привет, друг! Как дела? Кот спит.'),
    'Привет, запятая, друг, восклицательный знак. Как дела, вопросительный знак. Кот спит, точка'
  );
  assert.equal(
    formatSpeedDictationSpeech('Он сказал: ура...'),
    'Он сказал, двоеточие, ура, многоточие'
  );
  assert.equal(
    formatSpeedDictationSpeech('Кот - друг.'),
    'Кот, тире, друг, точка'
  );
});

test('formatSpeedDictationSpeech clearly separates Russian prepositions without affecting regular words', () => {
  assert.equal(
    formatSpeedDictationSpeech('Жил на свете котёнок по имени Пушок.'),
    'Жил, на; свете котёнок, по; имени Пушок, точка'
  );
  assert.equal(
    formatSpeedDictationSpeech('У него кот выходил в сад.'),
    'У; него кот выходил, в; сад, точка'
  );
  assert.equal(
    formatSpeedDictationSpeech('Вода у дома, наш кот спит!'),
    'Вода, у; дома, запятая, наш кот спит, восклицательный знак'
  );
});

test('formatSpeedDictationSpeech handles 1-word and 2-word chunks cleanly', () => {
  assert.equal(formatSpeedDictationSpeech('в'), 'в');
  assert.equal(formatSpeedDictationSpeech('ура!'), 'ура, восклицательный знак');
  assert.equal(formatSpeedDictationSpeech('выходил в'), 'выходил, в');
  assert.equal(formatSpeedDictationSpeech('В сад.'), 'В; сад, точка');
  assert.equal(formatSpeedDictationSpeech('У дома,'), 'У; дома, запятая');
  assert.equal(formatSpeedDictationSpeech('кое-кто.'), 'кое, дефис, кто, точка');
});
