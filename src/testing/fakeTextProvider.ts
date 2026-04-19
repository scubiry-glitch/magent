// ============================================================
// AI Director Studio — Fake Text Provider
// 验收口径 A：fake text provider 返回固定 JSON / 固定文本
// 页面和 action 无需改动即可切换到真实 provider
// ============================================================

import type {
  TextGenerationProvider,
  TextTaskInput,
  TextGenerationResult,
  ProviderHealth,
  TextTaskType,
} from '../providers/providerTypes';

// ── Fake JSON 模板 ─────────────────────────────────────────

const FAKE_JSON_BY_TASK: Partial<Record<TextTaskType, Record<string, unknown>>> = {
  startup_generation: {
    hook: '这是一个关于身份与记忆的故事。',
    premise: '主角在一次意外后失去了所有记忆，必须在寻找真相的过程中重新认识自己。',
    world: '近未来赛博朋克都市，霓虹灯与潮湿的街道，高科技低生活的世界。',
    characterSeeds: [
      { name: '林远', role: '主角', motivation: '找回真实身份' },
      { name: '苏珊', role: '神秘引导者', motivation: '帮助主角恢复记忆' },
    ],
    sceneSeeds: [
      { id: 'seed-1', order: 1, title: '记忆碎片', goal: '建立主角困境', characters: '林远' },
      { id: 'seed-2', order: 2, title: '霓虹街头', goal: '展开世界观', characters: '林远, 苏珊' },
    ],
  },
  scene_outline: {
    title: '新场次',
    goal: '推进主角困境',
    conflict: '内心冲突与外部威胁交织',
    details: '场景设定在一个废弃的仓库中。',
    dialogue: '',
    visualAnchor: '镜头从地面开始缓缓上移。',
  },
  shot_generation: {
    shotNo: 'S01-01',
    description: '外景 城市全景 白天',
    framing: '全景',
    cameraMovement: '固定机位',
    cameraAngle: '平视',
    lensLanguage: '建立镜头',
    characterRefs: [],
    continuityNotes: '',
  },
  continuity_check: {
    riskLevel: 'pass',
    summary: '连续性检查通过，未发现明显偏差。',
    issues: [],
    affectedCharacterIds: [],
    affectedSceneIds: [],
    affectedShotIds: [],
    rebuildScope: 'none',
    rebuildPriority: [],
    minimalRepairActions: [],
    primaryRecommendedAction: null,
  },
};

// ── 辅助函数 ───────────────────────────────────────────────

function delay(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function randomId(): string {
  return Math.random().toString(36).slice(2, 10);
}

function sanitizePrompt(prompt: string): string {
  // 截取前 100 字符作为日志（不暴露完整内容）
  return prompt.slice(0, 100) + (prompt.length > 100 ? '...' : '');
}

// ── Fake Text Provider ─────────────────────────────────────

export function createFakeTextProvider(): TextGenerationProvider {
  return {
    id: 'fake',
    supportedModels: ['fake-text-model-v1'],
    supportsStructuredOutput: true,

    async generateJson<T>(input: TextTaskInput): Promise<TextGenerationResult<T>> {
      const start = Date.now();
      await delay(600 + Math.random() * 400);

      const template = FAKE_JSON_BY_TASK[input.taskType];
      const data = template ? { ...template } : { message: `Fake response for ${input.taskType}` };

      return {
        success: true,
        data: data as T,
        modelId: 'fake-text-model-v1',
        providerId: 'fake',
        finishReason: 'STOP',
        usage: { promptTokens: 50, completionTokens: 120, totalTokens: 170 },
        latencyMs: Date.now() - start,
      };
    },

    async generateText(input: TextTaskInput): Promise<TextGenerationResult<string>> {
      const start = Date.now();
      await delay(400 + Math.random() * 300);

      const texts: Record<TextTaskType, string> = {
        startup_generation: '【Fake】这是 AI 生成的启动结果（占位文本）。',
        character_seed: '【Fake】角色种子生成结果（占位文本）。',
        scene_outline: '【Fake】分场扩写内容（占位文本）。',
        scene_polish: '【Fake】分场润色结果（占位文本）。',
        shot_generation: '【Fake】镜头表生成结果（占位文本）。',
        continuity_check: '【Fake】连续性检查通过，无冲突。',
        roundtable_discussion: '【Fake】圆桌讨论结果（占位文本）。',
        director_judgment: '【Fake】导演判断意见（占位文本）。',
      };

      return {
        success: true,
        text: texts[input.taskType] ?? `Fake text response for ${input.taskType}`,
        modelId: 'fake-text-model-v1',
        providerId: 'fake',
        finishReason: 'STOP',
        usage: { promptTokens: 30, completionTokens: 80, totalTokens: 110 },
        latencyMs: Date.now() - start,
      };
    },

    async healthCheck(): Promise<ProviderHealth> {
      return {
        providerId: 'fake',
        status: 'healthy',
        latencyMs: 5,
        errorCount: 0,
        lastCheckedAt: new Date().toISOString(),
        testResult: { success: true, modelId: 'fake-text-model-v1' },
      };
    },
  };
}
