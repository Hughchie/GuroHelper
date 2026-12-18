import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../../db/database';
import { updateSettings } from '../../../db/repositories';
import type {
  Assessment,
  Competency,
  GradingCategory,
  GradingProfile,
  LessonPlan,
  Quarter,
} from '../../../types/models';
import type { CurriculumKpiStats } from '../curriculumHelpers';

export interface UseCurriculumDataParams {
  onContextReset?: () => void;
}

export function useCurriculumData({ onContextReset }: UseCurriculumDataParams = {}) {
  const settings = useLiveQuery(() => db.appSettings.get('singleton'), []);
  const classes = useLiveQuery(
    () => db.classes.filter((c) => c.deletedAt === null).toArray(),
    [],
  );
  const schoolProfiles = useLiveQuery(
    () => db.schoolProfiles.filter((p) => p.deletedAt === null).toArray(),
    [],
  );
  const gradingProfiles = useLiveQuery(
    () => db.gradingProfiles.filter((g) => g.deletedAt === null).toArray(),
    [],
  );

  const sortedClasses = useMemo(
    () => [...(classes ?? [])].sort((a, b) => a.name.localeCompare(b.name)),
    [classes],
  );

  const activeQuarter: Quarter = settings?.activeQuarter ?? 1;

  const activeClass = useMemo(() => {
    if (sortedClasses.length === 0) return null;
    const found = sortedClasses.find((c) => c.id === settings?.activeClassId);
    return found ?? sortedClasses[0];
  }, [sortedClasses, settings?.activeClassId]);

  const activeClassId = activeClass?.id ?? null;

  const activeProfile: GradingProfile | null = useMemo(() => {
    if (!gradingProfiles || gradingProfiles.length === 0) return null;
    if (activeClass) {
      const match = gradingProfiles.find((p) => p.id === activeClass.gradingProfileId);
      if (match) return match;
    }
    return gradingProfiles[0];
  }, [gradingProfiles, activeClass]);

  const schoolProfile = schoolProfiles?.[0] ?? null;

  const quarterCompetencies = useLiveQuery(async () => {
    if (!activeClassId) return [] as Competency[];
    const list = await db.competencies
      .where('[classId+quarter]')
      .equals([activeClassId, activeQuarter])
      .filter((c) => c.deletedAt === null)
      .toArray();
    return list.sort((a, b) => a.orderIndex - b.orderIndex);
  }, [activeClassId, activeQuarter]);

  const quarterLessonPlans = useLiveQuery(async () => {
    if (!activeClassId) return [] as LessonPlan[];
    const list = await db.lessonPlans
      .where('[classId+quarter]')
      .equals([activeClassId, activeQuarter])
      .filter((lp) => lp.deletedAt === null)
      .toArray();
    return list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [activeClassId, activeQuarter]);

  const quarterAssessments = useLiveQuery(async () => {
    if (!activeClassId) return [] as Assessment[];
    const list = await db.assessments
      .where('[classId+quarter]')
      .equals([activeClassId, activeQuarter])
      .filter((a) => a.deletedAt === null)
      .toArray();
    return list.sort((a, b) => a.orderIndex - b.orderIndex);
  }, [activeClassId, activeQuarter]);

  const assessmentById = useMemo(() => {
    const map = new Map<string, Assessment>();
    for (const asm of quarterAssessments ?? []) {
      map.set(asm.id, asm);
    }
    return map;
  }, [quarterAssessments]);

  const categoryById = useMemo(() => {
    const map = new Map<string, GradingCategory>();
    for (const cat of activeProfile?.categories ?? []) {
      map.set(cat.id, cat);
    }
    return map;
  }, [activeProfile]);

  const competencyById = useMemo(() => {
    const map = new Map<string, Competency>();
    for (const comp of quarterCompetencies ?? []) {
      map.set(comp.id, comp);
    }
    return map;
  }, [quarterCompetencies]);

  const kpiStats: CurriculumKpiStats = useMemo(() => {
    const melcs = quarterCompetencies ?? [];
    const lessons = quarterLessonPlans ?? [];

    let plannedCount = 0;
    let taughtCount = 0;
    let assessedCount = 0;
    const distinctLinkedAssessments = new Set<string>();

    for (const comp of melcs) {
      if (comp.status === 'planned') plannedCount += 1;
      else if (comp.status === 'taught') taughtCount += 1;
      else assessedCount += 1;

      for (const asmId of comp.linkedAssessmentIds) {
        if (assessmentById.has(asmId)) {
          distinctLinkedAssessments.add(asmId);
        }
      }
    }

    const totalMelcs = melcs.length;
    const completedCount = taughtCount + assessedCount;
    const pacingPercent =
      totalMelcs > 0 ? Math.round((completedCount / totalMelcs) * 100) : 0;

    let dllCount = 0;
    let dlpCount = 0;
    for (const lp of lessons) {
      if (lp.planType === 'dlp') dlpCount += 1;
      else dllCount += 1;
    }

    return {
      totalMelcs,
      plannedCount,
      taughtCount,
      assessedCount,
      pacingPercent,
      linkedAssessmentsCount: distinctLinkedAssessments.size,
      totalLessons: lessons.length,
      dllCount,
      dlpCount,
    };
  }, [quarterCompetencies, quarterLessonPlans, assessmentById]);

  const handleSelectClass = async (classId: string) => {
    onContextReset?.();
    await updateSettings({ activeClassId: classId });
  };

  const handleSelectQuarter = async (quarter: Quarter) => {
    onContextReset?.();
    await updateSettings({ activeQuarter: quarter });
  };

  const isLoading = classes === undefined || settings === undefined;

  return {
    sortedClasses,
    activeQuarter,
    activeClass,
    activeClassId,
    schoolProfile,
    quarterCompetencies,
    quarterLessonPlans,
    quarterAssessments,
    assessmentById,
    categoryById,
    competencyById,
    kpiStats,
    isLoading,
    handleSelectClass,
    handleSelectQuarter,
  };
}
