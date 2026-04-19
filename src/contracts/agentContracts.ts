// ============================================================
// AI Director Studio — Agent Contracts
// 每个 Agent 的 request schema + response schema + safe parse
// 验收口径 2：结构化 JSON 校验
// ============================================================

import type { SafeParseResult } from './validators';
import type { TextTaskType } from '../providers/providerTypes';
import type { ValidationErrorCode } from './validators';

/**
 * 在调用 LLM 时附加与 parseAgentResponse 一致的 JSON 形状说明，避免模型使用中文键名或多余包装层导致契约校验失败。
 */
export function appendJsonContractShapeToUserPrompt(
  taskType: TextTaskType,
  userPrompt: string
): string {
  const hint = JSON_CONTRACT_SHAPE_HINTS[taskType];
  if (!hint) return userPrompt;
  const base = userPrompt.trim();
  return base ? `${base}\n\n${hint}` : hint;
}

const JSON_CONTRACT_SHAPE_HINTS: Partial<Record<TextTaskType, string>> = {
  startup_generation: [
    '【JSON 契约】只输出一个 JSON 对象，顶层键名必须严格为英文 camelCase，且不得嵌套在 data/result/output 等字段下：',
    '- "hook": string（开场钩子）',
    '- "premise": string（故事前提）',
    '- "world": string（世界观简述）',
    '- "characterSeeds": 数组（至少 1 项），元素形如 { "name": string, "role"?: string, "motivation"?: string }',
    '- "sceneSeeds": 数组（至少 1 项），元素形如 { "id": string, "order": number, "title": string, "goal"?: string, "characters"?: string }',
  ].join('\n'),
  scene_outline: [
    '【JSON 契约】只输出一个 JSON 对象，顶层键：',
    '- "title": string',
    '- "goal": string',
    '- "conflict": string',
    '可选："details", "dialogue", "visualAnchor"（均为 string）。',
  ].join('\n'),
  continuity_check: [
    '【JSON 契约】只输出一个 JSON 对象：',
    '- "riskLevel": 字符串，取值仅限 "pass" | "watch" | "warning" | "block" 之一',
    '- "summary": string',
    '- "issues": 数组；每项含 issueId, type, riskLevel, summary, affectedCharacterIds, affectedSceneIds, affectedShotIds（数组），可选 recommendedActions（字符串数组）',
  ].join('\n'),
  shot_generation: [
    '【JSON 契约】只输出一个 JSON 对象，顶层键：',
    '- "shotNo": string',
    '- "description": string',
    '- "framing": string',
    '可选：cameraMovement, cameraAngle, lensLanguage, characterRefs（字符串数组）, continuityNotes。',
  ].join('\n'),
};

// ── Startup Generation ────────────────────────────────────

export interface StartupGenerationOutput {
  hook: string;
  premise: string;
  world: string;
  characterSeeds: Array<{ name: string; role?: string; motivation?: string }>;
  sceneSeeds: Array<{ id: string; order: number; title: string; goal?: string; characters?: string }>;
}

function parseStartupGeneration(raw: string): SafeParseResult<StartupGenerationOutput> {
  let obj: unknown;
  try {
    obj = JSON.parse(raw);
  } catch {
    return { valid: false, errors: [{ path: '', message: 'Invalid JSON', code: 'PARSE_ERROR' }] };
  }
  if (typeof obj !== 'object' || obj === null) {
    return { valid: false, errors: [{ path: '', message: 'Expected object', code: 'WRONG_TYPE' }] };
  }
  const r = obj as Record<string, unknown>;
  const errors: Array<{ path: string; message: string; code: ValidationErrorCode }> = [];

  if (typeof r.hook !== 'string') errors.push({ path: 'hook', message: 'Expected string', code: 'WRONG_TYPE' });
  if (typeof r.premise !== 'string') errors.push({ path: 'premise', message: 'Expected string', code: 'WRONG_TYPE' });
  if (typeof r.world !== 'string') errors.push({ path: 'world', message: 'Expected string', code: 'WRONG_TYPE' });
  if (!Array.isArray(r.characterSeeds)) errors.push({ path: 'characterSeeds', message: 'Expected array', code: 'WRONG_TYPE' });
  else if (r.characterSeeds.length < 1) errors.push({ path: 'characterSeeds', message: 'At least 1 item required', code: 'EMPTY_ARRAY' });
  if (!Array.isArray(r.sceneSeeds)) errors.push({ path: 'sceneSeeds', message: 'Expected array', code: 'WRONG_TYPE' });
  else if (r.sceneSeeds.length < 1) errors.push({ path: 'sceneSeeds', message: 'At least 1 item required', code: 'EMPTY_ARRAY' });

  if (errors.length > 0) return { valid: false, errors };
  return { valid: true, data: r as unknown as StartupGenerationOutput, warnings: [] };
}

// ── Continuity Check ─────────────────────────────────────

export interface ContinuityCheckOutput {
  riskLevel: 'pass' | 'watch' | 'warning' | 'block';
  summary: string;
  issues: Array<{
    issueId: string;
    type: string;
    riskLevel: string;
    summary: string;
    affectedCharacterIds: string[];
    affectedSceneIds: string[];
    affectedShotIds: string[];
    recommendedActions?: string[];
  }>;
}

function parseContinuityCheck(raw: string): SafeParseResult<ContinuityCheckOutput> {
  let obj: unknown;
  try {
    obj = JSON.parse(raw);
  } catch {
    return { valid: false, errors: [{ path: '', message: 'Invalid JSON', code: 'PARSE_ERROR' }] };
  }
  if (typeof obj !== 'object' || obj === null) {
    return { valid: false, errors: [{ path: '', message: 'Expected object', code: 'WRONG_TYPE' }] };
  }
  const r = obj as Record<string, unknown>;
  const errors: Array<{ path: string; message: string; code: ValidationErrorCode }> = [];
  const validRiskLevels = ['pass', 'watch', 'warning', 'block'];

  if (typeof r.riskLevel !== 'string' || !validRiskLevels.includes(r.riskLevel)) {
    errors.push({ path: 'riskLevel', message: `Expected one of ${validRiskLevels.join(', ')}`, code: 'INVALID_ENUM' });
  }
  if (typeof r.summary !== 'string') errors.push({ path: 'summary', message: 'Expected string', code: 'WRONG_TYPE' });
  if (!Array.isArray(r.issues)) errors.push({ path: 'issues', message: 'Expected array', code: 'WRONG_TYPE' });

  if (errors.length > 0) return { valid: false, errors };
  return { valid: true, data: r as unknown as ContinuityCheckOutput, warnings: [] };
}

// ── Scene Outline ─────────────────────────────────────────

export interface SceneOutlineOutput {
  title: string;
  goal: string;
  conflict: string;
  details?: string;
  dialogue?: string;
  visualAnchor?: string;
}

function parseSceneOutline(raw: string): SafeParseResult<SceneOutlineOutput> {
  let obj: unknown;
  try {
    obj = JSON.parse(raw);
  } catch {
    return { valid: false, errors: [{ path: '', message: 'Invalid JSON', code: 'PARSE_ERROR' }] };
  }
  if (typeof obj !== 'object' || obj === null) {
    return { valid: false, errors: [{ path: '', message: 'Expected object', code: 'WRONG_TYPE' }] };
  }
  const r = obj as Record<string, unknown>;
  const errors: Array<{ path: string; message: string; code: ValidationErrorCode }> = [];

  if (typeof r.title !== 'string') errors.push({ path: 'title', message: 'Expected string', code: 'WRONG_TYPE' });
  if (typeof r.goal !== 'string') errors.push({ path: 'goal', message: 'Expected string', code: 'WRONG_TYPE' });
  if (typeof r.conflict !== 'string') errors.push({ path: 'conflict', message: 'Expected string', code: 'WRONG_TYPE' });

  if (errors.length > 0) return { valid: false, errors };
  return { valid: true, data: r as unknown as SceneOutlineOutput, warnings: [] };
}

// ── Shot Generation ────────────────────────────────────────

export interface ShotGenerationOutput {
  shotNo: string;
  description: string;
  framing: string;
  cameraMovement?: string;
  cameraAngle?: string;
  lensLanguage?: string;
  characterRefs?: string[];
  continuityNotes?: string;
}

function parseShotGeneration(raw: string): SafeParseResult<ShotGenerationOutput> {
  let obj: unknown;
  try {
    obj = JSON.parse(raw);
  } catch {
    return { valid: false, errors: [{ path: '', message: 'Invalid JSON', code: 'PARSE_ERROR' }] };
  }
  if (typeof obj !== 'object' || obj === null) {
    return { valid: false, errors: [{ path: '', message: 'Expected object', code: 'WRONG_TYPE' }] };
  }
  const r = obj as Record<string, unknown>;
  const errors: Array<{ path: string; message: string; code: ValidationErrorCode }> = [];

  if (typeof r.shotNo !== 'string') errors.push({ path: 'shotNo', message: 'Expected string', code: 'WRONG_TYPE' });
  if (typeof r.description !== 'string') errors.push({ path: 'description', message: 'Expected string', code: 'WRONG_TYPE' });
  if (typeof r.framing !== 'string') errors.push({ path: 'framing', message: 'Expected string', code: 'WRONG_TYPE' });

  if (errors.length > 0) return { valid: false, errors };
  return { valid: true, data: r as unknown as ShotGenerationOutput, warnings: [] };
}

// ── 统一 parser 调度 ───────────────────────────────────────

export function parseAgentResponse(
  taskType: TextTaskType,
  raw: string
): SafeParseResult<unknown> {
  switch (taskType) {
    case 'startup_generation':
      return parseStartupGeneration(raw);
    case 'continuity_check':
      return parseContinuityCheck(raw);
    case 'scene_outline':
      return parseSceneOutline(raw);
    case 'shot_generation':
      return parseShotGeneration(raw);
    default:
      try {
        return { valid: true, data: JSON.parse(raw), warnings: [] };
      } catch {
        return { valid: false, errors: [{ path: '', message: 'Invalid JSON', code: 'PARSE_ERROR' }] };
      }
  }
}
