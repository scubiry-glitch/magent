import type { SkillDefinition } from '../registry';

export const impactAnalysisSkill: SkillDefinition = {
  name: 'impact_analysis',
  allowedAgents: ['continuity'],
  allowedTools: ['loadProjectContextTool', 'loadConfirmedSnapshotTool', 'structuredJsonTool'],
  inputContract: 'ImpactAnalysisInput',
  outputContract: 'ImpactAnalysisOutput',
  sideEffects: 'proposal_only',
  requiresHumanConfirm: false,
};
