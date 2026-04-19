import type { SkillDefinition } from '../registry';

export const directorReconfirmDecisionSkill: SkillDefinition = {
  name: 'director_reconfirm_decision',
  allowedAgents: ['director'],
  allowedTools: ['loadProjectContextTool', 'structuredJsonTool'],
  inputContract: 'DirectorReconfirmInput',
  outputContract: 'DirectorReconfirmOutput',
  sideEffects: 'proposal_only',
  requiresHumanConfirm: false,
};
