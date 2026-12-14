export type Quarter = 1 | 2 | 3;
export type Term = Quarter;
export type Gender = 'M' | 'F';
export type SyncStatus = 'local' | 'pending' | 'synced';
export type ThemeMode = 'light' | 'dark';
export type AiProvider = 'gemini' | 'openai' | 'openai_compatible';
export type GradeLevelBand = 'elementary' | 'highschool' | 'both';

export interface GradeLevelConfig {
  level: GradeLevelBand;
  selectedGrades: number[];
  onboardingCompletedAt: string | null;
}

export interface AiSettings {
  enabled: boolean;
  consentAcceptedAt: string | null;
  provider: AiProvider;
  apiKey: string;
  model: string;
  customBaseUrl: string;
  visionScanEnabled: boolean;
  narrativeCommentsEnabled: boolean;
}

export interface BaseEntity {
  id: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  syncStatus: SyncStatus;
}

export interface SchoolProfile extends BaseEntity {
  schoolName: string;
  schoolId: string;
  region: string;
  division: string;
  schoolYear: string;
  teacherName: string;
}

export interface AppSettings {
  id: 'singleton';
  acceptedLegalAt: string | null;
  acceptedLegalVersion: string;
  largeText: boolean;
  theme?: ThemeMode;
  dismissedGuides: string[];
  activeClassId: string | null;
  activeQuarter: Quarter;
  lastExportedAt?: string | null;
  ai?: AiSettings;
  gradeLevelConfig?: GradeLevelConfig;
  updatedAt: string;
}

export interface GradingCategory {
  id: string;
  code: string;
  name: string;
  weight: number;
  color: string;
}

export interface GradeBracket {
  minScore: number;
  transmutedGrade: number;
}

export interface GradingProfile extends BaseEntity {
  name: string;
  isPreset: boolean;
  presetKey?: string;
  mode: 'weighted' | 'points' | 'expression';
  categories: GradingCategory[];
  formulaExpression?: string;
  transmutationMode: 'deped' | 'zero_based' | 'none' | 'custom';
  customBrackets?: GradeBracket[];
  passingGrade: number;
}

export interface ClassSection extends BaseEntity {
  name: string;
  gradeLevel: number;
  section: string;
  subject: string;
  schoolYear: string;
  gradingProfileId: string;
  currentQuarter: Quarter;
}

export interface Student extends BaseEntity {
  classId: string;
  lrn: string;
  lastName: string;
  firstName: string;
  middleInitial: string;
  gender: Gender;
  studentNumber: number;
  notes: string;
}

export type GmrcDomainGroupType = 'ww' | 'pt';
export type GmrcDomainCategoryId =
  | 'ww_cog'
  | 'ww_aff'
  | 'pt_cog'
  | 'pt_aff'
  | 'pt_beh';

export interface Assessment extends BaseEntity {
  classId: string;
  quarter: Quarter;
  categoryId: string;
  title: string;
  date: string;
  totalPoints: number;
  subWeight?: number;
  orderIndex: number;
  domainGroupId?: string;
  domainGroupType?: GmrcDomainGroupType;
}

export interface Submission extends BaseEntity {
  assessmentId: string;
  studentId: string;
  score: number | null;
  status: 'graded' | 'missing' | 'excused';
  scanMethod: 'manual' | 'omr' | 'ai';
}

export type QuestionType = 'mcq4' | 'mcq5' | 'tf' | 'short';

export interface AnswerKeyItem {
  number: number;
  type: QuestionType;
  correctAnswer: string;
  points: number;
  competencyCode?: string;
  domainCategoryId?: GmrcDomainCategoryId;
}

export interface AnswerKey extends BaseEntity {
  classId: string;
  assessmentId: string | null;
  domainGroupId?: string | null;
  quarter: Quarter;
  title: string;
  choiceCount: 4 | 5;
  items: AnswerKeyItem[];
  totalPoints: number;
}

export type ScanItemStatus = 'pending' | 'graded' | 'needs_review' | 'synced';

export type ScanFlagReason =
  | 'multi_shaded'
  | 'crossed_out'
  | 'blank'
  | 'faint'
  | 'short_answer';

export interface OmrDetectedQuad {
  tl: { x: number; y: number };
  tr: { x: number; y: number };
  bl: { x: number; y: number };
  br: { x: number; y: number };
  width: number;
  height: number;
}

export interface ScannedAnswerDetail {
  itemNumber: number;
  detectedAnswer: string | null;
  selectedAnswer: string | null;
  confidence: number;
  flagged: boolean;
  flagReason?: ScanFlagReason;
  shadedAnswers?: string[];
  crossedOutAnswers?: string[];
  suggestedAnswer?: string | null;
  isCorrect: boolean;
  pointsEarned: number;
  maxPoints: number;
}

export interface ScanQueueItem extends BaseEntity {
  classId: string;
  answerKeyId: string;
  assessmentId: string | null;
  studentId: string | null;
  detectedStudentNumber: number | null;
  detectedQuad?: OmrDetectedQuad;
  entryMode?: 'omr' | 'manual' | 'vision_ai';
  aiNotes?: string;
  imageDataUrl: string;
  status: ScanItemStatus;
  answers: ScannedAnswerDetail[];
  totalScore: number;
  maxScore: number;
  flaggedCount: number;
  syncedAt: string | null;
}

export type CompetencyStatus = 'planned' | 'taught' | 'assessed';

export interface Competency extends BaseEntity {
  classId: string;
  quarter: Quarter;
  code: string;
  title: string;
  domain: string;
  weekLabel: string;
  status: CompetencyStatus;
  linkedAssessmentIds: string[];
  notes: string;
  orderIndex: number;
}

export type LessonPlanType = 'dll' | 'dlp';
export type LessonPlanStatus = 'draft' | 'ready' | 'taught';

export interface LessonPlanProcedures {
  review: string;
  motivation: string;
  presentation: string;
  discussion: string;
  application: string;
  generalization: string;
  evaluation: string;
  assignment: string;
}

export interface LessonPlan extends BaseEntity {
  classId: string;
  quarter: Quarter;
  planType: LessonPlanType;
  title: string;
  weekLabel: string;
  teachingDate: string;
  competencyIds: string[];
  contentStandards: string;
  performanceStandards: string;
  learningObjectives: string;
  contentTopic: string;
  learningResources: string;
  procedures: LessonPlanProcedures;
  remarks: string;
  reflection: string;
  status: LessonPlanStatus;
}
