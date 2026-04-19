// ============================================================
// AI Director Studio — Image Provider
// 生图 provider：支持 fake 和真实 API
// 验收口径 3：生图 API 返回 3 张候选图并带完整 metadata
// ============================================================

import type {
  ImageGenerationProvider,
  ImageTaskInput,
  ImageResult,
  ProviderHealth,
  GeneratedImage,
} from './providerTypes';
import { createFakeImageProvider } from '../testing/fakeImageProvider';
import { createSiliconFlowImageProvider } from './siliconflowImageProvider';

// ── Replicate-style image provider ───────────────────────────

interface ReplicateConfig {
  apiToken?: string;
  defaultModel?: string;
}

/**
 * 创建生图 Provider（支持 Replicate / Stability 等）
 * 当前为 stub 实现，配置好 API Token 后替换即可
 */
export function createReplicateImageProvider(config?: ReplicateConfig): ImageGenerationProvider {
  const apiToken = config?.apiToken ?? ((import.meta as unknown as { env: Record<string, string> }).env?.VITE_REPLICATE_API_TOKEN ?? '');

  const provider = createFakeImageProvider();

  // 当前返回 fake provider（待接入真实 API）
  // TODO: 接入真实生图 API 后，替换为真实实现
  return {
    ...provider,
    id: 'replicate',
    supportedModels: ['stability-ai/sdxl', 'black-forest-labs/flux-schnell'],

    async healthCheck(): Promise<ProviderHealth> {
      if (!apiToken) {
        return {
          providerId: 'replicate',
          status: 'unavailable',
          latencyMs: 0,
          errorCount: 0,
          lastCheckedAt: new Date().toISOString(),
          testResult: { success: false, error: 'API Token 未配置' },
        };
      }
      // TODO: 调用 https://api.replicate.com/v1/models 检查连通性
      return {
        providerId: 'replicate',
        status: 'degraded',
        latencyMs: 0,
        errorCount: 0,
        lastCheckedAt: new Date().toISOString(),
        testResult: { success: false, error: '待接入真实 API' },
      };
    },
  };
}

// ── Provider 工厂 ───────────────────────────────────────

export function createImageProvider(type: 'fake' | 'replicate' | 'siliconflow', config?: ReplicateConfig): ImageGenerationProvider {
  switch (type) {
    case 'fake':
      return createFakeImageProvider();
    case 'replicate':
      return createReplicateImageProvider(config);
    case 'siliconflow':
      return createSiliconFlowImageProvider();
    default:
      return createFakeImageProvider();
  }
}
