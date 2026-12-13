import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { clearAllLocalData, db, seedDefaultData } from '../database';
import {
  addStudent,
  bulkAddStudents,
  createAssessment,
  createClass,
  createGradingProfile,
  getOrInitSettings,
  saveSchoolProfile,
  softDeleteClass,
  softDeleteStudent,
  updateAssessment,
  updateSettings,
  upsertSubmission,
} from '../repositories';

describe('GuroHelper IndexedDB & Repositories', () => {
  beforeEach(async () => {
    await clearAllLocalData();
  });

  it('seeds 3 DepEd presets and singleton appSettings idempotently', async () => {
    await Promise.all([seedDefaultData(), seedDefaultData(), seedDefaultData()]);

    const presets = await db.gradingProfiles.toArray();
    expect(presets).toHaveLength(3);
    expect(presets.every((p) => p.isPreset)).toBe(true);

    const settings = await getOrInitSettings();
    expect(settings.id).toBe('singleton');
    expect(settings.acceptedLegalAt).toBeNull();
    expect(settings.activeQuarter).toBe(1);
    expect(settings.largeText).toBe(false);
    expect(settings.theme).toBe('light');
  });

  it('defaults theme to light and updates theme to dark via updateSettings', async () => {
    const initial = await getOrInitSettings();
    expect(initial.theme).toBe('light');

    const updated = await updateSettings({ theme: 'dark' });
    expect(updated.theme).toBe('dark');

    const reloaded = await getOrInitSettings();
    expect(reloaded.theme).toBe('dark');
  });

  it('creates classes, students, assessments, submissions, and clears local data cleanly', async () => {
    const profile = await saveSchoolProfile({
      schoolName: 'Rizal National High School',
      schoolId: '301234',
      region: 'Region IV-A',
      division: 'Rizal',
      schoolYear: '2025-2026',
      teacherName: 'Maria Santos',
    });
    expect(profile.schoolName).toBe('Rizal National High School');

    const presets = await db.gradingProfiles.toArray();
    const cls = await createClass({
      gradeLevel: 7,
      section: 'Narra',
      subject: 'English',
      schoolYear: '2025-2026',
      gradingProfileId: presets[0].id,
      currentQuarter: 1,
    });
    expect(cls.name).toBe('Grade 7 - Narra');
    expect(cls.deletedAt).toBeNull();

    await updateSettings({ activeClassId: cls.id, activeQuarter: 2 });
    const updatedSettings = await getOrInitSettings();
    expect(updatedSettings.activeClassId).toBe(cls.id);
    expect(updatedSettings.activeQuarter).toBe(2);

    const singleStudent = await addStudent({
      classId: cls.id,
      lastName: 'Dela Cruz',
      firstName: 'Juan',
      middleInitial: 'A',
      gender: 'M',
      lrn: '123456789012',
    });
    expect(singleStudent.studentNumber).toBe(1);

    const bulkStudents = await bulkAddStudents(cls.id, [
      { lastName: 'Reyes', firstName: 'Ana', gender: 'F' },
      { lastName: 'Bautista', firstName: 'Pedro', gender: 'M' },
    ]);
    expect(bulkStudents).toHaveLength(2);
    // Alphabetical order: 1 = Bautista, 2 = Dela Cruz, 3 = Reyes
    expect(bulkStudents[0].studentNumber).toBe(3);
    expect(bulkStudents[1].studentNumber).toBe(1);

    const assessment = await createAssessment({
      classId: cls.id,
      quarter: 1,
      categoryId: 'ww',
      title: 'WW #1: Grammar Quiz',
      date: '2025-07-10',
      totalPoints: 20,
    });
    expect(assessment.orderIndex).toBe(0);

    const updatedAssessment = await updateAssessment(assessment.id, { totalPoints: 25 });
    expect(updatedAssessment.totalPoints).toBe(25);

    const sub1 = await upsertSubmission({
      assessmentId: assessment.id,
      studentId: singleStudent.id,
      score: 22,
      status: 'graded',
    });
    expect(sub1.score).toBe(22);

    const sub1Updated = await upsertSubmission({
      assessmentId: assessment.id,
      studentId: singleStudent.id,
      score: 24,
      status: 'graded',
    });
    expect(sub1Updated.id).toBe(sub1.id);
    expect(sub1Updated.score).toBe(24);

    const customProfile = await createGradingProfile({
      name: 'Custom Honors',
      mode: 'weighted',
      categories: presets[0].categories,
      transmutationMode: 'deped',
      passingGrade: 80,
    });
    expect(customProfile.isPreset).toBe(false);

    await softDeleteStudent(bulkStudents[0].id);
    const activeStudents = await db.students
      .where('classId')
      .equals(cls.id)
      .filter((s) => s.deletedAt === null)
      .toArray();
    expect(activeStudents).toHaveLength(2);

    await softDeleteClass(cls.id);
    const settingsAfterDelete = await getOrInitSettings();
    expect(settingsAfterDelete.activeClassId).toBeNull();

    // Clear all local data and verify re-seeding
    await clearAllLocalData();
    expect(await db.classes.count()).toBe(0);
    expect(await db.students.count()).toBe(0);
    expect(await db.assessments.count()).toBe(0);
    expect(await db.submissions.count()).toBe(0);
    expect(await db.schoolProfiles.count()).toBe(0);
    expect(await db.gradingProfiles.count()).toBe(3);
    expect((await getOrInitSettings()).id).toBe('singleton');
  });
});
