import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STUDY_CAT_STAGES,
  isValidCatLevel,
  resolveEffectiveStudyCatLevel,
  getStudyModeTitle,
  shouldApplyPartnerPetMirror,
} from './studyPetSync';

test('STUDY_CAT_STAGES exposes all 8 cat growth stages in order', () => {
  assert.equal(STUDY_CAT_STAGES.length, 8);
  assert.deepEqual(
    STUDY_CAT_STAGES.map((s) => s.id),
    ['baby', 'kitten', 'teen', 'adult', 'grown', 'smart', 'master', 'cosmic']
  );
  assert.equal(isValidCatLevel('cosmic'), true);
  assert.equal(isValidCatLevel('invalid'), false);
});

test('Teacher mirrors Student cat growth until Teacher picks an explicit override', () => {
  assert.equal(
    resolveEffectiveStudyCatLevel({
      isStudyRoomActive: true,
      roomRole: 'teacher',
      ownDisplayLevel: 'baby',
      teacherAssignedCatLevel: null,
      partnerCatDisplayLevel: 'teen',
      partnerCatLevel: 'master',
    }),
    'teen'
  );

  assert.equal(
    resolveEffectiveStudyCatLevel({
      isStudyRoomActive: true,
      roomRole: 'teacher',
      ownDisplayLevel: 'baby',
      teacherAssignedCatLevel: 'cosmic',
      partnerCatDisplayLevel: 'teen',
      partnerCatLevel: 'master',
    }),
    'cosmic'
  );
});

test('Student obeys Teacher assigned cat growth without altering non-study behavior', () => {
  assert.equal(
    resolveEffectiveStudyCatLevel({
      isStudyRoomActive: true,
      roomRole: 'student',
      ownDisplayLevel: 'baby',
      teacherAssignedCatLevel: 'master',
    }),
    'master'
  );

  assert.equal(
    resolveEffectiveStudyCatLevel({
      isStudyRoomActive: false,
      roomRole: 'student',
      ownDisplayLevel: 'kitten',
      teacherAssignedCatLevel: 'master',
    }),
    'kitten'
  );
});

test('getStudyModeTitle renders both new Cat Dictation modes accurately', () => {
  assert.equal(getStudyModeTitle('classic_pet', undefined, 'guided', 'dictation_guided'), '🎧 Диктант (звёздочки)');
  assert.equal(getStudyModeTitle('classic_pet', undefined, 'free', 'dictation_free'), '📝 Свободный диктант');
  assert.equal(getStudyModeTitle('classic_pet', undefined, 'off', 'standard'), '🐱 Питомец-Котик');
  assert.equal(getStudyModeTitle('reading', 'karaoke'), '🎤 Чтение: караоке');
});

test('shouldApplyPartnerPetMirror suppresses stale heartbeats right after a Teacher command', () => {
  const partner = {
    playerId: 'stu-1',
    name: 'Ученик',
    isHost: false,
    color: 'blue' as const,
    mode: 'classic_pet' as const,
    progressPercent: 20,
    wordsCompleted: 1,
    lettersMastered: 0,
    wpm: 10,
    cpm: 50,
    accuracy: 100,
    elapsedSeconds: 5,
    isFinished: false,
    sessionWordsTotal: 1,
    rewardSecondsTotal: 0,
    updatedAt: 2000,
  };

  assert.equal(
    shouldApplyPartnerPetMirror({
      isStudyTeacher: true,
      partner,
      lastTeacherCommandAt: 1500,
      now: 2100,
      graceWindowMs: 1200,
    }),
    false
  );

  assert.equal(
    shouldApplyPartnerPetMirror({
      isStudyTeacher: true,
      partner,
      lastTeacherCommandAt: 1500,
      now: 2900,
      graceWindowMs: 1200,
    }),
    true
  );
});
