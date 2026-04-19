// ============================================================
// AI Director Studio — Orchestrator
// 统一 orchestration layer
// 功能：组装上下文 -> 选择 provider -> 控制任务 -> 校验输出 -> 写 event -> 触发 follow-up
// 失败时返回可解释错误，不污染项目事实
// ============================================================

import { useAppStore } from '../store';
import { getActiveTextProvider, getTextProviderForAgent, getActiveImageProvider, logRequest } from '../providers/providerRegistry';
import { parseAgentResponse } from '../contracts/agentContracts';
import type {
  TextTaskType,
  TextTaskInput,
  ImageTaskInput,
  ProviderError,
  ProviderJsonResult,
  ImageGenerationResult,
  GeneratedImage,
} from '../providers/providerTypes';
import type { OrchestrationTask, OrchestrationContext, OrchestrationResult } from './taskTypes';

// ── 用户 Prompt 模板 ────────────────────────────────────────

function buildUserPrompt(taskType: TextTaskType, context: Record<string, unknown>): string {
  const templates: Record<TextTaskType, string> = {
    startup_generation: `基于以下创意简述，生成故事前提，开场钩子，世界观描述和角色种子：${JSON.stringify(context)}`,
    scene_outline: `基于以下分场上下文，生成完整的分场扩写（目标、冲突、场景细节、视觉支点）：${JSON.stringify(context)}`,
    scene_polish: `对以下分场文本进行润色，保持核心事实不变，优化语言表达：${JSON.stringify(context)}`,
    shot_generation: `基于以下分场和角色上下文，生成镜头表（景别、机位运动、镜头语言、连续性备注）：${JSON.stringify(context)}`,
    continuity_check: `基于以下快照，判断连续性风险等级并列出问题：${JSON.stringify(context)}`,
    character_seed: `基于以下角色设定，生成角色视觉参考图：${JSON.stringify(context)}`,
    roundtable_discussion: `基于以下议题，生成多方 Agent 的讨论意见：${JSON.stringify(context)}`,
    director_judgment: `基于以下证据，做出导演判断：${JSON.stringify(context)}`,
  };
  return templates[taskType] ?? `请处理任务：${taskType}`;
}

// ── 核心 orchestrator ─────────────────────────────────────

export async function runOrchestration<T>(
  task: OrchestrationTask,
  context: OrchestrationContext
): Promise<OrchestrationResult<T>> {
  const store = useAppStore.getState();
  const { projectId } = context;
  const start = Date.now();

  if (task.type === 'TEXT') {
    const agentCfg = store.getEffectiveAgentConfig(task.agentId);
    const modelId = agentCfg.modelId ?? 'fake-text';
    const systemPrompt = String(task.input.context?.systemPrompt ?? '');
    const userPrompt = buildUserPrompt(task.taskType, task.input.context as unknown as Record<string, unknown>);

    // 优先使用 agent 专属 API Key；无则回退全局 provider
    const agentProvider = getTextProviderForAgent({
      provider: agentCfg.provider,
      modelId,
      apiKey: agentCfg.apiKey,
      baseUrl: agentCfg.baseUrl,
    });
    const provider = agentProvider ?? getActiveTextProvider();
    if (!provider) {
      return { success: false, error: '无可用文本 provider', retryable: false, providerId: 'fake' };
    }

    const rawResult = await provider.generateJson<T>({
      taskType: task.taskType,
      context: {
        projectId,
        agentId: task.agentId,
        systemPrompt,
        userPrompt,
      },
      overrides: task.input.overrides,
    });

    // 检查是否失败
    if (!rawResult.success) {
      const err = rawResult as ProviderError;
      logRequest({
        id: crypto.randomUUID(),
        timestamp: new Date().toISOString(),
        providerId: 'fake',
        taskType: task.taskType,
        modelId,
        sanitizedPrompt: userPrompt.slice(0, 100),
        latencyMs: Date.now() - start,
        success: false,
        errorCode: err.code,
        errorMessage: err.error,
      });

      if (context.useFallback && context.fallbackProviderId) {
        return runOrchestration<T>(task, { ...context, useFallback: false });
      }

      return {
        success: false,
        error: err.error,
        retryable: err.retryable,
        providerId: 'fake',
      };
    }

    // 成功结果
    const ok = rawResult as ProviderJsonResult<T>;
    const parseResult = parseAgentResponse(task.taskType, JSON.stringify(ok.data)) as { valid: boolean; errors: Array<{path: string; message: string}>; data?: T };

    if (!parseResult.valid) {
      const errors = parseResult.errors.map(e => `${e.path}: ${e.message}`).join('; ');
      logRequest({
        id: crypto.randomUUID(),
        timestamp: new Date().toISOString(),
        providerId: ok.providerId,
        taskType: task.taskType,
        modelId,
        sanitizedPrompt: userPrompt.slice(0, 100),
        latencyMs: Date.now() - start,
        success: false,
        errorCode: 'PARSE_ERROR',
        errorMessage: `Contract 校验失败：${errors}`,
      });
      return {
        success: false,
        error: `Contract 校验失败：${errors}`,
        retryable: false,
        providerId: ok.providerId,
      };
    }

    logRequest({
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      providerId: ok.providerId,
      taskType: task.taskType,
      modelId,
      sanitizedPrompt: userPrompt.slice(0, 100),
      latencyMs: Date.now() - start,
      success: true,
    });

    return {
      success: true,
      data: parseResult.data as T,
      providerId: ok.providerId,
      modelId,
      latencyMs: Date.now() - start,
    };
  }

  // IMAGE task
  const imageProvider = getActiveImageProvider();
  if (!imageProvider) {
    return { success: false, error: '无可用生图 provider', retryable: false, providerId: 'fake' };
  }

  const modelId = store.getEffectiveAgentConfig('cinematographer').modelId ?? 'fake-image';
  const rawResult = await imageProvider.generateImages({
    taskType: task.input.taskType,
    characterId: task.input.characterId,
    prompt: task.input.prompt,
    negativePrompt: task.input.negativePrompt,
    overrides: task.input.overrides,
  });

  if (!rawResult.success) {
    const err = rawResult as ProviderError;
    logRequest({
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      providerId: 'fake',
      taskType: task.input.taskType,
      modelId,
      sanitizedPrompt: task.input.prompt.slice(0, 100),
      latencyMs: Date.now() - start,
      success: false,
      errorCode: err.code,
      errorMessage: err.error,
    });
    return {
      success: false,
      error: err.error,
      retryable: err.retryable,
      providerId: 'fake',
    };
  }

  const ok = rawResult as ImageGenerationResult;
  logRequest({
    id: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
    providerId: 'fake',
    taskType: task.input.taskType,
    modelId,
    sanitizedPrompt: task.input.prompt.slice(0, 100),
    latencyMs: Date.now() - start,
    success: true,
  });

  return {
    success: true,
    data: { images: ok.images } as unknown as T,
    providerId: 'fake',
    modelId,
    latencyMs: Date.now() - start,
  };
}
