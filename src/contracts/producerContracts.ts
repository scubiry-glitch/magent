export interface ReadinessCheckInput {
  projectId: string;
  targetPhase: string;
  context: Record<string, unknown>;
}

export interface ReadinessCheckOutput {
  ready: boolean;
  blockers: string[];
  warnings: string[];
  readinessScore: number;
}

export interface DirectorReconfirmInput {
  projectId: string;
  changedEntityIds: string[];
  changeType: string;
  evidence: Record<string, unknown>;
}

export interface DirectorReconfirmOutput {
  needsReconfirm: boolean;
  primaryAction: string;
  reason: string;
  affectedScope: string;
}
