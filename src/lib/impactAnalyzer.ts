// ============================================================
// AI Director Studio — Impact Analyzer
// Phase 4: 返工最小化系统核心：影响范围判定器
// ============================================================

import type { Character, Scene, Shot, ContinuityCheckResult, ContinuityIssue, RiskLevel } from '../types';

export type RebuildScope = 'none' | 'single_shot' | 'scene_only' | 'character_related' | 'full';

export interface ImpactAnalysisInput {
  triggerEventType: string;
  changedFields: string[];
  affectedEntityIds: string[];
  characters: Character[];
  scenes: Scene[];
  shots: Shot[];
}

export interface ImpactAnalysisResult {
  rebuildScope: RebuildScope;
  reason: string;
  affectedSceneIds: string[];
  affectedShotIds: string[];
  affectedCharacterIds: string[];
  requiresDirectorReconfirm: boolean;
  minimalActions: MinimalRepairAction[];
  navigationTarget: string;
}

export interface MinimalRepairAction {
  actionType: 'mark_review_pending' | 'refresh_scene_shots' | 'run_continuity_check' | 'director_reconfirm' | 'acknowledge_issue';
  targetType: 'shot' | 'scene' | 'character' | 'project';
  targetId: string;
  reason: string;
  priority: 'now' | 'next' | 'later';
}

export function analyzeImpact(input: ImpactAnalysisInput): ImpactAnalysisResult {
  const { triggerEventType, affectedEntityIds, characters, scenes, shots } = input;

  let rebuildScope: RebuildScope = 'none';
  const reasonParts: string[] = [];
  const affectedSceneIds: string[] = [];
  const affectedShotIds: string[] = [];
  const affectedCharacterIds: string[] = [];
  const minimalActions: MinimalRepairAction[] = [];
  let requiresDirectorReconfirm = false;
  let navigationTarget = '/continuity';

  // 按触发类型分析影响范围
  if (triggerEventType.includes('character') || triggerEventType.includes('main_reference')) {
    // 角色变更影响所有关联镜头
    const relevantShots = shots.filter(s =>
      affectedEntityIds.some(id => s.characterRefs?.includes(id))
    );
    affectedShotIds.push(...relevantShots.map(s => s.id));
    affectedCharacterIds.push(...affectedEntityIds);
    rebuildScope = relevantShots.length > 3 ? 'full' : 'character_related';
    reasonParts.push(`角色变更影响 ${relevantShots.length} 个镜头`);
    requiresDirectorReconfirm = true;
    navigationTarget = '/characters';

    for (const shot of relevantShots) {
      minimalActions.push({
        actionType: 'mark_review_pending',
        targetType: 'shot',
        targetId: shot.id,
        reason: `角色变更导致镜头 ${shot.shotNo} 可能需要复核`,
        priority: 'next',
      });
    }
  } else if (triggerEventType.includes('scene')) {
    // 分场变更影响该分场的所有镜头
    const relevantShots = shots.filter(s => affectedEntityIds.includes(s.sceneId));
    affectedSceneIds.push(...affectedEntityIds);
    affectedShotIds.push(...relevantShots.map(s => s.id));
    rebuildScope = relevantShots.length > 5 ? 'full' : 'scene_only';
    reasonParts.push(`分场变更影响 ${relevantShots.length} 个镜头`);
    navigationTarget = '/story';

    for (const shot of relevantShots) {
      minimalActions.push({
        actionType: 'refresh_scene_shots',
        targetType: 'shot',
        targetId: shot.id,
        reason: `分场变更需刷新镜头 ${shot.shotNo}`,
        priority: 'next',
      });
    }
  } else if (triggerEventType === 'replace_main_reference_image') {
    // 主参考图替换 = 高影响
    const charId = affectedEntityIds[0];
    const affected = shots.filter(s => s.characterRefs?.includes(charId));
    affectedCharacterIds.push(charId);
    affectedShotIds.push(...affected.map(s => s.id));
    rebuildScope = 'character_related';
    reasonParts.push(`主参考图替换影响 ${affected.length} 个镜头`);
    requiresDirectorReconfirm = true;
    navigationTarget = '/characters';

    minimalActions.push({
      actionType: 'run_continuity_check',
      targetType: 'project',
      targetId: '',
      reason: '主参考图替换后需运行连续性检查',
      priority: 'now',
    });
  } else if (triggerEventType === 'save_story_version') {
    // 分场版本保存
    rebuildScope = 'scene_only';
    reasonParts.push('分场版本已更新，相关镜头新鲜度下降');
    navigationTarget = '/story';
  } else {
    rebuildScope = 'none';
    reasonParts.push('不影响镜头生成');
  }

  const reason = reasonParts.join('；') || '无需重建';

  return {
    rebuildScope,
    reason,
    affectedSceneIds: [...new Set(affectedSceneIds)],
    affectedShotIds: [...new Set(affectedShotIds)],
    affectedCharacterIds: [...new Set(affectedCharacterIds)],
    requiresDirectorReconfirm,
    minimalActions,
    navigationTarget,
  };
}
