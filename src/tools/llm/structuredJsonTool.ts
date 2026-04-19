import type { TextTaskType } from '../../providers/providerTypes';
import { getActiveTextProvider, getTextProviderForAgent } from '../../providers/providerRegistry';
import { parseAgentResponse } from '../../contracts/agentContracts';

export interface StructuredJsonToolParams {
  taskType: TextTaskType;
  systemPrompt: string;
  userPrompt: string;
  jsonSchema?: Record<string, unknown>;
  /** 可选：指定 agent 则优先使用该 agent 的专属 API Key */
  agentId?: string;
  agentProviderConfig?: {
    provider: string;
    modelId: string;
    apiKey: string;
    baseUrl: string;
  };
}

export interface StructuredJsonToolResult<T> {
  success: true;
  data: T;
  warnings: string[];
}

export interface StructuredJsonToolError {
  success: false;
  error: string;
  code: string;
}

/**
 * Structured JSON Tool
 * Calls the active text provider's generateJson method and validates
 * the response against the appropriate contract parser.
 */
export async function structuredJsonTool<T>(
  params: StructuredJsonToolParams
): Promise<StructuredJsonToolResult<T> | StructuredJsonToolError> {
  const agentCfg = params.agentProviderConfig;
  const provider = agentCfg
    ? (getTextProviderForAgent(agentCfg) ?? getActiveTextProvider())
    : getActiveTextProvider();

  if (!provider) {
    return {
      success: false,
      error: 'No active text provider configured',
      code: 'NO_PROVIDER',
    };
  }

  try {
    const result = await provider.generateJson<T>({
      taskType: params.taskType,
      context: {
        projectId: '', // Will be filled by caller if needed
        agentId: 'agent',
        systemPrompt: params.systemPrompt,
        userPrompt: params.userPrompt,
        jsonSchema: params.jsonSchema,
      },
    });

    if (!result.success) {
      const errorResult = result as { error: string; code: string };
      return {
        success: false,
        error: errorResult.error,
        code: errorResult.code,
      };
    }

    // Narrow to ProviderJsonResult
    const jsonResult = result as { success: true; data: T; modelId: string };

    // Validate response using contract parser
    const parseResult = parseAgentResponse(params.taskType, JSON.stringify(jsonResult.data));

    if (!parseResult.valid) {
      const failedResult = parseResult as { valid: false; errors: Array<{ message: string }> };
      return {
        success: false,
        error: `Validation failed: ${failedResult.errors.map(e => e.message).join(', ')}`,
        code: 'VALIDATION_ERROR',
      };
    }

    const successResult = parseResult as { valid: true; data: T; warnings: string[] };
    return {
      success: true,
      data: successResult.data,
      warnings: successResult.warnings,
    };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Unknown error occurred',
      code: 'UNKNOWN_ERROR',
    };
  }
}
