export interface SkillDefinition {
  name: string;
  allowedAgents: string[];
  allowedTools: string[];
  inputContract: string;
  outputContract: string;
  sideEffects: 'none' | 'proposal_only' | 'event_emit' | 'state_update_request';
  requiresHumanConfirm: boolean;
}
