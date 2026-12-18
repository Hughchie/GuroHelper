import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../../db/database';
import { updateSettings } from '../../../db/repositories';
import {
  GMRC_DOMAIN_GROUPS,
  getDomainGroupTypeFromCategoryId,
  isGmrcProfile,
} from '../../../lib/grading';
import type {
  AnswerKey,
  Assessment,
  Competency,
  GradingCategory,
  GradingProfile,
  Quarter,
} from '../../../types/models';
import type { GroupedAssessmentOption } from '../answerKeysHelpers';

export interface UseAnswerKeysDataParams {
  onContextReset?: () => void;
}

export function useAnswerKeysData({ onContextReset }: UseAnswerKeysDataParams = {}) {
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

  const quarterAnswerKeys = useLiveQuery(async () => {
    if (!activeClassId) return [] as AnswerKey[];
    const list = await db.answerKeys
      .where('classId')
      .equals(activeClassId)
      .filter((k) => k.deletedAt === null && k.quarter === activeQuarter)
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

  const quarterCompetencies = useLiveQuery(async () => {
    if (!activeClassId) return [] as Competency[];
    const list = await db.competencies
      .where('[classId+quarter]')
      .equals([activeClassId, activeQuarter])
      .filter((c) => c.deletedAt === null)
      .toArray();
    return list.sort((a, b) => a.orderIndex - b.orderIndex);
  }, [activeClassId, activeQuarter]);

  const assessmentById = useMemo(() => {
    const map = new Map<string, Assessment>();
    for (const a of quarterAssessments ?? []) {
      map.set(a.id, a);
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

  const isGmrc = isGmrcProfile(activeProfile);

  const assessmentsByDomainGroup = useMemo(() => {
    const map = new Map<string, Assessment[]>();
    for (const a of quarterAssessments ?? []) {
      if (a.domainGroupId) {
        const list = map.get(a.domainGroupId) ?? [];
        list.push(a);
        map.set(a.domainGroupId, list);
      }
    }
    return map;
  }, [quarterAssessments]);

  const groupedAssessmentOptions = useMemo(() => {
    const options: GroupedAssessmentOption[] = [];
    const seenGroups = new Set<string>();

    for (const a of quarterAssessments ?? []) {
      if (a.domainGroupId) {
        if (seenGroups.has(a.domainGroupId)) continue;
        seenGroups.add(a.domainGroupId);
        const siblings = assessmentsByDomainGroup.get(a.domainGroupId) ?? [a];
        const total = siblings.reduce((s, item) => s + item.totalPoints, 0);
        const gType =
          a.domainGroupType ??
          getDomainGroupTypeFromCategoryId(a.categoryId) ??
          'ww';
        const codes = GMRC_DOMAIN_GROUPS[gType].map((d) => d.code).join(' / ');
        options.push({
          value: `group:${a.domainGroupId}`,
          label: `${gType.toUpperCase()} · ${a.title} (${codes} · ${total} pts)`,
          domainGroupId: a.domainGroupId,
          assessmentId: siblings.find((s) => s.totalPoints > 0)?.id ?? a.id,
          groupType: gType,
          totalPoints: total,
        });
      } else {
        const cat = categoryById.get(a.categoryId);
        options.push({
          value: a.id,
          label: `${cat ? `${cat.code} · ` : ''}${a.title} (${a.totalPoints} pts)`,
          domainGroupId: null,
          assessmentId: a.id,
          groupType: getDomainGroupTypeFromCategoryId(a.categoryId),
          totalPoints: a.totalPoints,
        });
      }
    }
    return options;
  }, [quarterAssessments, assessmentsByDomainGroup, categoryById]);

  const handleSelectClass = async (classId: string) => {
    onContextReset?.();
    await updateSettings({ activeClassId: classId });
  };

  const handleSelectQuarter = async (quarter: Quarter) => {
    onContextReset?.();
    await updateSettings({ activeQuarter: quarter });
  };

  return {
    classes,
    sortedClasses,
    activeQuarter,
    activeClass,
    activeClassId,
    activeProfile,
    schoolProfile,
    quarterAnswerKeys,
    quarterCompetencies,
    assessmentById,
    categoryById,
    isGmrc,
    assessmentsByDomainGroup,
    groupedAssessmentOptions,
    handleSelectClass,
    handleSelectQuarter,
  };
}
