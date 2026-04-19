import type { SkillDefinition } from '../registry';

export const characterImageGenerationSkill: SkillDefinition = {
  name: 'character_image_generation',
  allowedAgents: ['director', 'cinematographer'],
  allowedTools: ['imageGenerateTool'],
  inputContract: 'CharacterImageRequest',
  outputContract: 'CharacterImageResponse',
  sideEffects: 'state_update_request',
  requiresHumanConfirm: false,
};
