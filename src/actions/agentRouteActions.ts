import { useAppStore } from '../store';
import type { AgentId, AgentConfig, AgentRoutingPolicy } from '../types';

export function setGlobalAgentConfigAction(
  agentId: AgentId,
  config: Partial<AgentConfig>
): void {
  useAppStore.getState().setGlobalAgentConfig(agentId, config);
}

export function setProjectAgentPolicyAction(
  agentId: AgentId,
  policy: Partial<AgentRoutingPolicy>
): void {
  useAppStore.getState().setProjectAgentPolicy(agentId, policy);
}

export function getEffectiveAgentConfigAction(agentId: AgentId): AgentConfig {
  return useAppStore.getState().getEffectiveAgentConfig(agentId);
}
