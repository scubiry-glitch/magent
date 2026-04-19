export type AgentAuthority = 'recommend' | 'propose' | 'confirm_gate' | 'block';

export interface AgentDefinition {
  name: string;
  authority: AgentAuthority;
  skills: string[];
  tools: string[];
  outputContract: string;
  description: string;
  responsibilities: string[];
  forbiddenActions: string[];
}
