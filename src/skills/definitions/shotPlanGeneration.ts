import type { SkillDefinition } from '../registry';

export const shotPlanGenerationSkill: SkillDefinition = {
  name: 'shot_plan_generation',
  allowedAgents: ['cinematographer'],
  allowedTools: ['loadProjectContextTool', 'loadAffectedEntitiesTool', 'structuredJsonTool'],
  inputContract: 'ShotPlanInput',
  outputContract: 'ShotPlanOutput',
  sideEffects: 'state_update_request',
  requiresHumanConfirm: false,
};
