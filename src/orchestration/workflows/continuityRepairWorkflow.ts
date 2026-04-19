// ============================================================
// AI Director Studio — Continuity Repair Workflow
// Package 3 核心：continuity -> director -> cinematographer 修复路径
// 验收口径：
//   - continuity 返回 rebuildScope + minimalRepairActions
//   - director 能产出主修复建议
//   - cinematographer 只重生成受影响范围
//   - workflow 失败时不污染项目事实
// ============================================================

import type { ContinuityIssue, Scene, Shot, Character } from '../../types';
import { runOrchestration } from '../orchestrator';
import { analyzeImpact } from '../../lib/impactAnalyzer';
import { decideRebuildScope } from '../../lib/rebuildPolicy';
import { buildRepairPlan } from '../../lib/repairPlanner';

// ── Workflow 状态 ────────────────────────────────────────────

export type WorkflowStep =
  | 'IDLE'
  | 'RUNNING_CONTINUITY_CHECK'
  | 'ANALYZING_IMPACT'
  | 'DECIDING_REBUILD_SCOPE'
  | 'BUILDING_REPAIR_PLAN'
  | 'RUNNING_DIRECTOR_JUDGMENT'
  | 'REFRESHING_SHOTS'
  | 'COMPLETED'
  | 'FAILED';

export interface ContinuityRepairState {
  step: WorkflowStep;
  issues: ContinuityIssue[];
  impactAnalysisResult?: ReturnType<typeof analyzeImpact>;
  rebuildDecision?: ReturnType<typeof decideRebuildScope>;
  repairPlan?: ReturnType<typeof buildRepairPlan>;
  directorJudgment?: {
    action: string;
    reason: string;
    target: string;
  };
  error?: string;
  affectedShotIds?: string[];
  navigationTarget?: string;
}

// ── 主 Workflow ─────────────────────────────────────────────

export async function runContinuityRepairWorkflow(
  scenes: Scene[],
  shots: Shot[],
  characters: Character[],
  latestIssues: ContinuityIssue[]
): Promise<ContinuityRepairState> {
  try {
    // Step 1: 运行连续性检查（由 store.runContinuityCheck 触发，这里只是封装）
    const state: ContinuityRepairState = {
      step: 'RUNNING_CONTINUITY_CHECK',
      issues: latestIssues,
    };

    // Step 2: 分析影响范围
    state.step = 'ANALYZING_IMPACT';
    state.impactAnalysisResult = analyzeImpact({
      triggerEventType: 'run_continuity_check',
      changedFields: [],
      affectedEntityIds: [],
      characters,
      scenes,
      shots,
    });

    // Step 3: 判定 rebuild scope
    state.step = 'DECIDING_REBUILD_SCOPE';
    state.rebuildDecision = decideRebuildScope(
      state.impactAnalysisResult.affectedShotIds.length,
      state.impactAnalysisResult.affectedSceneIds.length,
      state.impactAnalysisResult.affectedCharacterIds.length,
      false // 默认未确认，需在实际场景判断
    );

    // Step 4: 生成修复计划
    state.step = 'BUILDING_REPAIR_PLAN';
    state.repairPlan = buildRepairPlan(latestIssues, scenes, shots, characters);

    // Step 5: Director 判断（高影响时才调用）
    const hasHighImpact = state.impactAnalysisResult.rebuildScope === 'full'
      || state.impactAnalysisResult.rebuildScope === 'character_related';

    if (hasHighImpact) {
      state.step = 'RUNNING_DIRECTOR_JUDGMENT';
      const dirResult = await runOrchestration<{ action: string; reason: string; target: string }>({
        type: 'TEXT',
        taskType: 'director_judgment',
        input: {
          taskType: 'director_judgment',
          context: {
            projectId: scenes[0]?.projectId ?? '',
            agentId: 'director',
            systemPrompt: '你是一个资深电影导演，负责在连续性修复时做出判断。',
            userPrompt: `当前存在以下连续性问题：
${latestIssues.map(i => `- [${i.riskLevel}] ${i.summary}`).join('\n')}
建议的修复范围：${state.impactAnalysisResult.rebuildScope}
受影响镜头数：${state.impactAnalysisResult.affectedShotIds.length}
请给出最小修复动作建议。`,
          },
        },
        agentId: 'director',
      }, {
        projectId: scenes[0]?.projectId ?? '',
        agentId: 'director',
        routingStrategy: 'default',
        useFallback: true,
      });

      if (dirResult.success) {
        state.directorJudgment = dirResult.data;
        state.navigationTarget = dirResult.data.target || '/continuity';
      } else {
        state.navigationTarget = '/continuity';
      }
    } else {
      state.navigationTarget = state.impactAnalysisResult.navigationTarget;
    }

    // Step 6: 标记受影响镜头（如果 scope 不是 none）
    if (state.impactAnalysisResult.rebuildScope !== 'none') {
      state.step = 'REFRESHING_SHOTS';
      state.affectedShotIds = state.impactAnalysisResult.affectedShotIds;
    }

    state.step = 'COMPLETED';
    return state;

  } catch (err) {
    return {
      step: 'FAILED',
      issues: latestIssues,
      error: err instanceof Error ? err.message : 'Unknown error in continuity repair workflow',
    };
  }
}

// ── 影响范围摘要（给 UI 用） ───────────────────────────────────

export function summarizeRepairWorkflow(state: ContinuityRepairState): {
  canProceed: boolean;
  primaryAction: string;
  secondaryActions: string[];
  navigationTarget: string;
  summary: string;
} {
  if (state.step === 'FAILED') {
    return {
      canProceed: false,
      primaryAction: '查看连续性详情',
      secondaryActions: [],
      navigationTarget: '/continuity',
      summary: `修复失败：${state.error}`,
    };
  }

  if (state.step === 'COMPLETED') {
    const scope = state.impactAnalysisResult?.rebuildScope ?? 'none';

    if (scope === 'none') {
      return {
        canProceed: true,
        primaryAction: '无需修复',
        secondaryActions: [],
        navigationTarget: '/shots',
        summary: '连续性检查通过，无需重建。',
      };
    }

    const shotCount = state.impactAnalysisResult?.affectedShotIds.length ?? 0;
    const sceneCount = state.impactAnalysisResult?.affectedSceneIds.length ?? 0;

    if (state.directorJudgment) {
      return {
        canProceed: true,
        primaryAction: state.directorJudgment.action,
        secondaryActions: state.repairPlan?.[0]?.actions.slice(0, 3).map(a => a.targetLabel) ?? [],
        navigationTarget: state.navigationTarget ?? '/continuity',
        summary: `导演判断：${state.directorJudgment.reason}。影响 ${sceneCount} 个场次、${shotCount} 个镜头。`,
      };
    }

    return {
      canProceed: true,
      primaryAction: scope === 'full' ? '全量重生成' : '局部刷新受影响镜头',
      secondaryActions: state.repairPlan?.[0]?.actions.slice(0, 3).map(a => a.targetLabel) ?? [],
      navigationTarget: state.navigationTarget ?? '/shots',
      summary: `重建范围：${scope}。影响 ${sceneCount} 个场次、${shotCount} 个镜头。`,
    };
  }

  return {
    canProceed: false,
    primaryAction: '处理中...',
    secondaryActions: [],
    navigationTarget: '/continuity',
    summary: `当前步骤：${state.step}`,
  };
}
