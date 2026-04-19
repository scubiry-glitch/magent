// ============================================================
// AI Director Studio — SiliconFlow Image Provider
// 生图 provider：调用 SiliconFlow API 使用 FLUX/Kolors/Qwen 等模型生成图片
// 文档：https://docs.siliconflow.cn/cn/api-reference/images/images-generations
// ============================================================

import type {
  ImageGenerationProvider,
  ImageTaskInput,
  ImageResult,
  ProviderHealth,
  GeneratedImage,
} from './providerTypes';

// ── 常量 ────────────────────────────────────────────────────

function randomId(): string {
  return Math.random().toString(36).slice(2, 10);
}

interface SiliconFlowConfig {
  apiKey?: string;
  baseUrl?: string;
}

// SiliconFlow API 根地址（不含 /v1，与下方 `${baseUrl}/v1/images/generations` 拼接）
const SILICONFLOW_API_BASE = 'https://api.siliconflow.cn';

/** SiliconFlow 文生图模型元数据 */
export interface SiliconFlowModelMeta {
  /** UI 显示名称 */
  label: string;
  /** API 模型 ID */
  apiModel: string;
  /** 简要说明 */
  description: string;
  /** 是否支持 negative_prompt */
  supportsNegativePrompt: boolean;
  /** 是否支持 num_inference_steps */
  supportsNumInferenceSteps: boolean;
  /** 是否支持 guidance_scale */
  supportsGuidanceScale: boolean;
  /** 是否使用 width/height 而非 image_size */
  usesWidthHeight: boolean;
  /** 是否支持 batch_size */
  supportsBatchSize: boolean;
  /** 推荐推理步数 */
  recommendedSteps: number;
  /** 推荐引导强度 */
  recommendedGuidance: number;
}

/** SiliconFlow 文生图模型元数据（基于官方文档 2026-03）
 *  文档：https://docs.siliconflow.cn/cn/api-reference/images/images-generations
 *  模型广场：https://cloud.siliconflow.cn/sft-d29cs9gh3vvc73c59kb0/models?types=to-image
 */
export const SILICONFLOW_IMAGE_MODELS: SiliconFlowModelMeta[] = [
  // ── Kolors 系列（快手可图）— 文档确认支持 ─────────────────
  {
    label: 'Kwai-Kolors',
    apiModel: 'Kwai-Kolors/Kolors',
    description: '快手 Kolors 模型，支持批量生成，文档示例模型',
    supportsNegativePrompt: true,
    supportsNumInferenceSteps: true,
    supportsGuidanceScale: true,
    usesWidthHeight: false,
    supportsBatchSize: true,
    recommendedSteps: 20,
    recommendedGuidance: 7.5,
  },
  {
    label: 'Kwai-Kolors-Distill',
    apiModel: 'Kwai-Kolors/Kolors-Distill',
    description: 'Kolors 蒸馏加速版',
    supportsNegativePrompt: true,
    supportsNumInferenceSteps: true,
    supportsGuidanceScale: true,
    usesWidthHeight: false,
    supportsBatchSize: true,
    recommendedSteps: 20,
    recommendedGuidance: 7.5,
  },

  // ── 通义千问系列 — 文档确认支持 ───────────────────────────
  {
    label: 'Qwen-Image-Edit',
    apiModel: 'Qwen/Qwen-Image-Edit-2509',
    description: '通义千问图像生成，支持 cfg 参数（需 >1）',
    supportsNegativePrompt: false,
    supportsNumInferenceSteps: true,
    supportsGuidanceScale: false,
    usesWidthHeight: false,
    supportsBatchSize: false,
    recommendedSteps: 50,
    recommendedGuidance: 4.0,
  },

  // ── FLUX 系列 — 模型广场有，需账号有权限才可调用 ──────────
  {
    label: 'FLUX.1 [schnell]',
    apiModel: 'black-forest-labs/FLUX.1-schnell',
    description: 'FLUX 极速版，4 步生成（需账号有权限）',
    supportsNegativePrompt: true,
    supportsNumInferenceSteps: false,
    supportsGuidanceScale: false,
    usesWidthHeight: false,
    supportsBatchSize: false,
    recommendedSteps: 4,
    recommendedGuidance: 7.5,
  },
  {
    label: 'FLUX.1 [dev]',
    apiModel: 'black-forest-labs/FLUX.1-dev',
    description: 'FLUX 开发版（需账号有权限）',
    supportsNegativePrompt: false,
    supportsNumInferenceSteps: true,
    supportsGuidanceScale: false,
    usesWidthHeight: false,
    supportsBatchSize: false,
    recommendedSteps: 28,
    recommendedGuidance: 7.5,
  },
];

/** UI 下拉列表使用的简化模型名 → API 模型名映射（兼容旧版本） */
const LEGACY_MODEL_ID_MAP: Record<string, string> = {
  'FLUX.1-schnell': 'black-forest-labs/FLUX.1-schnell',
  'FLUX.1-dev':     'black-forest-labs/FLUX.1-dev',
};

/** API 模型名 → SiliconFlowModelMeta */
const MODEL_META_MAP = new Map<string, SiliconFlowModelMeta>(
  SILICONFLOW_IMAGE_MODELS.map(m => [m.apiModel, m])
);

/** UI 模型标签 → SiliconFlowModelMeta（包含旧名称兼容） */
const LABEL_TO_META = new Map<string, SiliconFlowModelMeta>();

// 先加入所有新模型标签
for (const m of SILICONFLOW_IMAGE_MODELS) {
  LABEL_TO_META.set(m.label, m);
}
// 再加入旧名称兼容映射
LABEL_TO_META.set('FLUX.1-schnell', LABEL_TO_META.get('FLUX.1 [schnell]')!);
LABEL_TO_META.set('FLUX.1-dev',     LABEL_TO_META.get('FLUX.1 [dev]')!);

/** 获取模型元数据，优先用标签查，其次用 API 模型名 */
export function getModelMeta(modelIdOrLabel: string): SiliconFlowModelMeta | undefined {
  return LABEL_TO_META.get(modelIdOrLabel)
    ?? MODEL_META_MAP.get(modelIdOrLabel)
    ?? MODEL_META_MAP.get(LEGACY_MODEL_ID_MAP[modelIdOrLabel] ?? '');
}

/** UI 显示用模型选项（包含分组标签） */
export const SILICONFLOW_UI_MODELS = [
  { group: 'Kolors 系列（快手）', items: [
    'Kwai-Kolors',
    'Kwai-Kolors-Distill',
  ]},
  { group: '通义千问系列', items: [
    'Qwen-Image-Edit',
  ]},
  { group: 'FLUX 系列（需账号有权限）', items: [
    'FLUX.1 [schnell]',
    'FLUX.1 [dev]',
  ]},
];

/** 扁平化所有 UI 模型名 */
export const SILICONFLOW_SUPPORTED_MODELS = SILICONFLOW_IMAGE_MODELS.map(m => m.label);

export type SiliconFlowModel = (typeof SILICONFLOW_SUPPORTED_MODELS)[number];

// ── 动态模型列表缓存 ────────────────────────────────────────

interface CachedModelList {
  models: string[];
  fetchedAt: number;
}

const _modelListCache: CachedModelList | null = null;
const MODEL_LIST_CACHE_TTL_MS = 5 * 60 * 1000; // 5 分钟缓存

/** 与 README / .env 占位符一致时不应发往接口，否则会 401 */
function isSiliconFlowPlaceholderKey(k: string): boolean {
  const t = k.trim().toLowerCase();
  if (!t) return true;
  if (t.includes('your-siliconflow')) return true;
  if (t === 'sk-...' || t === 'placeholder') return true;
  return false;
}

/** 优先使用页面填写，其次环境变量；占位符视为未配置 */
function resolveSiliconFlowApiKey(config?: SiliconFlowConfig): string {
  const fromConfig = config?.apiKey?.trim() ?? '';
  const fromEnv = (
    (import.meta as unknown as { env: Record<string, string> }).env?.VITE_SILICONFLOW_API_KEY ?? ''
  ).trim();
  const key = fromConfig || fromEnv;
  if (isSiliconFlowPlaceholderKey(key)) return '';
  return key;
}

/** 供 registry / UI 判断：是否存在可用的 Key（非占位符） */
export function siliconFlowHasUsableApiKey(override?: string): boolean {
  return resolveSiliconFlowApiKey({ apiKey: override }).length > 0;
}

function extractSiliconFlowErrorBody(errBody: unknown): string {
  if (!errBody || typeof errBody !== 'object') return '';
  const o = errBody as Record<string, unknown>;
  const parts = [o.message, o.error, o.msg, o.detail]
    .map(v => (typeof v === 'string' ? v : ''))
    .filter(Boolean);
  if (typeof o.data === 'string' && o.data) parts.push(o.data);
  return parts.join(' — ') || '';
}

function formatApiFailure(status: number, errBody: unknown, rawText: string): string {
  const fromJson = extractSiliconFlowErrorBody(errBody);
  const detail = fromJson || rawText?.trim() || `HTTP ${status}`;
  if (status === 401) {
    return `${detail}。401 未授权：API Key 无效、过期或未正确传入。请到 SiliconFlow 控制台复制完整 Key；若只在 .env.local 填写，请替换占位符并把 Key 粘到角色页输入框；注意前后不要多空格。`;
  }
  return detail;
}

/** 解析 UI 模型 ID → API 模型名（支持新旧两种格式） */
function resolveApiModel(uiModelId: string): string {
  const meta = getModelMeta(uiModelId);
  if (meta) return meta.apiModel;
  // 兜底：旧版硬编码映射（兼容）
  return LEGACY_MODEL_ID_MAP[uiModelId] ?? uiModelId;
}

// UI 尺寸选项 → SiliconFlow 有效尺寸映射
const SIZE_MAP: Record<string, string> = {
  '512x512':   '512x512',
  '768x768':   '768x768',
  '1024x1024': '1024x1024',
  // 竖图：角色肖像用 768x1024（接近 2:3 比例）
  '1024x1792': '768x1024',
  // 横图
  '1792x1024': '1024x576',
};

function mapSizeToApi(rawSize: string): string {
  return SIZE_MAP[rawSize] ?? '1024x1024';
}

/**
 * 判断模型是否支持 num_inference_steps 参数（基于元数据）
 */
function supportsNumInferenceSteps(apiModel: string): boolean {
  const meta = MODEL_META_MAP.get(apiModel);
  return meta?.supportsNumInferenceSteps ?? false;
}

/**
 * 判断模型是否支持 negative_prompt 参数（基于元数据）
 */
function supportsNegativePrompt(apiModel: string): boolean {
  const meta = MODEL_META_MAP.get(apiModel);
  return meta?.supportsNegativePrompt ?? false;
}

/**
 * 判断模型是否使用 width/height 而非 image_size（基于元数据）
 */
function usesWidthHeight(apiModel: string): boolean {
  const meta = MODEL_META_MAP.get(apiModel);
  return meta?.usesWidthHeight ?? false;
}

/**
 * 判断模型是否支持 batch_size（Kolors 系列）
 */
function supportsBatchSize(apiModel: string): boolean {
  const meta = MODEL_META_MAP.get(apiModel);
  return meta?.supportsBatchSize ?? false;
}

/**
 * 判断模型是否支持 guidance_scale（Kolors 系列）
 */
function supportsGuidanceScale(apiModel: string): boolean {
  const meta = MODEL_META_MAP.get(apiModel);
  return meta?.supportsGuidanceScale ?? false;
}

/**
 * 创建 SiliconFlow 生图 Provider
 * 支持所有 FLUX / Kolors / Qwen 等模型，通过 SiliconFlow API 调用
 */
export function createSiliconFlowImageProvider(config?: SiliconFlowConfig): ImageGenerationProvider {
  const apiKey = resolveSiliconFlowApiKey(config);
  const baseUrl = config?.baseUrl ?? SILICONFLOW_API_BASE;

  let lastModelId = 'Kwai-Kolors';

  async function callSiliconFlowAPI(params: {
    model: string;
    prompt: string;
    imageSize: string;
    negativePrompt?: string;
    seed?: number;
    numInferenceSteps?: number;
    guidanceScale?: number;
    batchSize?: number;
  }): Promise<{ images: Array<{ url?: string; base64?: string }>; seed?: number }> {
    const url = `${baseUrl}/v1/images/generations`;
    const apiModel = resolveApiModel(params.model);

    // 获取模型元数据
    const modelMeta = getModelMeta(params.model);

    // 构建请求体（根据模型不同参数组合不同）
    const body: Record<string, unknown> = {
      model: apiModel,
      prompt: params.prompt,
    };

    // FLUX-1.1-pro 等特定模型使用 width/height 整数（当前模型均使用 image_size）
    if (usesWidthHeight(apiModel)) {
      const [w, h] = params.imageSize.split('x').map(Number);
      body.width = Math.min(w, 1440);
      body.height = Math.min(h, 1440);
    } else {
      body.image_size = params.imageSize;
    }

    if (params.negativePrompt && supportsNegativePrompt(apiModel)) {
      body.negative_prompt = params.negativePrompt;
    }
    if (params.seed !== undefined) {
      body.seed = params.seed;
    }
    if (params.numInferenceSteps !== undefined && supportsNumInferenceSteps(apiModel)) {
      body.num_inference_steps = params.numInferenceSteps;
    }
    if (params.guidanceScale !== undefined && supportsGuidanceScale(apiModel)) {
      body.guidance_scale = params.guidanceScale;
    }
    if (params.batchSize !== undefined && supportsBatchSize(apiModel)) {
      body.batch_size = params.batchSize;
    }

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const status = response.status;
      let rawText = '';
      let parsed: unknown = null;
      try {
        rawText = await response.text();
        parsed = rawText ? JSON.parse(rawText) : null;
      } catch {
        parsed = null;
      }
      throw new Error(formatApiFailure(status, parsed, rawText));
    }

    const data = await response.json();
    return data;
  }

  /** 用单个模型做 health check */
  async function checkSingleModel(modelLabel: string): Promise<{
    ok: boolean;
    status: number;
    errorDetail: string;
    triedLabel: string;
  }> {
    const apiModel = resolveApiModel(modelLabel);
    const meta = getModelMeta(modelLabel);
    const size = meta?.usesWidthHeight ? '512x512' : '512x512';
    const body: Record<string, unknown> = {
      model: apiModel,
      prompt: 'health check',
    };
    if (meta?.usesWidthHeight) {
      body.width = 512;
      body.height = 512;
    } else {
      body.image_size = size;
    }
    if (meta?.supportsGuidanceScale && meta?.recommendedGuidance) {
      body.guidance_scale = meta.recommendedGuidance;
    }
    if (meta?.supportsNumInferenceSteps && meta?.recommendedSteps) {
      body.num_inference_steps = meta.recommendedSteps;
    }

    const resp = await fetch(`${baseUrl}/v1/images/generations`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    if (resp.ok) {
      return { ok: true, status: resp.status, errorDetail: '', triedLabel: modelLabel };
    }

    const raw = await resp.text();
    let parsed: unknown = null;
    try { parsed = raw ? JSON.parse(raw) : null; } catch { /* ignore */ }
    const detail = extractSiliconFlowErrorBody(parsed) || raw.trim() || `HTTP ${resp.status}`;
    return { ok: false, status: resp.status, errorDetail: detail, triedLabel: modelLabel };
  }

  async function runHealthCheck(): Promise<ProviderHealth> {
    const start = Date.now();

    if (!apiKey) {
      return {
        providerId: 'siliconflow',
        status: 'unavailable',
        latencyMs: Date.now() - start,
        errorCount: 0,
        lastCheckedAt: new Date().toISOString(),
        testResult: { success: false, error: 'API Key 未配置' },
      };
    }

    const candidates = [
      lastModelId,
      'Kwai-Kolors',
      'Qwen-Image-Edit',
      'FLUX.1 [schnell]',
      'FLUX.1 [dev]',
    ].filter((v, i, a) => v && a.indexOf(v) === i);

    for (const modelLabel of candidates) {
      try {
        const result = await checkSingleModel(modelLabel);

        if (result.ok) {
          return {
            providerId: 'siliconflow',
            status: 'healthy',
            latencyMs: Date.now() - start,
            errorCount: 0,
            lastCheckedAt: new Date().toISOString(),
            testResult: { success: true, modelId: modelLabel },
          };
        }

        if (result.status === 403 && /model.*disabled|disabled.*model|forbidden/i.test(result.errorDetail)) {
          console.warn(`[SiliconFlow] Model "${modelLabel}" disabled (403), trying next model...`);
          continue;
        }

        return {
          providerId: 'siliconflow',
          status: 'unavailable',
          latencyMs: Date.now() - start,
          errorCount: 1,
          lastCheckedAt: new Date().toISOString(),
          testResult: { success: false, error: `${result.status}: ${result.errorDetail}` },
        };
      } catch (err) {
        return {
          providerId: 'siliconflow',
          status: 'unavailable',
          latencyMs: Date.now() - start,
          errorCount: 1,
          lastCheckedAt: new Date().toISOString(),
          testResult: {
            success: false,
            error: err instanceof Error ? err.message : '网络连接失败',
          },
        };
      }
    }

    return {
      providerId: 'siliconflow',
      status: 'unavailable',
      latencyMs: Date.now() - start,
      errorCount: candidates.length,
      lastCheckedAt: new Date().toISOString(),
      testResult: {
        success: false,
        error: `所有文生图模型均被禁用（403 Forbidden）。可能是账号未实名或模型权限不足，请前往 SiliconFlow 控制台检查。`,
      },
    };
  }

  return {
    id: 'siliconflow',
    supportedModels: [...SILICONFLOW_SUPPORTED_MODELS],

    async generateImages(input: ImageTaskInput): Promise<ImageResult> {
      const start = Date.now();

      if (!apiKey) {
        return {
          success: false,
          error: 'SiliconFlow API Key 未填写。请在角色页「候选图」区域输入 API Key。',
          code: 'AUTH_ERROR',
          retryable: false,
        };
      }

      const overrides = input.overrides ?? {};
      const modelId = overrides.modelId ?? 'Kwai-Kolors';
      lastModelId = modelId;
      const apiModel = resolveApiModel(modelId);
      const modelMeta = getModelMeta(modelId);

      const rawSize = overrides.imageSize ?? '1024x1792';
      const apiSize = mapSizeToApi(rawSize);

      const candidateCount = overrides.candidateCount ?? 3;

      const generatedImages: GeneratedImage[] = [];
      let firstError: string | null = null;

      // SiliconFlow 每次调用生成 1 张，并发生成
      const batchPromises = Array.from({ length: candidateCount }, async (_, i) => {
        const seed = overrides.seed !== undefined ? overrides.seed + i : undefined;

        // 如果调用方没指定推理步数，使用模型推荐值
        const numSteps = overrides.numInferenceSteps ?? modelMeta?.recommendedSteps;
        // 如果模型支持 guidance_scale，使用推荐值
        const guidanceScale = modelMeta?.supportsGuidanceScale ? modelMeta.recommendedGuidance : undefined;

        try {
          const result = await callSiliconFlowAPI({
            model: modelId,
            prompt: input.prompt,
            imageSize: apiSize,
            negativePrompt: input.negativePrompt,
            seed,
            numInferenceSteps: numSteps,
            guidanceScale,
          });

          if (result.images && result.images.length > 0) {
            const img = result.images[0];
            const [w, h] = apiSize.split('x').map(Number);
            return {
              id: `sf-img-${randomId()}`,
              url: img.url ?? `data:image/png;base64,${img.base64}`,
              dataUrl: img.base64 ? `data:image/png;base64,${img.base64}` : undefined,
              seed: result.seed ?? seed,
              width: w,
              height: h,
              prompt: input.prompt,
              negativePrompt: input.negativePrompt,
              createdAt: new Date().toISOString(),
            } satisfies GeneratedImage;
          }
          return null;
        } catch (err) {
          // 保留第一个错误信息用于回传
          if (!firstError) {
            firstError = err instanceof Error ? err.message : String(err);
          }
          console.error(`[SiliconFlow] Image ${i + 1} failed:`, err);
          return null;
        }
      });

      const batchResults = await Promise.all(batchPromises);

      for (const img of batchResults) {
        if (img) generatedImages.push(img);
      }

      if (generatedImages.length === 0) {
        return {
          success: false,
          error: firstError ?? 'SiliconFlow 生图失败。请检查 API Key、模型是否正确。',
          code: 'UNKNOWN_ERROR',
          retryable: true,
        };
      }

      return {
        success: true,
        images: generatedImages,
        modelId,
        providerId: 'siliconflow',
        latencyMs: Date.now() - start,
      };
    },

    healthCheck: runHealthCheck,
  };
}
