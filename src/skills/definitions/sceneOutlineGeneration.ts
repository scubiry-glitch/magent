import type { SkillDefinition } from '../registry';

export const sceneOutlineGenerationSkill: SkillDefinition = {
  name: 'scene_outline_generation',
  allowedAgents: ['writer_a'],
  allowedTools: ['loadProjectContextTool', 'structuredJsonTool'],
  inputContract: 'SceneOutlineInput',
  outputContract: 'SceneOutlineOutput',
  sideEffects: 'state_update_request',
  requiresHumanConfirm: false,
};
