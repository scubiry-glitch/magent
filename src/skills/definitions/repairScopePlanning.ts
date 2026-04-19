import type { SkillDefinition } from '../registry';

export const repairScopePlanningSkill: SkillDefinition = {
  name: 'repair_scope_planning',
  allowedAgents: ['continuity'],
  allowedTools: ['loadProjectContextTool', 'structuredJsonTool'],
  inputContract: 'RepairScopeInput',
  outputContract: 'RepairScopeOutput',
  sideEffects: 'proposal_only',
  requiresHumanConfirm: false,
};
