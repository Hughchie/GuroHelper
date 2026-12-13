import type { AiProvider, ScannedAnswerDetail } from '../../types/models';
import type { AnonymizedStudentMetrics } from './privacy';

export interface AiProviderPreset {
  provider: AiProvider;
  label: string;
  shortLabel: string;
  description: string;
  defaultModel: string;
  suggestedModels: string[];
  defaultBaseUrl: string;
  requiresApiKey: boolean;
}

export interface AiImagePart {
  dataUrl: string;
}

export interface AiChatPayload {
  systemPrompt?: string;
  userPrompt: string;
  images?: AiImagePart[];
  temperature?: number;
  maxTokens?: number;
  expectJson?: boolean;
  timeoutMs?: number;
  signal?: AbortSignal;
}

export interface AiCallResult {
  text: string;
  provider: AiProvider;
  model: string;
  latencyMs: number;
}

export interface AiConnectionTestResult {
  ok: boolean;
  message: string;
  latencyMs: number;
  provider: AiProvider;
  model: string;
}

export interface VisionScanResult {
  maskedImageDataUrl: string;
  detectedStudentNumber: number | null;
  answers: ScannedAnswerDetail[];
  totalScore: number;
  maxScore: number;
  flaggedCount: number;
  notes: string;
  provider: AiProvider;
  model: string;
}

export interface AiNarrativeRemarkResult {
  remark: string;
  rawTemplate: string;
  anonymizedMetrics: AnonymizedStudentMetrics;
  provider: AiProvider;
  model: string;
}
