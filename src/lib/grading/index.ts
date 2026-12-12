export {
  DEPED_TRANSMUTATION_TABLE,
  transmuteDepEd,
  transmuteCustom,
  applyTransmutation,
  type TransmutationBracket,
} from './transmutation';

export {
  validateFormulaExpression,
  evaluateFormulaExpression,
} from './formulaParser';

export { DEFAULT_GRADING_PRESETS } from './presets';

export {
  computeStudentQuarterGrade,
  computeStudentFinalSummary,
  type CategoryScoreResult,
  type QuarterGradeResult,
  type FinalGradeSummary,
} from './calculator';
