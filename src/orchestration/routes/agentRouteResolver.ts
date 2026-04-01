import type { AgentId } from '../../types';

export function resolveAgentRoute(agentId: AgentId, context: { complexity: string }): {
  agentId: AgentId;
  modelId: string;
  temperature: number;
  strategy: string;
} {
  const store = require('../../store').useAppStore.getState();
  const effective = store.getEffectiveAgentConfig(agentId);
  return {
    agentId,
    modelId: effective.modelId,
    temperature: effective.temperature,
    strategy: effective.budgetMode ?? 'balanced',
  };
}
