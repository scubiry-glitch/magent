// ============================================================
// AI Director Studio — DeepSeek LLM Provider
// 真实 DeepSeek API 实现
// Base URL: https://api.deepseek.com
// 认证: Bearer Token (API Key)
// 可用模型: deepseek-chat (非推理模式), deepseek-reasoner (推理模式)
// 需配置 VITE_DEEPSEEK_API_KEY 环境变量
// ============================================================

import type {
  TextGenerationProvider,
  TextTaskInput,
  TextGenerationResult,
  ProviderHealth,
} from './providerTypes';
import { appendJsonContractShapeToUserPrompt } from '../contracts/agentContracts';

interface DeepSeekConfig {
  apiKey?: string;
  defaultModel?: string;
  baseUrl?: string;
}

export function createDeepSeekLlmProvider(config?: DeepSeekConfig): TextGenerationProvider {
  const apiKey = config?.apiKey
    ?? ((import.meta as unknown as { env: Record<string, string> }).env?.VITE_DEEPSEEK_API_KEY ?? '');

  const baseUrl = config?.baseUrl ?? 'https://api.deepseek.com';
  const defaultModel = config?.defaultModel ?? 'deepseek-chat';

  /**
   * DeepSeek 官方要求：使用 response_format json_object 时，
   * 提示词中必须出现 "json" 字样，否则会返回 400 invalid_request_error。
   * @see https://api-docs.deepseek.com/api/create-chat-completion
   */
  function appendJsonModeHint(systemPrompt: string, userPrompt: string): { system: string; user: string } {
    const combined = `${systemPrompt}\n${userPrompt}`;
    if (/json/i.test(combined)) {
      return { system: systemPrompt, user: userPrompt };
    }
    const hint =
      '\n\n[Output] Reply with one valid JSON object only (no markdown, no code fence). The entire message must be parseable as json.';
    return { system: systemPrompt, user: userPrompt + hint };
  }

  async function callApi<T>(
    modelId: string,
    body: Record<string, unknown>,
    timeoutMs = 60000
  ): Promise<Record<string, unknown>> {
    if (!apiKey) {
      throw new Error('DeepSeek API Key 未配置。请在 Settings > Sandbox 中配置 VITE_DEEPSEEK_API_KEY。');
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`,
        },
        body: JSON.stringify({ model: modelId, ...body }),
        signal: controller.signal,
      });

      clearTimeout(timer);

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`DeepSeek API 错误 ${response.status}: ${errorText}`);
      }

      return await response.json() as Record<string, unknown>;
    } catch (err) {
      clearTimeout(timer);
      throw err;
    }
  }

  return {
    id: 'deepseek',
    supportedModels: [
      'deepseek-chat',       // 非推理模式，适合日常创作
      'deepseek-reasoner',   // 推理模式，适合复杂分析
    ],
    supportsStructuredOutput: true,

    async generateJson<T>(input: TextTaskInput): Promise<TextGenerationResult<T>> {
      const start = Date.now();
      const modelId = input.overrides?.modelId ?? defaultModel;

      try {
        const systemRaw = input.context.systemPrompt ?? '';
        const userWithContract = appendJsonContractShapeToUserPrompt(
          input.taskType,
          input.context.userPrompt
        );
        const { system, user } = appendJsonModeHint(systemRaw, userWithContract);

        const messages: Record<string, unknown>[] = [];
        if (system.trim()) {
          messages.push({ role: 'system', content: system });
        }
        messages.push({ role: 'user', content: user });

        const body: Record<string, unknown> = {
          model: modelId,
          messages,
          temperature: input.overrides?.temperature ?? 0.7,
          max_tokens: input.overrides?.maxTokens ?? 8192,
          response_format: { type: 'json_object' },
        };

        const result = await callApi<T>(modelId, body, input.overrides?.timeoutMs ?? 60000);

        const choices = result.choices as Array<Record<string, unknown>> ?? [];
        const firstChoice = choices[0];
        const message = firstChoice?.message as Record<string, unknown> ?? {};
        const content = (message.content as string | null) ?? '';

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

        const usage = result.usage as Record<string, number> | undefined;

        return {
          success: true,
          data,
          modelId,
          providerId: 'deepseek',
          finishReason: String(firstChoice?.finish_reason ?? 'stop'),
          usage: usage ? {
            promptTokens: usage.prompt_tokens ?? 0,
            completionTokens: usage.completion_tokens ?? 0,
            totalTokens: usage.total_tokens ?? 0,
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
        const messages: Record<string, unknown>[] = [];
        if (input.context.systemPrompt) {
          messages.push({ role: 'system', content: input.context.systemPrompt });
        }
        messages.push({ role: 'user', content: input.context.userPrompt });

        const body: Record<string, unknown> = {
          model: modelId,
          messages,
          temperature: input.overrides?.temperature ?? 0.7,
          max_tokens: input.overrides?.maxTokens ?? 8192,
        };

        const result = await callApi<unknown>(modelId, body, input.overrides?.timeoutMs ?? 60000);

        const choices = result.choices as Array<Record<string, unknown>> ?? [];
        const firstChoice = choices[0];
        const message = firstChoice?.message as Record<string, unknown> ?? {};
        const text = (message.content as string | null) ?? '';
        const usage = result.usage as Record<string, number> | undefined;

        return {
          success: true,
          text,
          modelId,
          providerId: 'deepseek',
          finishReason: String(firstChoice?.finish_reason ?? 'stop'),
          usage: usage ? {
            promptTokens: usage.prompt_tokens ?? 0,
            completionTokens: usage.completion_tokens ?? 0,
            totalTokens: usage.total_tokens ?? 0,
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
          providerId: 'deepseek',
          status: 'unavailable',
          latencyMs: 0,
          errorCount: 0,
          lastCheckedAt: new Date().toISOString(),
          testResult: { success: false, error: 'API Key 未配置' },
        };
      }

      try {
        await callApi<unknown>(defaultModel, {
          messages: [{ role: 'user', content: 'hi' }],
          max_tokens: 5,
        }, 10000);
        return {
          providerId: 'deepseek',
          status: 'healthy',
          latencyMs: Date.now() - start,
          errorCount: 0,
          lastCheckedAt: new Date().toISOString(),
          testResult: { success: true, modelId: defaultModel },
        };
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        return {
          providerId: 'deepseek',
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
