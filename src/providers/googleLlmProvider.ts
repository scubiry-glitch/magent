// ============================================================
// AI Director Studio — Google LLM Provider
// 真实 Google GenAI (Gemini) provider 实现
// 需配置 VITE_GOOGLE_API_KEY 环境变量
// ============================================================

import type {
  TextGenerationProvider,
  TextTaskInput,
  TextGenerationResult,
  ProviderHealth,
} from './providerTypes';
import { appendJsonContractShapeToUserPrompt } from '../contracts/agentContracts';

interface GoogleProviderConfig {
  apiKey?: string;
  defaultModel?: string;
  baseUrl?: string;  // 支持自定义 base URL
}

export function createGoogleLlmProvider(config?: GoogleProviderConfig): TextGenerationProvider {
  const apiKey = config?.apiKey ?? ((import.meta as unknown as { env: Record<string, string> }).env?.VITE_GOOGLE_API_KEY ?? '');

  const baseUrl = 'https://generativelanguage.googleapis.com';
  const defaultModel = config?.defaultModel ?? 'gemini-3.1-pro-preview';

  async function callApi<T>(
    modelId: string,
    body: Record<string, unknown>,
    timeoutMs = 60000
  ): Promise<Record<string, unknown>> {
    if (!apiKey) {
      throw new Error('Google API Key 未配置。请在 Settings > Sandbox 中配置 VITE_GOOGLE_API_KEY。');
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(
        `${baseUrl}/v1beta/models/${modelId}:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
          signal: controller.signal,
        }
      );

      clearTimeout(timer);

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Google API 错误 ${response.status}: ${errorText}`);
      }

      return await response.json() as Record<string, unknown>;
    } catch (err) {
      clearTimeout(timer);
      throw err;
    }
  }

  return {
    id: 'google',
    supportedModels: [
      'gemini-3.1-pro-preview',
      'gemini-3.1-flash-preview',
      'gemini-3.1-flash-lite-preview',
      'gemini-2.0-flash-exp',
    ],
    supportsStructuredOutput: false,

    async generateJson<T>(input: TextTaskInput): Promise<TextGenerationResult<T>> {
      const start = Date.now();
      const modelId = input.overrides?.modelId ?? defaultModel;

      try {
        const systemInstruction = input.context.systemPrompt
          ? { parts: [{ text: input.context.systemPrompt }] }
          : undefined;

        const userText = appendJsonContractShapeToUserPrompt(
          input.taskType,
          input.context.userPrompt
        );

        const body: Record<string, unknown> = {
          contents: [{ parts: [{ text: userText }] }],
          generationConfig: {
            temperature: input.overrides?.temperature ?? 0.7,
            maxOutputTokens: input.overrides?.maxTokens ?? 8192,
          },
          systemInstruction,
        };

        const result = await callApi<T>(modelId, body, input.overrides?.timeoutMs ?? 60000);
        const candidates = (result as any).candidates ?? [];
        const firstCandidate = candidates[0];
        const content = firstCandidate?.content?.parts?.[0]?.text ?? '';

        let data: T;
        try {
          data = JSON.parse(content) as T;
        } catch {
          return {
            success: false,
            error: '模型未返回有效 JSON',
            code: 'PARSE_ERROR',
            retryable: false,
          } as TextGenerationResult<T> as any;
        }

        return {
          success: true,
          data,
          modelId,
          providerId: 'google',
          finishReason: firstCandidate?.finishReason ?? 'STOP',
          usage: (result as any).usageMetadata ? {
            promptTokens: (result as any).usageMetadata.promptTokenCount ?? 0,
            completionTokens: (result as any).usageMetadata.candidatesTokenCount ?? 0,
            totalTokens: (result as any).usageMetadata.totalTokenCount ?? 0,
          } : undefined,
          latencyMs: Date.now() - start,
        };

      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        const retryable = msg.includes('timeout') || msg.includes('429') || msg.includes('503');
        return {
          success: false,
          error: msg,
          code: retryable ? 'TIMEOUT' : 'UNKNOWN_ERROR',
          retryable,
        } as TextGenerationResult<T> as any;
      }
    },

    async generateText(input: TextTaskInput): Promise<TextGenerationResult<string>> {
      const start = Date.now();
      const modelId = input.overrides?.modelId ?? defaultModel;

      try {
        const systemInstruction = input.context.systemPrompt
          ? { parts: [{ text: input.context.systemPrompt }] }
          : undefined;

        const body: Record<string, unknown> = {
          contents: [{ parts: [{ text: input.context.userPrompt }] }],
          generationConfig: {
            temperature: input.overrides?.temperature ?? 0.7,
            maxOutputTokens: input.overrides?.maxTokens ?? 8192,
          },
          systemInstruction,
        };

        const result = await callApi<unknown>(modelId, body, input.overrides?.timeoutMs ?? 60000);
        const candidates = (result as any).candidates ?? [];
        const text = candidates[0]?.content?.parts?.[0]?.text ?? '';

        return {
          success: true,
          text,
          modelId,
          providerId: 'google',
          finishReason: candidates[0]?.finishReason ?? 'STOP',
          usage: (result as any).usageMetadata ? {
            promptTokens: (result as any).usageMetadata.promptTokenCount ?? 0,
            completionTokens: (result as any).usageMetadata.candidatesTokenCount ?? 0,
            totalTokens: (result as any).usageMetadata.totalTokenCount ?? 0,
          } : undefined,
          latencyMs: Date.now() - start,
        };

      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        const retryable = msg.includes('timeout') || msg.includes('429') || msg.includes('503');
        return {
          success: false,
          error: msg,
          code: retryable ? 'TIMEOUT' : 'UNKNOWN_ERROR',
          retryable,
        } as TextGenerationResult<string> as any;
      }
    },

    async healthCheck(): Promise<ProviderHealth> {
      const start = Date.now();
      if (!apiKey) {
        return {
          providerId: 'google',
          status: 'unavailable',
          latencyMs: 0,
          errorCount: 0,
          lastCheckedAt: new Date().toISOString(),
          testResult: { success: false, error: 'API Key 未配置' },
        };
      }

      try {
        await callApi<unknown>(defaultModel, {
          contents: [{ parts: [{ text: 'hi' }] }],
          generationConfig: { maxOutputTokens: 5 },
        }, 10000);
        return {
          providerId: 'google',
          status: 'healthy',
          latencyMs: Date.now() - start,
          errorCount: 0,
          lastCheckedAt: new Date().toISOString(),
          testResult: { success: true, modelId: defaultModel },
        };
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        return {
          providerId: 'google',
          status: 'degraded',
          latencyMs: Date.now() - start,
          errorCount: 1,
          lastCheckedAt: new Date().toISOString(),
          testResult: { success: false, error: msg, modelId: defaultModel },
        };
      }
    },
  };
}
