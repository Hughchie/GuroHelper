import type {
  AnswerKeyItem,
  GmrcDomainCategoryId,
  GmrcDomainGroupType,
  GradingProfile,
} from '../../types/models';

export interface GmrcDomainMeta {
  id: GmrcDomainCategoryId;
  code: 'WWC' | 'WWA' | 'PTC' | 'PTA' | 'PTB';
  label: 'Cognitive' | 'Affective' | 'Behavioral';
}

export const GMRC_DOMAIN_GROUPS: Record<
  GmrcDomainGroupType,
  ReadonlyArray<GmrcDomainMeta>
> = {
  ww: [
    { id: 'ww_cog', code: 'WWC', label: 'Cognitive' },
    { id: 'ww_aff', code: 'WWA', label: 'Affective' },
  ],
  pt: [
    { id: 'pt_cog', code: 'PTC', label: 'Cognitive' },
    { id: 'pt_aff', code: 'PTA', label: 'Affective' },
    { id: 'pt_beh', code: 'PTB', label: 'Behavioral' },
  ],
};

/**
 * Returns true if the grading profile is the 2026 Revised K-12 GMRC / Values Education preset.
 */
export function isGmrcProfile(
  profile: GradingProfile | null | undefined,
): boolean {
  return profile?.presetKey === 'revised-gmrc-20-50-30';
}

/**
 * Infers the GMRC domain group type ('ww' | 'pt') from a domain category ID.
 */
export function getDomainGroupTypeFromCategoryId(
  categoryId: string | null | undefined,
): GmrcDomainGroupType | null {
  if (categoryId === 'ww_cog' || categoryId === 'ww_aff') return 'ww';
  if (
    categoryId === 'pt_cog' ||
    categoryId === 'pt_aff' ||
    categoryId === 'pt_beh'
  ) {
    return 'pt';
  }
  return null;
}

/**
 * Resolves a valid domainCategoryId for an AnswerKeyItem within a given group type,
 * falling back to the group's primary Cognitive domain if untagged or mismatched.
 */
export function resolveDomainCategoryId(
  domainCategoryId: GmrcDomainCategoryId | undefined,
  groupType: GmrcDomainGroupType,
): GmrcDomainCategoryId {
  const validIds = GMRC_DOMAIN_GROUPS[groupType].map((d) => d.id);
  if (domainCategoryId && validIds.includes(domainCategoryId)) {
    return domainCategoryId;
  }
  return groupType === 'ww' ? 'ww_cog' : 'pt_cog';
}

/**
 * Computes total max points per domain from AnswerKey items for a GMRC domain group.
 */
export function computeDomainPointsFromItems(
  items: AnswerKeyItem[],
  groupType: GmrcDomainGroupType,
): Record<GmrcDomainCategoryId, number> {
  const totals: Record<GmrcDomainCategoryId, number> = {
    ww_cog: 0,
    ww_aff: 0,
    pt_cog: 0,
    pt_aff: 0,
    pt_beh: 0,
  };

  for (const item of items) {
    const domainId = resolveDomainCategoryId(item.domainCategoryId, groupType);
    totals[domainId] += Number.isFinite(item.points) ? item.points : 0;
  }

  return totals;
}

/**
 * Computes earned points per domain from graded scan item results and AnswerKey items.
 */
export function computeDomainScoresFromScan(
  items: AnswerKeyItem[],
  itemResults: ReadonlyArray<{
    number?: number;
    itemNumber?: number;
    earnedPoints?: number;
    pointsEarned?: number;
  }>,
  groupType: GmrcDomainGroupType,
): Record<GmrcDomainCategoryId, number> {
  const scores: Record<GmrcDomainCategoryId, number> = {
    ww_cog: 0,
    ww_aff: 0,
    pt_cog: 0,
    pt_aff: 0,
    pt_beh: 0,
  };

  const domainByItemNumber = new Map<number, GmrcDomainCategoryId>();
  for (const item of items) {
    domainByItemNumber.set(
      item.number,
      resolveDomainCategoryId(item.domainCategoryId, groupType),
    );
  }

  for (const result of itemResults) {
    const num = result.number ?? result.itemNumber;
    if (num === undefined) continue;
    const domainId =
      domainByItemNumber.get(num) ??
      (groupType === 'ww' ? 'ww_cog' : 'pt_cog');
    const pts = result.earnedPoints ?? result.pointsEarned ?? 0;
    scores[domainId] += Number.isFinite(pts) ? pts : 0;
  }

  return scores;
}
