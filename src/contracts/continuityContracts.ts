import type { RebuiltScope } from '../types';

export interface ContinuityOutput {
  agent: 'continuity';
  projectId: string;
  triggerEventType: string;
  riskLevel: 'pass' | 'watch' | 'warning' | 'block';
  summary: string;
  affectedCharacterIds: string[];
  affectedSceneIds: string[];
  affectedShotIds: string[];
  rebuildScope?: RebuiltScope;
  minimalRepairActions?: MinimalRepairAction[];
  blockedActions: string[];
  requiresDirectorReconfirm: boolean;
}

export interface MinimalRepairAction {
  actionId: string;
  actionType: string;
  targetType: string;
  targetId: string;
  priority: 'now' | 'next' | 'later';
  reason: string;
  estimatedImpact?: 'low' | 'medium' | 'high';
  navigationTarget?: string;
}

export interface ProducerOutput {
  agent: 'producer';
  projectId: string;
  currentPhase: string;
  blockingReasons: string[];
  nextBestAction: string;
  recommendation: string;
}
