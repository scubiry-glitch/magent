import type { SkillDefinition } from '../registry';

export const readinessCheckSkill: SkillDefinition = {
  name: 'readiness_check',
  allowedAgents: ['producer', 'continuity'],
  allowedTools: ['loadProjectContextTool', 'structuredJsonTool'],
  inputContract: 'ReadinessCheckInput',
  outputContract: 'ReadinessCheckOutput',
  sideEffects: 'proposal_only',
  requiresHumanConfirm: false,
};
