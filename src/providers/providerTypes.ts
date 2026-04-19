// ============================================================
// AI Director Studio — Provider Types
// 统一 provider 抽象层：所有 AI 调用走此合同
// 页面不碰 provider，action 只依赖 interface
// ============================================================

// ── 任务类型枚举 ──────────────────────────────────────────────

export type TextTaskType =
  | 'startup_generation'   // 启动结果生成
  | 'character_seed'        // 角色种子生成
  | 'scene_outline'         // 分场扩写
  | 'scene_polish'          // 分场润色
  | 'shot_generation'       // 镜头表生成
  | 'continuity_check'      // 连续性检查
  | 'roundtable_discussion' // 圆桌讨论
  | 'director_judgment';    // 导演判断

export type CharacterTaskType = 'character_candidate' | 'visual_anchor';

/** @deprecated Use CharacterTaskType instead */
export type ImageTaskType = CharacterTaskType;

// ── Provider 标识 ────────────────────────────────────────────

export type ProviderId =
  | 'google'      // Google GenAI (Gemini)
  | 'openai'      // OpenAI (GPT-4o, etc.)
  | 'anthropic'   // Anthropic (Claude)
  | 'deepseek'    // DeepSeek (deepseek-chat, deepseek-reasoner)
  | 'replicate'   // Replicate (SD, FLUX, etc.)
  | 'siliconflow' // SiliconFlow (FLUX models)
  | 'fake';       // 测试用假 provider

// ── LLM 文本生成 ─────────────────────────────────────────────

export interface TextTaskInput {
  taskType: TextTaskType;
  /** 用于生成 prompt 的上下文（由 contextBuilder 组装） */
  context: TextTaskContext;
  /** 覆盖模型参数（可选） */
  overrides?: Partial<ModelParams>;
}

export interface TextTaskContext {
  projectId: string;
  agentId: string;
  systemPrompt: string;
  userPrompt: string;
  /** 期望返回的 JSON schema（用于 generateJson） */
  jsonSchema?: Record<string, unknown>;
}

export interface ModelParams {
  modelId: string;
  temperature: number;
  maxTokens: number;
  timeoutMs: number;
  /** JSON mode / structured output */
  responseFormat?: 'json' | 'text';
  /** 生成图片时不需要 */
  imageSize?: never;
  candidateCount?: never;
}

export interface ProviderJsonResult<T> {
  success: true;
  data: T;
  modelId: string;
  providerId: ProviderId;
  finishReason: string;
  usage?: { promptTokens: number; completionTokens: number; totalTokens: number };
  latencyMs: number;
}

export interface ProviderTextResult {
  success: true;
  text: string;
  modelId: string;
  providerId: ProviderId;
  finishReason: string;
  usage?: { promptTokens: number; completionTokens: number; totalTokens: number };
  latencyMs: number;
}

export interface ProviderError {
  success: false;
  error: string;
  code: ProviderErrorCode;
  /** 是否应该尝试 fallback */
  retryable: boolean;
}

export type ProviderErrorCode =
  | 'NETWORK_ERROR'       // 网络不可达
  | 'TIMEOUT'             // 超时
  | 'AUTH_ERROR'           // 认证失败
  | 'RATE_LIMIT'          // 限流
  | 'INVALID_REQUEST'      // 请求格式错误
  | 'MODEL_NOT_FOUND'      // 模型不存在
  | 'CONTENT_FILTERED'     // 内容被过滤
  | 'PARSE_ERROR'          // JSON 解析失败
  | 'UNKNOWN_ERROR';       // 未知错误

export type TextGenerationResult<T> = ProviderJsonResult<T> | ProviderTextResult | ProviderError;

// ── 生图 ─────────────────────────────────────────────────────

export interface ImageTaskInput {
  taskType: ImageTaskType;
  characterId?: string;
  prompt: string;
  negativePrompt?: string;
  seed?: number;
  overrides?: Partial<ImageParams>;
}

export interface ImageParams {
  modelId: string;
  imageSize: '512x512' | '768x768' | '1024x1024' | '1024x1792' | '1792x1024';
  candidateCount: number;
  seed?: number;
  style?: string;
  timeoutMs: number;
  /** SiliconFlow: 推理步数（Kolors/FLUX 等支持，值越大质量越高，默认因模型而异） */
  numInferenceSteps?: number;
  /** SiliconFlow: 引导强度（默认 7.5，范围 1-15） */
  guidanceScale?: number;
}

export interface ImageGenerationResult {
  success: true;
  images: GeneratedImage[];
  modelId: string;
  providerId: ProviderId;
  latencyMs: number;
}

export interface GeneratedImage {
  id: string;
  url: string;
  /** base64 data URL（优先使用） */
  dataUrl?: string;
  /** blob key（用于持久化） */
  blobKey?: string;
  seed?: number;
  width: number;
  height: number;
  /** 生成时用的 prompt（用于回溯） */
  prompt: string;
  negativePrompt?: string;
  createdAt: string;
}

export type ImageGenerationError = ProviderError;

export type ImageResult = ImageGenerationResult | ImageGenerationError;

// ── Provider 健康检查 ─────────────────────────────────────────

export interface ProviderHealth {
  providerId: ProviderId;
  status: 'healthy' | 'degraded' | 'unavailable';
  latencyMs: number;
  errorCount: number;
  lastCheckedAt: string;
  /** 连通性测试用 */
  testResult?: {
    success: boolean;
    error?: string;
    modelId?: string;
  };
}

// ── TextGenerationProvider Interface ──────────────────────────

export interface TextGenerationProvider {
  readonly id: ProviderId;
  readonly supportedModels: string[];
  readonly supportsStructuredOutput: boolean;

  generateJson<T>(input: TextTaskInput): Promise<TextGenerationResult<T>>;
  generateText(input: TextTaskInput): Promise<TextGenerationResult<string>>;

  healthCheck(): Promise<ProviderHealth>;
}

// ── ImageGenerationProvider Interface ─────────────────────────

export interface ImageGenerationProvider {
  readonly id: ProviderId;
  readonly supportedModels: string[];

  generateImages(input: ImageTaskInput): Promise<ImageResult>;

  healthCheck(): Promise<ProviderHealth>;
}

// ── Provider 注册表 ───────────────────────────────────────────

export interface ProviderRegistryEntry {
  textProvider?: TextGenerationProvider;
  imageProvider?: ImageGenerationProvider;
  enabled: boolean;
  /** API Key 是否已配置（不存明文） */
  configured: boolean;
}

export type ProviderRegistry = Record<ProviderId, ProviderRegistryEntry>;

// ── 请求日志（用于调试） ───────────────────────────────────────

export interface ProviderRequestLog {
  id: string;
  timestamp: string;
  providerId: ProviderId;
  taskType: TextTaskType | ImageTaskType;
  modelId: string;
  /** 脱敏后的 prompt（不包含用户输入） */
  sanitizedPrompt: string;
  latencyMs: number;
  success: boolean;
  errorCode?: ProviderErrorCode;
  errorMessage?: string;
}
