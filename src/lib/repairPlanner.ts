// ============================================================
// AI Director Studio — Repair Planner
// Phase 4: 返工最小化：生成最小修复路径
// ============================================================

import type { RebuiltScope, ContinuityIssue, Scene, Shot, Character } from '../types';

export interface RepairPlan {
  priority: 'now' | 'next' | 'later';
  actions: RepairStep[];
  estimatedEffort: 'low' | 'medium' | 'high';
}

export interface RepairStep {
  stepId: string;
  actionType: string;
  targetType: 'shot' | 'scene' | 'character' | 'continuity';
  targetId: string;
  targetLabel: string;
  reason: string;
  effort: 'low' | 'medium' | 'high';
  blocked?: boolean;
  blockReason?: string;
}

export function buildRepairPlan(
  issues: ContinuityIssue[],
  scenes: Scene[],
  shots: Shot[],
  characters: Character[]
): RepairPlan[] {
  const steps: RepairStep[] = [];

  for (const issue of issues) {
    if (issue.riskLevel === 'block') {
      // Block 级问题优先处理
      if (issue.affectedShotIds.length > 0) {
        for (const shotId of issue.affectedShotIds.slice(0, 5)) {
          const shot = shots.find(s => s.id === shotId);
          steps.push({
            stepId: `block-shot-${shotId}`,
            actionType: 'director_reconfirm',
            targetType: 'shot',
            targetId: shotId,
            targetLabel: shot ? `镜头 ${shot.shotNo}` : shotId.slice(0, 8),
            reason: issue.summary,
            effort: 'medium',
            blocked: true,
            blockReason: '存在阻断项',
          });
        }
      }
      if (issue.affectedSceneIds.length > 0) {
        for (const sceneId of issue.affectedSceneIds.slice(0, 3)) {
          const scene = scenes.find(s => s.id === sceneId);
          steps.push({
            stepId: `block-scene-${sceneId}`,
            actionType: 'refresh_scene_shots',
            targetType: 'scene',
            targetId: sceneId,
            targetLabel: scene ? `${scene.sceneNo} ${scene.title}` : sceneId.slice(0, 8),
            reason: issue.summary,
            effort: 'high',
            blocked: true,
            blockReason: '存在阻断项',
          });
        }
      }
    } else if (issue.riskLevel === 'warning') {
      // Warning 级
      for (const charId of issue.affectedCharacterIds.slice(0, 3)) {
        const char = characters.find(c => c.id === charId);
        steps.push({
          stepId: `warn-char-${charId}`,
          actionType: 'director_reconfirm',
          targetType: 'character',
          targetId: charId,
          targetLabel: char?.name ?? charId.slice(0, 8),
          reason: issue.summary,
          effort: 'low',
        });
      }
      for (const shotId of issue.affectedShotIds.slice(0, 5)) {
        const shot = shots.find(s => s.id === shotId);
        steps.push({
          stepId: `warn-shot-${shotId}`,
          actionType: 'mark_review_pending',
          targetType: 'shot',
          targetId: shotId,
          targetLabel: shot ? `镜头 ${shot.shotNo}` : shotId.slice(0, 8),
          reason: issue.summary,
          effort: 'low',
        });
      }
    }
  }

  const plan: RepairPlan = {
    priority: steps.some(s => s.blocked) ? 'now' : steps.length > 5 ? 'next' : 'later',
    actions: steps,
    estimatedEffort: steps.length > 10 ? 'high' : steps.length > 3 ? 'medium' : 'low',
  };

  return [plan];
}
