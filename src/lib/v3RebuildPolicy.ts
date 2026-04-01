// ============================================================
// AI Director Studio — V3 Rebuild Policy
// Phase 4: 返工最小化系统核心
// V3 规范：先分析影响范围，再决定 mark_only / scene_only / full rebuild
// full rebuild 必须用户确认
// ============================================================

import type { RebuiltScope, ContinuityIssue, Scene, Shot, Character } from '../types';

// ── V3 重建范围枚举 ────────────────────────────────────────────
// 与 V3 规范完全对齐
export type V3RebuildScope =
  | 'none'          // 无需重建
  | 'single_shot'   // 仅单个镜头
  | 'scene_only'    // 仅受影响的场次
  | 'character_related' // 角色相关内容
  | 'full';         // 全量重建（必须确认）

// ── V3 最小修复动作 ────────────────────────────────────────────
export type V3MinimalRepairAction =
  | 'review_character_asset'       // 审查角色资产
  | 'reconfirm_character'         // 重新确认角色
  | 'review_scene_version'         // 审查分场版本
  | 'regenerate_scene_shots'       // 重新生成分场镜头
  | 'review_specific_shots'        // 审查特定镜头
  | 'rerun_continuity_check'       // 重新运行连续性检查
  | 'block_final_export_until_resolved'; // 阻断正式导出直到解决

// ── V3 重建策略建议 ────────────────────────────────────────────
export interface V3RebuildStrategy {
  recommendedScope: V3RebuildScope;
  reason: string;
  minimalRepairActions: Array<{
    action: V3MinimalRepairAction;
    targetType: 'shot' | 'scene' | 'character' | 'project';
    targetId?: string;
    priority: 'now' | 'next' | 'later';
    reason: string;
  }>;
  // 全量重建的判断依据
  fullRebuildIndicators: string[];
  // 局部修复的判断依据
  partialRepairIndicators: string[];
}

// ── V3 重建策略分析器 ──────────────────────────────────────────

export interface V3RebuildPolicyInput {
  triggerEvent: string;
  changedEntityType: 'character' | 'scene' | 'shot' | 'project';
  changedEntityId: string;
  isConfirmed: boolean; // 是否是已确认内容
  characters: Character[];
  scenes: Scene[];
  shots: Shot[];
  issues: ContinuityIssue[];
  confirmedCharacterCount: number;
  confirmedSceneCount: number;
  confirmedShotCount: number;
  hasDirectorConfirmed: boolean;
}

/**
 * V3 重建策略分析
 * 核心原则：避免"全量重做倾向"，优先局部修复
 */
export function analyzeV3RebuildStrategy(
  input: V3RebuildPolicyInput
): V3RebuildStrategy {
  const {
    triggerEvent,
    changedEntityType,
    changedEntityId,
    isConfirmed,
    characters,
    scenes,
    shots,
    issues,
    confirmedCharacterCount,
    confirmedSceneCount,
    confirmedShotCount,
  } = input;

  const minimalRepairActions: V3RebuildStrategy['minimalRepairActions'] = [];
  const fullRebuildIndicators: string[] = [];
  const partialRepairIndicators: string[] = [];
  let recommendedScope: V3RebuildScope = 'none';
  const reasonParts: string[] = [];

  // ── 1. 判断是否涉及已确认内容 ───────────────────────────────
  if (isConfirmed) {
    reasonParts.push('涉及已确认内容，需要谨慎处理');
    partialRepairIndicators.push('已确认内容被修改');
  }

  // ── 2. 按触发事件类型分析 ───────────────────────────────────

  // 角色变更 / 主参考图变更
  if (
    triggerEvent.includes('character') ||
    triggerEvent.includes('main_reference')
  ) {
    const charId = changedEntityType === 'character' ? changedEntityId : changedEntityId;
    const char = characters.find(c => c.id === charId);
    const affectedShots = shots.filter(s =>
      s.characterRefs?.includes(charId) || s.characterId === charId
    );

    if (affectedShots.length === 0) {
      // 无关联镜头 → 仅审查角色
      recommendedScope = 'none';
      reasonParts.push('该角色目前无关联镜头，无需重建');
      minimalRepairActions.push({
        action: 'review_character_asset',
        targetType: 'character',
        targetId: charId,
        priority: 'next',
        reason: `审查角色「${char?.name ?? '未知'}」资产变更`,
      });
    } else if (affectedShots.length <= 3) {
      // 少量镜头 → 仅局部修复
      recommendedScope = 'scene_only';
      reasonParts.push(`该角色影响 ${affectedShots.length} 个镜头，建议局部修复`);

      for (const shot of affectedShots) {
        minimalRepairActions.push({
          action: 'review_specific_shots',
          targetType: 'shot',
          targetId: shot.id,
          priority: 'now',
          reason: `镜头 ${shot.shotNo} 涉及角色「${char?.name}」变更`,
        });
      }

      minimalRepairActions.push({
        action: 'rerun_continuity_check',
        targetType: 'project',
        priority: 'now',
        reason: '角色变更后重新检查连续性',
      });
    } else if (affectedShots.length <= 10) {
      // 中等数量 → character_related
      recommendedScope = 'character_related';
      reasonParts.push(`该角色影响 ${affectedShots.length} 个镜头，需要系统修复`);

      for (const shot of affectedShots) {
        minimalRepairActions.push({
          action: 'review_specific_shots',
          targetType: 'shot',
          targetId: shot.id,
          priority: affectedShots.indexOf(shot) < 3 ? 'now' : 'next',
          reason: `镜头 ${shot.shotNo} 涉及角色变更`,
        });
      }

      minimalRepairActions.push({
        action: 'reconfirm_character',
        targetType: 'character',
        targetId: charId,
        priority: 'now',
        reason: `角色「${char?.name}」资产变更后重新确认`,
      });

      minimalRepairActions.push({
        action: 'rerun_continuity_check',
        targetType: 'project',
        priority: 'now',
        reason: '角色变更后运行连续性检查',
      });
    } else {
      // 大量镜头 → 考虑 full rebuild，但需要明确条件
      if (confirmedShotCount > affectedShots.length * 0.5) {
        fullRebuildIndicators.push(
          `涉及 ${affectedShots.length} 个镜头，其中 ${confirmedShotCount} 个已确认`,
          '大量已确认内容受影响',
        );
      }
      recommendedScope = 'character_related'; // 仍先尝试局部
      reasonParts.push(`角色影响 ${affectedShots.length} 个镜头，优先局部修复，必要时再全量重建`);

      for (const shot of affectedShots.slice(0, 10)) {
        minimalRepairActions.push({
          action: 'review_specific_shots',
          targetType: 'shot',
          targetId: shot.id,
          priority: 'next',
          reason: `镜头 ${shot.shotNo} 涉及角色变更`,
        });
      }

      minimalRepairActions.push({
        action: 'rerun_continuity_check',
        targetType: 'project',
        priority: 'now',
        reason: '大量镜头受影响，需重新检查连续性',
      });
    }
  }

  // 分场变更
  else if (triggerEvent.includes('scene')) {
    const sceneId = changedEntityId;
    const scene = scenes.find(s => s.id === sceneId);
    const affectedShots = shots.filter(s => s.sceneId === sceneId);

    if (affectedShots.length === 0) {
      recommendedScope = 'none';
      reasonParts.push('该分场暂无关联镜头');
      minimalRepairActions.push({
        action: 'review_scene_version',
        targetType: 'scene',
        targetId: sceneId,
        priority: 'next',
        reason: `审查分场「${scene?.title ?? sceneId}」版本变更`,
      });
    } else if (affectedShots.length <= 5) {
      recommendedScope = 'scene_only';
      reasonParts.push(`分场「${scene?.title ?? ''}」变更影响 ${affectedShots.length} 个镜头，局部修复`);

      for (const shot of affectedShots) {
        minimalRepairActions.push({
          action: 'regenerate_scene_shots',
          targetType: 'shot',
          targetId: shot.id,
          priority: 'now',
          reason: `分场变更，刷新镜头 ${shot.shotNo}`,
        });
      }
    } else {
      // 大量镜头变更
      if (isConfirmed && confirmedShotCount > affectedShots.length * 0.7) {
        fullRebuildIndicators.push(
          `${affectedShots.length} 个镜头受影响，其中 ${confirmedShotCount} 个已确认`,
          '高比例已确认内容需要重新审核',
        );
      }
      recommendedScope = 'scene_only';
      reasonParts.push(`分场影响 ${affectedShots.length} 个镜头，优先局部重生成`);

      for (const shot of affectedShots.slice(0, 8)) {
        minimalRepairActions.push({
          action: 'regenerate_scene_shots',
          targetType: 'shot',
          targetId: shot.id,
          priority: affectedShots.indexOf(shot) < 3 ? 'now' : 'next',
          reason: `分场变更，刷新镜头 ${shot.shotNo}`,
        });
      }
    }
  }

  // 镜头直接变更
  else if (triggerEvent.includes('shot')) {
    recommendedScope = 'single_shot';
    reasonParts.push('仅涉及单个镜头的变更');
    minimalRepairActions.push({
      action: 'review_specific_shots',
      targetType: 'shot',
      targetId: changedEntityId,
      priority: 'now',
      reason: '镜头内容变更，标记待复核',
    });

    // 检查是否影响相邻镜头
    const shot = shots.find(s => s.id === changedEntityId);
    if (shot) {
      const adjacentShots = shots.filter(
        s => s.sceneId === shot.sceneId &&
        (Math.abs(s.orderInScene - shot.orderInScene) <= 1)
      );
      for (const adj of adjacentShots) {
        if (adj.id !== changedEntityId) {
          minimalRepairActions.push({
            action: 'review_specific_shots',
            targetType: 'shot',
            targetId: adj.id,
            priority: 'next',
            reason: `镜头 ${adj.shotNo} 与变更镜头相邻，可能受影响`,
          });
        }
      }
    }
  }

  // 连续性问题触发
  else if (triggerEvent.includes('continuity') || issues.length > 0) {
    const blockIssues = issues.filter(i => i.riskLevel === 'block');
    const warningIssues = issues.filter(i => i.riskLevel === 'warning');

    if (blockIssues.length > 0) {
      recommendedScope = 'scene_only';
      reasonParts.push(`${blockIssues.length} 个阻断问题需要优先解决`);
      minimalRepairActions.push({
        action: 'block_final_export_until_resolved',
        targetType: 'project',
        priority: 'now',
        reason: `${blockIssues.length} 个阻断问题尚未解决，禁止正式导出`,
      });

      for (const issue of blockIssues) {
        for (const shotId of issue.affectedShotIds.slice(0, 3)) {
          const shot = shots.find(s => s.id === shotId);
          minimalRepairActions.push({
            action: 'review_specific_shots',
            targetType: 'shot',
            targetId: shotId,
            priority: 'now',
            reason: `阻断问题：${issue.summary}，镜头 ${shot?.shotNo ?? ''}`,
          });
        }
      }

      minimalRepairActions.push({
        action: 'rerun_continuity_check',
        targetType: 'project',
        priority: 'now',
        reason: '解决阻断问题后重新检查连续性',
      });
    } else if (warningIssues.length > 0) {
      recommendedScope = 'none'; // 警告不自动触发重建
      reasonParts.push(`${warningIssues.length} 个警告，建议审查但不强制重建`);
      for (const issue of warningIssues) {
        for (const shotId of issue.affectedShotIds.slice(0, 3)) {
          const shot = shots.find(s => s.id === shotId);
          minimalRepairActions.push({
            action: 'review_specific_shots',
            targetType: 'shot',
            targetId: shotId,
            priority: 'later',
            reason: `警告：${issue.summary}，镜头 ${shot?.shotNo ?? ''}`,
          });
        }
      }
    }
  }

  // ── 3. 全量重建的硬性条件 ──────────────────────────────────
  // 如果有以下情况，应该强烈建议 full rebuild
  if (
    triggerEvent === 'main_reference_replaced' &&
    affectedShotsFromChar(changedEntityId, shots).length > 15 &&
    confirmedShotCount > 10
  ) {
    fullRebuildIndicators.push(
      '主参考图替换影响超过 15 个镜头',
      '其中超过 10 个已确认',
    );
  }

  return {
    recommendedScope,
    reason: reasonParts.join('；') || '无需重建',
    minimalRepairActions,
    fullRebuildIndicators,
    partialRepairIndicators,
  };
}

// ── 辅助函数 ─────────────────────────────────────────────────

function affectedShotsFromChar(charId: string, shots: Shot[]): Shot[] {
  return shots.filter(s =>
    s.characterRefs?.includes(charId) || s.characterId === charId
  );
}

// ── 便捷判断函数 ─────────────────────────────────────────────

/**
 * 判断是否需要用户确认全量重建
 */
export function requiresFullRebuildConfirm(strategy: V3RebuildStrategy): boolean {
  return (
    strategy.fullRebuildIndicators.length > 0 &&
    strategy.recommendedScope !== 'full'
  );
}

/**
 * 获取推荐重建范围的中文标签
 */
export function getRebuildScopeLabel(scope: V3RebuildScope): string {
  const labels: Record<V3RebuildScope, string> = {
    none: '无需重建',
    single_shot: '仅单个镜头',
    scene_only: '局部场次修复',
    character_related: '角色相关内容修复',
    full: '全量重建（需确认）',
  };
  return labels[scope];
}

/**
 * 获取修复动作的中文标签
 */
export function getRepairActionLabel(action: V3MinimalRepairAction): string {
  const labels: Record<V3MinimalRepairAction, string> = {
    review_character_asset: '审查角色资产',
    reconfirm_character: '重新确认角色',
    review_scene_version: '审查分场版本',
    regenerate_scene_shots: '重新生成分场镜头',
    review_specific_shots: '审查特定镜头',
    rerun_continuity_check: '重新运行连续性检查',
    block_final_export_until_resolved: '阻断正式导出',
  };
  return labels[action];
}
