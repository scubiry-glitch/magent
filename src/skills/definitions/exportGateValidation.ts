import type { SkillDefinition } from '../registry';

export const exportGateValidationSkill: SkillDefinition = {
  name: 'export_gate_validation',
  allowedAgents: ['continuity'],
  allowedTools: ['loadProjectContextTool', 'loadConfirmedSnapshotTool', 'structuredJsonTool'],
  inputContract: 'ExportGateInput',
  outputContract: 'ExportGateOutput',
  sideEffects: 'proposal_only',
  requiresHumanConfirm: false,
};
