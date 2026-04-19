// ============================================================
// AI Director Studio — Fake Image Provider
// 验收口径 A：fake image provider 返回固定 3 张图 + 完整 metadata
// 验收口径 3：生图 API 返回 3 张候选图并带完整 metadata
// ============================================================

import type {
  ImageGenerationProvider,
  ImageTaskInput,
  ImageResult,
  ProviderHealth,
  GeneratedImage,
} from '../providers/providerTypes';

function delay(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function randomId(): string {
  return Math.random().toString(36).slice(2, 10);
}

/** 生成 3 张占位候选图（SVG data URL，无外部依赖） */
function generateFakeImages(
  prompt: string,
  count: number,
  characterId?: string,
  negativePrompt?: string
): GeneratedImage[] {
  const colors = ['#3b82f6', '#8b5cf6', '#ec4899'];
  return Array.from({ length: count }, (_, i) => ({
    id: `fake-img-${randomId()}`,
    url: `data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512"><rect width="512" height="512" fill="${colors[i % 3]}"/><text x="50%25" y="50%25" dominant-baseline="middle" text-anchor="middle" fill="white" font-family="sans-serif" font-size="20">${(i + 1).toString()}</text><text x="50%25" y="60%25" dominant-baseline="middle" text-anchor="middle" fill="white" font-family="sans-serif" font-size="12" opacity="0.7">${characterId ? characterId.slice(0, 6) : 'placeholder'}</text></svg>`,
    dataUrl: `data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512"><rect width="512" height="512" fill="${colors[i % 3]}"/><text x="50%25" y="50%25" dominant-baseline="middle" text-anchor="middle" fill="white" font-family="sans-serif" font-size="20">${(i + 1).toString()}</text><text x="50%25" y="60%25" dominant-baseline="middle" text-anchor="middle" fill="white" font-family="sans-serif" font-size="12" opacity="0.7">${characterId ? characterId.slice(0, 6) : 'placeholder'}</text></svg>`,
    blobKey: `fake-blob-${randomId()}`,
    seed: 42 + i,
    width: 512,
    height: 512,
    prompt,
    negativePrompt,
    createdAt: new Date().toISOString(),
  }));
}

export function createFakeImageProvider(): ImageGenerationProvider {
  return {
    id: 'fake',
    supportedModels: ['fake-image-model-v1'],

    async generateImages(input: ImageTaskInput): Promise<ImageResult> {
      const start = Date.now();
      await delay(800 + Math.random() * 600);

      const count = input.overrides?.candidateCount ?? 3;
      const images = generateFakeImages(
        input.prompt,
        count,
        input.characterId,
        input.negativePrompt
      );

      return {
        success: true,
        images,
        modelId: 'fake-image-model-v1',
        providerId: 'fake',
        latencyMs: Date.now() - start,
      };
    },

    async healthCheck(): Promise<ProviderHealth> {
      return {
        providerId: 'fake',
        status: 'healthy',
        latencyMs: 3,
        errorCount: 0,
        lastCheckedAt: new Date().toISOString(),
        testResult: { success: true, modelId: 'fake-image-model-v1' },
      };
    },
  };
}
