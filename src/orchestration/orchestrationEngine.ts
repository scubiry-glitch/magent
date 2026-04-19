// ============================================================
// AI Director Studio — Orchestration Engine
// 统一 Orchestration 层核心引擎
// Phase 2: 符合文档第 10 节 Orchestration Engine TS 草案
// ============================================================

import { useAppStore } from '../store';
import { getActiveTextProvider, getTextProviderForAgent, getActiveImageProvider, logRequest } from '../providers/providerRegistry';
import { parseAgentResponse } from '../contracts/agentContracts';
import { agentRegistry } from '../agents';
import { skillRegistry } from '../skills';
import { emitEventTool } from '../tools/system/emitEventTool';
import type {
  TextTaskType,
  ImageTaskType,
  TextTaskInput,
  ImageTaskInput,
  ProviderError,
  ProviderJsonResult,
  ImageGenerationResult,
} from '../providers/providerTypes';
import type { AgentId } from '../types';
import type { OrchestrationContext } from './taskTypes';

// ── Step Result 类型 ─────────────────────────────────────

export type StepStatus = 'success' | 'blocked' | 'failed';

export interface StepResult<T = unknown> {
  status: StepStatus;
  data?: T;
  reason?: string;
  stepId: string;
}

export interface WorkflowExecutionResult {
  workflowId: string;
  success: boolean;
  results: Record<string, StepResult>;
  finalStatus: StepStatus;
  error?: string;
}

// ── OrchestrationEngine ───────────────────────────────────

export class OrchestrationEngine {
  private stepResults: Record<string, StepResult> = {};

  /**
   * 执行一个 workflow
   * @param workflowId e.g. 'continuity_repair_flow', 'startup_flow', 'story_to_shots_flow'
   * @param payload 触发 payload
   * @returns WorkflowExecutionResult
   */
  async executeWorkflow(
    workflowId: string,
    payload: Record<string, unknown>
  ): Promise<WorkflowExecutionResult> {
    const { WORKFLOW_DEFINITIONS } = await import('./workflowRegistry');
    const definition = WORKFLOW_DEFINITIONS[workflowId];

    if (!definition) {
      return { workflowId, success: false, results: {}, finalStatus: 'failed', error: `Workflow not found: ${workflowId}` };
    }

    this.stepResults = {};
    let currentStepId: string | null = definition.steps[0]?.stepId ?? null;

    while (currentStepId && currentStepId !== 'workflow_end') {
      const step = definition.steps.find(s => s.stepId === currentStepId);
      if (!step) {
        return { workflowId, success: false, results: this.stepResults, finalStatus: 'failed', error: `Step not found: ${currentStepId}` };
      }

      const result = await this.executeStep(step, payload, this.stepResults);
      this.stepResults[step.stepId] = result;

      if (result.status === 'blocked') {
        currentStepId = step.onBlocked ?? null;
        continue;
      }
      if (result.status === 'failed') {
        currentStepId = step.onFailure ?? null;
        continue;
      }
      currentStepId = step.onSuccess ?? null;
    }

    return {
      workflowId,
      success: true,
      results: this.stepResults,
      finalStatus: 'success',
    };
  }

  /**
   * 执行单个 step
   * 1. 组装输入（inputBuilder）
   * 2. 校验 skill input
   * 3. 执行 agent + skill
   * 4. 校验 agent result
   * 5. 如 requiresHumanConfirm，返回 blocked
   */
  async executeStep(
    step: WorkflowStepDefinition,
    payload: Record<string, unknown>,
    previousResults: Record<string, StepResult>
  ): Promise<StepResult> {
    const agentDef = agentRegistry[step.agentName];
    if (!agentDef) {
      return { status: 'failed', reason: `Agent not found: ${step.agentName}`, stepId: step.stepId };
    }

    const skillDef = skillRegistry[step.skillName];
    if (!skillDef) {
      return { status: 'failed', reason: `Skill not found: ${step.skillName}`, stepId: step.stepId };
    }

    // 组装输入上下文
    const input = this.buildStepInput(step, payload, previousResults);

    // 执行 agent skill（通过 provider）
    const result = await this.executeAgentSkill(step.agentName, step.skillName, input);

    // 如需要人工确认
    if (skillDef.requiresHumanConfirm || step.requiresHumanConfirm) {
      return {
        status: 'blocked',
        data: result,
        reason: 'human_confirm_required',
        stepId: step.stepId,
      };
    }

    return { status: 'success', data: result, stepId: step.stepId };
  }

  /**
   * 组装 step 输入
   * 根据 inputBuilder 字段，从 payload + previousResults 构建
   */
  private buildStepInput(
    step: WorkflowStepDefinition,
    payload: Record<string, unknown>,
    previousResults: Record<string, StepResult>
  ): Record<string, unknown> {
    // 基础 payload 透传
    const base: Record<string, unknown> = {
      ...payload,
      _workflow: {
        stepId: step.stepId,
        agentName: step.agentName,
        skillName: step.skillName,
      },
    };

    // 从前置 step 结果注入
    for (const [key, ref] of Object.entries(step.fromPrevious ?? {})) {
      const prev = previousResults[ref.fromStep];
      if (prev?.data) {
        base[key] = prev.data;
      }
    }

    return base;
  }

  /**
   * 执行 agent + skill
   * 路由到对应 provider
   */
  private async executeAgentSkill(
    agentName: string,
    skillName: string,
    input: Record<string, unknown>
  ): Promise<unknown> {
    const store = useAppStore.getState();
    const agentId = agentName as AgentId;
    const projectId = (input.projectId as string) ?? store.currentProjectId ?? '';

    // 根据 skill 类型路由到不同执行路径
    switch (skillName) {
      case 'scene_outline_generation':
        return this.executeStructuredTextTask('scene_outline', agentId, projectId, input);
      case 'scene_text_polish':
        return this.executeStructuredTextTask('scene_polish', agentId, projectId, input);
      case 'shot_plan_generation':
        return this.executeStructuredTextTask('shot_generation', agentId, projectId, input);
      case 'continuity_check':
      case 'impact_analysis':
      case 'repair_scope_planning':
      case 'export_gate_validation':
        return this.executeStructuredTextTask('continuity_check', agentId, projectId, input);
      case 'character_image_generation':
        return this.executeImageTask(agentId, projectId, input);
      case 'readiness_check':
      case 'director_reconfirm_decision':
      default:
        return this.executeStructuredTextTask('director_judgment', agentId, projectId, input);
    }
  }

  /**
   * 执行文本结构化任务
   */
  private async executeStructuredTextTask(
    taskType: TextTaskType,
    agentId: AgentId,
    projectId: string,
    input: Record<string, unknown>
  ): Promise<unknown> {
    const store = useAppStore.getState();
    const agentCfg = store.getEffectiveAgentConfig(agentId);
    const modelId = agentCfg.modelId ?? 'fake-text';
    const systemPrompt = this.buildSystemPrompt(agentId, taskType);
    const userPrompt = this.buildUserPrompt(taskType, input);

    // 优先使用 agent 专属 API Key；无则回退全局 provider
    const agentProvider = getTextProviderForAgent({
      provider: agentCfg.provider,
      modelId,
      apiKey: agentCfg.apiKey,
      baseUrl: agentCfg.baseUrl,
    });
    const provider = agentProvider ?? getActiveTextProvider();
    if (!provider) throw new Error('无可用文本 provider');

    const rawResult = await provider.generateJson<unknown>({
      taskType,
      context: { projectId, agentId, systemPrompt, userPrompt },
    });

    if (!rawResult.success) {
      const err = rawResult as ProviderError;
      throw new Error(`Provider error: ${err.error} (${err.code})`);
    }

    const ok = rawResult as ProviderJsonResult<unknown>;
    const parseResult = parseAgentResponse(taskType, JSON.stringify(ok.data)) as { valid: boolean; errors: unknown[]; data: unknown };
    if (!parseResult.valid) {
      const errors = parseResult.errors.map((e: any) => `${e.path}: ${e.message}`).join('; ');
      throw new Error(`Contract validation failed: ${errors}`);
    }

    // 写事件（projectId 从 store 自动获取）
    emitEventTool({
      eventType: `run_${taskType}` as any,
      targetType: 'project',
      targetId: projectId,
      impactLevel: 'low',
    });

    return parseResult.data;
  }

  /**
   * 执行生图任务
   */
  private async executeImageTask(
    agentId: AgentId,
    projectId: string,
    input: Record<string, unknown>
  ): Promise<unknown> {
    const provider = getActiveImageProvider();
    if (!provider) throw new Error('无可用生图 provider');

    const rawResult = await provider.generateImages({
      taskType: 'character_candidate',
      characterId: input.characterId as string,
      prompt: input.prompt as string,
      negativePrompt: input.negativePrompt as string | undefined,
    });

    if (!rawResult.success) {
      const err = rawResult as ProviderError;
      throw new Error(`Image provider error: ${err.error}`);
    }

    const ok = rawResult as ImageGenerationResult;
    return { images: ok.images, providerId: ok.providerId, modelId: ok.modelId };
  }

  private buildSystemPrompt(agentId: AgentId, _taskType: TextTaskType): string {
    const prompts: Partial<Record<AgentId, string>> = {
      producer: '你是一个资深影视制片人，负责判断项目当前阶段、下一步建议和状态摘要。',
      director: '你是一个资深电影导演，负责风格锚定、方向取舍和导演判断。',
      writer_a: '你是一个专业编剧，负责分场骨架搭建、冲突设计和故事结构规划。',
      writer_b: '你是一个专业编辑，负责分场润色、对白精修和语言节奏调整。',
      cinematographer: '你是一个资深摄影指导，负责镜头表生成、景别建议和机位运动规划。',
      continuity: '你是一个连续性监督，负责跨版本一致性检测、风险评估和导出前阻断校验。',
    };
    return prompts[agentId] ?? '你是一个AI助手。';
  }

  private buildUserPrompt(taskType: TextTaskType, input: Record<string, unknown>): string {
    const templates: Partial<Record<TextTaskType, string>> = {
      startup_generation: `基于以下创意简述，生成故事前提、开场钩子、世界观描述和角色种子：${JSON.stringify(input)}`,
      scene_outline: `基于以下分场上下文，生成完整的分场扩写（目标、冲突、场景细节、视觉支点）：${JSON.stringify(input)}`,
      scene_polish: `对以下分场文本进行润色，保持核心事实不变，优化语言表达：${JSON.stringify(input)}`,
      shot_generation: `基于以下分场和角色上下文，生成镜头表（景别、机位运动、镜头语言、连续性备注）：${JSON.stringify(input)}`,
      continuity_check: `基于以下快照，判断连续性风险等级并列出问题：${JSON.stringify(input)}`,
      director_judgment: `基于以下证据，做出导演判断：${JSON.stringify(input)}`,
      character_seed: `基于以下角色设定，生成角色视觉参考图：${JSON.stringify(input)}`,
      roundtable_discussion: `基于以下议题，生成多方 Agent 的讨论意见：${JSON.stringify(input)}`,
    };
    return templates[taskType] ?? `请处理任务：${taskType}，输入：${JSON.stringify(input)}`;
  }
}

// ── Workflow Step 定义类型 ─────────────────────────────────

export interface WorkflowStepDefinition {
  stepId: string;
  agentName: string;
  skillName: string;
  requiresHumanConfirm?: boolean;
  onSuccess?: string | null;
  onBlocked?: string | null;
  onFailure?: string | null;
  /** 从前置 step 结果中注入的字段 */
  fromPrevious?: Record<string, { fromStep: string; field?: string }>;
}

// ── 全局实例 ─────────────────────────────────────────────

let _engine: OrchestrationEngine | null = null;

export function getOrchestrationEngine(): OrchestrationEngine {
  if (!_engine) _engine = new OrchestrationEngine();
  return _engine;
}

// ── 便捷入口 ─────────────────────────────────────────────

export async function executeWorkflowAction(
  workflowId: string,
  payload: Record<string, unknown>
): Promise<WorkflowExecutionResult> {
  const engine = getOrchestrationEngine();
  return engine.executeWorkflow(workflowId, payload);
}
