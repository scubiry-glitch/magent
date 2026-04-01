// ============================================================
// AI Director Studio — Rebuild Policy
// Phase 4: 返工最小化：rebuildPolicy 规则
// ============================================================

import type { RebuiltScope, ContinuityIssue } from '../types';

export interface RebuildPolicyDecision {
  allowed: boolean;
  scope: RebuiltScope;
  reason: string;
  warnings: string[];
  forcedActions: string[];
}

export const REBUILD_SCOPE_THRESHOLDS = {
  // 镜头数量阈值，超过则强制 full rebuild
  single_shot_max: 1,
  scene_only_max: 5,
  character_related_max: 10,
};

export function decideRebuildScope(
  affectedShotCount: number,
  affectedSceneCount: number,
  affectedCharCount: number,
  isDirectorConfirmed: boolean
): RebuildPolicyDecision {
  const warnings: string[] = [];
  const forcedActions: string[] = [];

  let scope: RebuiltScope = 'none';
  let reason = '无需重建';
  let allowed = true;

  if (affectedShotCount === 0 && affectedSceneCount === 0 && affectedCharCount === 0) {
    return { allowed: true, scope: 'none', reason: '无受影响内容', warnings: [], forcedActions: [] };
  }

  if (affectedShotCount >= REBUILD_SCOPE_THRESHOLDS.character_related_max) {
    scope = 'full';
    reason = `影响范围过大（${affectedShotCount} 个镜头），建议全量重生成`;
    warnings.push('大规模变更，建议全量重生成');
    forcedActions.push('run_continuity_check');
  } else if (affectedShotCount >= REBUILD_SCOPE_THRESHOLDS.scene_only_max) {
    scope = 'scene_only';
    reason = `影响 ${affectedSceneCount} 个分场，共 ${affectedShotCount} 个镜头`;
    warnings.push('多场次受影响，局部刷新可能不完整');
    forcedActions.push('mark_review_pending');
  } else if (affectedCharCount > 0 && affectedShotCount > 0) {
    scope = 'character_related';
    reason = `角色变更影响 ${affectedShotCount} 个镜头`;
    warnings.push('角色相关变更需复核所有关联镜头');
    forcedActions.push('director_reconfirm');
  } else if (affectedSceneCount > 0) {
    scope = 'scene_only';
    reason = `仅 ${affectedSceneCount} 个分场受影响，支持局部刷新`;
  } else if (affectedShotCount === 1) {
    scope = 'single_shot';
    reason = `仅 ${affectedShotCount} 个镜头受影响`;
  } else {
    scope = 'none';
    reason = '影响范围极小，无需重建';
  }

  if (isDirectorConfirmed && scope !== 'none') {
    forcedActions.push('mark_review_pending');
    warnings.push('已确认内容被修改，将降级为待复核');
  }

  return { allowed, scope, reason, warnings, forcedActions };
}
