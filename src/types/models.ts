export type Quarter = 1 | 2 | 3 | 4;
export type Gender = 'M' | 'F';
export type SyncStatus = 'local' | 'pending' | 'synced';
export type ThemeMode = 'light' | 'dark';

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
  transmutationMode: 'deped' | 'none' | 'custom';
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

export interface Assessment extends BaseEntity {
  classId: string;
  quarter: Quarter;
  categoryId: string;
  title: string;
  date: string;
  totalPoints: number;
  orderIndex: number;
}

export interface Submission extends BaseEntity {
  assessmentId: string;
  studentId: string;
  score: number | null;
  status: 'graded' | 'missing' | 'excused';
  scanMethod: 'manual' | 'omr' | 'ai';
}
