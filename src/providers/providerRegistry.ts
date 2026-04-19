// ============================================================
// AI Director Studio — Provider Registry
// 统一 provider 注册中心，支持 fake/real 切换
// 验收口径 1：可切换 fake/real provider
// ============================================================

import type {
  ProviderId,
  TextGenerationProvider,
  ImageGenerationProvider,
  ProviderRegistryEntry,
  ProviderRequestLog,
} from './providerTypes';
import { createFakeTextProvider } from '../testing/fakeTextProvider';
import { createFakeImageProvider } from '../testing/fakeImageProvider';
import { createDeepSeekLlmProvider } from './deepseekLlmProvider';
import { createGoogleLlmProvider } from './googleLlmProvider';
import { createSiliconFlowImageProvider, siliconFlowHasUsableApiKey } from './siliconflowImageProvider';

// ── 当前 active provider 配置 ────────────────────────────────

export interface ActiveProviderConfig {
  textProviderId: ProviderId;
  imageProviderId: ProviderId;
}

let _activeConfig: ActiveProviderConfig = {
  textProviderId: 'fake',
  imageProviderId: 'fake',
};

let _registry: Partial<Record<ProviderId, ProviderRegistryEntry>> = {
  fake: { enabled: true, configured: true },
};

const _requestLogs: ProviderRequestLog[] = [];
const MAX_LOGS = 100;

// ── Per-agent provider 实例缓存 ─────────────────────────────
// 键：agentId，值：该 agent 专用的 TextGenerationProvider 实例
// 当 AgentConfig.apiKey 非空时，创建专用实例；否则返回 null，由调用方使用全局 provider

interface AgentProviderEntry {
  provider: TextGenerationProvider;
  config: { provider: string; modelId: string; apiKey: string; baseUrl: string };
}

const _agentProviderCache = new Map<string, AgentProviderEntry>();

export interface AgentProviderConfig {
  provider: string;  // 'deepseek' | 'google' | 'openai' | 'anthropic' | 'custom'
  modelId: string;
  apiKey: string;
  baseUrl: string;
}

/**
 * 返回指定 agent 的专用 provider 实例。
 * - 若 agentConfig.apiKey 为空，返回 null（调用方应使用全局 provider）
 * - 若已缓存且配置未变，直接返回缓存实例
 * - 否则创建新实例并缓存
 */
export function getTextProviderForAgent(agentConfig: AgentProviderConfig): TextGenerationProvider | null {
  if (!agentConfig.apiKey) return null;

  const cacheKey = `${agentConfig.provider}:${agentConfig.modelId}:${agentConfig.apiKey.slice(-6)}`;
  const cached = _agentProviderCache.get(cacheKey);
  if (cached && cached.config.provider === agentConfig.provider
    && cached.config.modelId === agentConfig.modelId
    && cached.config.apiKey === agentConfig.apiKey
    && cached.config.baseUrl === agentConfig.baseUrl) {
    return cached.provider;
  }

  let provider: TextGenerationProvider;
  switch (agentConfig.provider) {
    case 'deepseek':
      provider = createDeepSeekLlmProvider({
        apiKey: agentConfig.apiKey,
        baseUrl: agentConfig.baseUrl || undefined,
      });
      break;
    case 'google':
      provider = createGoogleLlmProvider({
        apiKey: agentConfig.apiKey,
        baseUrl: agentConfig.baseUrl || undefined,
      });
      break;
    case 'openai':
    case 'anthropic':
    case 'custom':
      // 未实现的 provider，返回 fake 以免崩溃
      provider = createFakeTextProvider();
      break;
    default:
      return null;
  }

  _agentProviderCache.set(cacheKey, {
    provider,
    config: { ...agentConfig },
  });
  return provider;
}

// ── Registry API ────────────────────────────────────────────

export function registerProvider(
  id: ProviderId,
  entry: {
    textProvider?: TextGenerationProvider;
    imageProvider?: ImageGenerationProvider;
    configured?: boolean;
  }
): void {
  _registry[id] = {
    enabled: true,
    configured: entry.configured ?? false,
    ...entry,
  };
}

export function unregisterProvider(id: ProviderId): void {
  delete _registry[id];
}

export function getRegistry(): Partial<Record<ProviderId, ProviderRegistryEntry>> {
  return { ..._registry };
}

export function isProviderConfigured(id: ProviderId): boolean {
  return _registry[id]?.configured ?? false;
}

// ── Active Config ───────────────────────────────────────────

export function getActiveConfig(): ActiveProviderConfig {
  return { ..._activeConfig };
}

export function setActiveTextProvider(id: ProviderId): boolean {
  if (!_registry[id]?.textProvider) {
    console.warn(`[ProviderRegistry] No text provider registered for: ${id}`);
    return false;
  }
  _activeConfig.textProviderId = id;
  return true;
}

export function setActiveImageProvider(id: ProviderId): boolean {
  if (!_registry[id]?.imageProvider) {
    console.warn(`[ProviderRegistry] No image provider registered for: ${id}`);
    return false;
  }
  _activeConfig.imageProviderId = id;
  return true;
}

/** 设置 active provider 并注册到 registry（用于 sandbox 测试） */
export function configureProvider(
  id: ProviderId,
  providers: {
    textProvider?: TextGenerationProvider;
    imageProvider?: ImageGenerationProvider;
    apiKeyConfigured?: boolean;
  }
): void {
  registerProvider(id, {
    textProvider: providers.textProvider,
    imageProvider: providers.imageProvider,
    configured: providers.apiKeyConfigured ?? false,
  });
  if (providers.textProvider) setActiveTextProvider(id);
  if (providers.imageProvider) setActiveImageProvider(id);
}

// ── Provider 实例访问 ───────────────────────────────────────

export function getActiveTextProvider(): TextGenerationProvider | null {
  return _registry[_activeConfig.textProviderId]?.textProvider ?? null;
}

export function getActiveImageProvider(): ImageGenerationProvider | null {
  return _registry[_activeConfig.imageProviderId]?.imageProvider ?? null;
}

// ── 日志 ───────────────────────────────────────────────────

export function logRequest(log: ProviderRequestLog): void {
  _requestLogs.unshift(log);
  if (_requestLogs.length > MAX_LOGS) {
    _requestLogs.length = MAX_LOGS;
  }
}

export function getRequestLogs(): ProviderRequestLog[] {
  return [..._requestLogs];
}

export function getLastRequestLog(): ProviderRequestLog | null {
  return _requestLogs[0] ?? null;
}

// ── 初始化：注册 fake provider ─────────────────────────────

export function initializeProviders(): void {
  // 注册 fake providers（默认激活）
  registerProvider('fake', {
    textProvider: createFakeTextProvider(),
    imageProvider: createFakeImageProvider(),
    configured: true,
  });
  setActiveTextProvider('fake');
  setActiveImageProvider('fake');
  console.info('[ProviderRegistry] Initialized with fake providers. Swap to real providers via configureProvider().');
}

/**
 * 快捷配置 DeepSeek provider
 * 在 Settings > Sandbox 中调用此方法即可切换到 DeepSeek
 */
export function configureDeepSeekProvider(apiKey?: string): boolean {
  const provider = createDeepSeekLlmProvider({ apiKey });
  registerProvider('deepseek', {
    textProvider: provider,
    configured: !!(apiKey ?? ((import.meta as unknown as { env: Record<string, string> }).env?.VITE_DEEPSEEK_API_KEY)),
  });
  return setActiveTextProvider('deepseek');
}

/**
 * 快捷配置 Google provider
 */
export function configureGoogleProvider(apiKey?: string): boolean {
  const provider = createGoogleLlmProvider({ apiKey });
  registerProvider('google', {
    textProvider: provider,
    configured: !!(apiKey ?? ((import.meta as unknown as { env: Record<string, string> }).env?.VITE_GOOGLE_API_KEY)),
  });
  return setActiveTextProvider('google');
}

/**
 * 快捷配置 SiliconFlow 生图 provider
 * 在 Settings > Sandbox 中调用此方法即可切换到 SiliconFlow（FLUX 模型）
 */
export function configureSiliconFlowProvider(apiKey?: string): boolean {
  const provider = createSiliconFlowImageProvider({ apiKey });
  registerProvider('siliconflow', {
    imageProvider: provider,
    configured: siliconFlowHasUsableApiKey(apiKey),
  });
  return setActiveImageProvider('siliconflow');
}
