export {
  DEPED_TRANSMUTATION_TABLE,
  transmuteDepEd,
  transmuteCustom,
  applyTransmutation,
  getGradeDescriptor,
  type GradeDescriptor,
  type TransmutationBracket,
} from './transmutation';

export {
  validateFormulaExpression,
  evaluateFormulaExpression,
} from './formulaParser';

export {
  DEFAULT_GRADING_PRESETS,
  DEPED_PRESETS,
  getRecommendedPresetKey,
  getStarterAssessmentsForClass,
  getSubjectsForGradeLevel,
  type GradeSubjectOption,
  type StarterAssessmentTemplate,
} from './presets';

export {
  computeStudentQuarterGrade,
  computeStudentFinalSummary,
  type CategoryScoreResult,
  type QuarterGradeResult,
  type FinalGradeSummary,
} from './calculator';

export {
  GMRC_DOMAIN_GROUPS,
  isGmrcProfile,
  getDomainGroupTypeFromCategoryId,
  resolveDomainCategoryId,
  computeDomainPointsFromItems,
  computeDomainScoresFromScan,
  type GmrcDomainMeta,
} from './gmrc';
