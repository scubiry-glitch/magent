import type { SkillDefinition } from '../registry';

export const sceneTextPolishSkill: SkillDefinition = {
  name: 'scene_text_polish',
  allowedAgents: ['writer_b'],
  allowedTools: ['loadProjectContextTool', 'structuredJsonTool'],
  inputContract: 'ScenePolishInput',
  outputContract: 'ScenePolishOutput',
  sideEffects: 'state_update_request',
  requiresHumanConfirm: false,
};
