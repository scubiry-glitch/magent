// ============================================================
// AI Director Studio — Task Types
// Orchestration layer 的任务类型定义
// ============================================================

import type {
  TextTaskType,
  ImageTaskType,
  TextTaskInput,
  ImageTaskInput,
  ProviderId,
  ModelParams,
} from '../providers/providerTypes';
import type { AgentId } from '../types';

// ── 内部任务（Orchestration 层用） ────────────────────────────

export type OrchestrationTask =
  | { type: 'TEXT'; taskType: TextTaskType; input: TextTaskInput; agentId: AgentId }
  | { type: 'IMAGE'; taskType: ImageTaskType; input: ImageTaskInput };

export interface OrchestrationContext {
  projectId: string;
  agentId: AgentId;
  /** agent 路由策略（来自 AgentRoutingPolicy） */
  routingStrategy: 'default' | 'high_quality' | 'low_cost' | 'manual';
  /** 是否使用 fallback */
  useFallback: boolean;
  /** fallback provider id */
  fallbackProviderId?: ProviderId;
}

// ── Orchestrator 配置 ─────────────────────────────────────

export interface OrchestratorConfig {
  /** 默认 provider（可被 routingStrategy 覆盖） */
  defaultProvider: ProviderId;
  /** 每个 agent 默认使用的模型 */
  defaultModels: Partial<Record<AgentId, string>>;
  /** 每个 task type 默认 temperature */
  defaultTemperature: Partial<Record<TextTaskType, number>>;
  /** 每个 task type 默认 maxTokens */
  defaultMaxTokens: Partial<Record<TextTaskType, number>>;
}

// ── Orchestrator Result ────────────────────────────────────

export type OrchestrationResult<T> =
  | { success: true; data: T; providerId: ProviderId; modelId: string; latencyMs: number }
  | { success: false; error: string; retryable: boolean; providerId: ProviderId };

// ── 系统 Prompt 模板 ─────────────────────────────────────

export const SYSTEM_PROMPTS: Partial<Record<AgentId, string>> = {
  producer: '你是一个资深影视制片人，负责判断项目当前阶段、下一步建议和状态摘要。',
  director: '你是一个资深电影导演，负责风格锚定、方向取舍和导演判断。',
  writer_a: '你是一个专业编剧，负责分场骨架搭建、冲突设计和故事结构规划。',
  writer_b: '你是一个专业编辑，负责分场润色、对白精修和语言节奏调整。',
  cinematographer: '你是一个资深摄影指导，负责镜头表生成、景别建议和机位运动规划。',
  continuity: '你是一个连续性监督，负责跨版本一致性检测、风险评估和导出前阻断校验。',
};
