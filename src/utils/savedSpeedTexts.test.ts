import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createSavedSpeedText,
  normalizeSavedSpeedTextTitle,
  mergeSavedSpeedTexts,
  sanitizeSavedSpeedTextList,
  MAX_SAVED_SPEED_TEXTS,
} from './savedSpeedTexts';

test('createSavedSpeedText creates valid entry with explicit or auto-derived title', () => {
  const named = createSavedSpeedText('  Диктант про осень  ', 'Осенью в парке шуршат листья.', 1700000000000);
  assert.ok(named);
  assert.equal(named.title, 'Диктант про осень');
  assert.equal(named.text, 'Осенью в парке шуршат листья.');

  const unnamed = createSavedSpeedText('', 'Кот прыгнул на мягкий диван и уснул.', 1700000001000);
  assert.ok(unnamed);
  assert.equal(unnamed.title, 'Кот прыгнул на мягкий');

  const empty = createSavedSpeedText('Пустой', '   \n  ');
  assert.equal(empty, null);
});

test('normalizeSavedSpeedTextTitle strips trailing punctuation and enforces length cap', () => {
  assert.equal(normalizeSavedSpeedTextTitle('', 'Привет, мир!'), 'Привет, мир');
  assert.equal(normalizeSavedSpeedTextTitle('А'.repeat(100), 'Текст').length, 60);
});

test('mergeSavedSpeedTexts deduplicates by id, sorts newest first, and caps total count', () => {
  const local = [
    { id: 'a', title: 'Старый', text: 'Текст 1', createdAt: '2026-01-01T10:00:00.000Z' },
    { id: 'b', title: 'Новый', text: 'Текст 2', createdAt: '2026-01-03T10:00:00.000Z' },
  ];
  const cloud = [
    { id: 'a', title: 'Старый', text: 'Текст 1', createdAt: '2026-01-01T10:00:00.000Z' },
    { id: 'c', title: 'Средний', text: 'Текст 3', createdAt: '2026-01-02T10:00:00.000Z' },
  ];
  const merged = mergeSavedSpeedTexts(local, cloud);
  assert.deepEqual(
    merged.map((m) => m.id),
    ['b', 'c', 'a']
  );

  const many = Array.from({ length: MAX_SAVED_SPEED_TEXTS + 10 }, (_, idx) => ({
    id: `id_${idx}`,
    title: `Текст ${idx}`,
    text: `Содержимое ${idx}`,
    createdAt: new Date(1700000000000 + idx * 1000).toISOString(),
  }));
  assert.equal(sanitizeSavedSpeedTextList(many).length, MAX_SAVED_SPEED_TEXTS);
});
