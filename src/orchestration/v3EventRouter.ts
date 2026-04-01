// ============================================================
// AI Director Studio — V3 Event Router
// 统一事件路由：页面意图 → orchestration layer
// V3 规范：页面只表达用户意图，AI 关键动作统一进入 orchestration layer
// ============================================================

import { emitEventTool } from '../tools/system/emitEventTool';
import { getOrchestrationEngine, executeWorkflowAction } from './orchestrationEngine';
import { getTriggeringWorkflow } from './workflowRegistry';

// ── V3 事件类型 ───────────────────────────────────────────────

export type V3EventType =
  // 项目生命周期
  | 'project_created'
  | 'startup_saved'
  | 'startup_generated'

  // 角色事件
  | 'character_created'
  | 'character_main_ref_set'
  | 'character_main_ref_replaced'
  | 'character_director_confirmed'

  // 分场事件
  | 'scene_version_created'
  | 'confirmed_scene_modified'
  | 'confirmed_scene_director_confirmed'

  // 镜头事件
  | 'shot_plan_generated'
  | 'shot_version_created'
  | 'confirmed_shot_modified'
  | 'confirmed_shot_director_confirmed'

  // 连续性事件
  | 'continuity_check_run'
  | 'continuity_block_resolved'
  | 'main_reference_replaced'

  // 导出事件
  | 'export_draft_requested'
  | 'export_final_requested'

  // Skill 事件
  | 'skill_uploaded'
  | 'skill_equipped'
  | 'skill_test_completed'

  // 高影响动作事件（必须经过 confirm gate）
  | 'high_impact_rebuild_requested'
  | 'repair_scope_decided'
  | 'full_rebuild_confirmed'
  | 'partial_rebuild_confirmed';

// ── V3 影响级别 ───────────────────────────────────────────────

export type V3ImpactLevel = 'low' | 'medium' | 'high' | 'critical';

// ── V3 事件定义 ───────────────────────────────────────────────

interface V3EventDefinition {
  eventType: V3EventType;
  impactLevel: V3ImpactLevel;
  requiresOrchestration: boolean;
  allowedAutoActions: string[];  // 允许的自动动作
  blockedActions: string[];      // 禁止的自动动作
  workflowTrigger?: string;       // 触发的 workflow
  description: string;
}

export const V3_EVENT_DEFINITIONS: Record<V3EventType, V3EventDefinition> = {
  // ── 项目生命周期 ──────────────────────────────────────────
  project_created: {
    eventType: 'project_created',
    impactLevel: 'medium',
    requiresOrchestration: true,
    allowedAutoActions: ['emit_event', 'write_timeline'],
    blockedActions: ['auto_full_rebuild', 'auto_override_confirmed'],
    workflowTrigger: 'startup_flow',
    description: '新项目创建',
  },
  startup_saved: {
    eventType: 'startup_saved',
    impactLevel: 'medium',
    requiresOrchestration: true,
    allowedAutoActions: ['emit_event', 'write_timeline', 'mark_review_pending'],
    blockedActions: ['auto_full_rebuild'],
    description: '启动结果保存',
  },
  startup_generated: {
    eventType: 'startup_generated',
    impactLevel: 'low',
    requiresOrchestration: false,
    allowedAutoActions: ['emit_event', 'write_timeline'],
    blockedActions: [],
    description: '启动结果生成',
  },

  // ── 角色事件 ───────────────────────────────────────────────
  character_created: {
    eventType: 'character_created',
    impactLevel: 'low',
    requiresOrchestration: false,
    allowedAutoActions: ['emit_event', 'write_timeline'],
    blockedActions: [],
    description: '创建新角色',
  },
  character_main_ref_set: {
    eventType: 'character_main_ref_set',
    impactLevel: 'low',
    requiresOrchestration: false,
    allowedAutoActions: ['emit_event', 'write_timeline'],
    blockedActions: [],
    description: '设置主参考图（首次）',
  },
  character_main_ref_replaced: {
    eventType: 'character_main_ref_replaced',
    impactLevel: 'high',
    requiresOrchestration: true,
    allowedAutoActions: ['emit_event', 'write_timeline', 'mark_review_pending', 'run_impact_analysis'],
    blockedActions: ['auto_full_rebuild', 'auto_override_confirmed', 'auto_rewrite_shots'],
    workflowTrigger: 'continuity_repair_flow',
    description: '替换主参考图（高影响）',
  },
  character_director_confirmed: {
    eventType: 'character_director_confirmed',
    impactLevel: 'medium',
    requiresOrchestration: false,
    allowedAutoActions: ['emit_event', 'write_timeline'],
    blockedActions: [],
    description: '角色导演确认',
  },

  // ── 分场事件 ───────────────────────────────────────────────
  scene_version_created: {
    eventType: 'scene_version_created',
    impactLevel: 'low',
    requiresOrchestration: false,
    allowedAutoActions: ['emit_event', 'write_timeline'],
    blockedActions: [],
    description: '创建分场版本',
  },
  confirmed_scene_modified: {
    eventType: 'confirmed_scene_modified',
    impactLevel: 'high',
    requiresOrchestration: true,
    allowedAutoActions: ['emit_event', 'write_timeline', 'mark_review_pending', 'run_impact_analysis', 'generate_repair_suggestion'],
    blockedActions: ['auto_full_rebuild', 'auto_override_confirmed', 'auto_rewrite_shots'],
    workflowTrigger: 'continuity_repair_flow',
    description: '已确认分场被修改（高影响）',
  },
  confirmed_scene_director_confirmed: {
    eventType: 'confirmed_scene_director_confirmed',
    impactLevel: 'medium',
    requiresOrchestration: false,
    allowedAutoActions: ['emit_event', 'write_timeline'],
    blockedActions: [],
    description: '分场导演确认',
  },

  // ── 镜头事件 ───────────────────────────────────────────────
  shot_plan_generated: {
    eventType: 'shot_plan_generated',
    impactLevel: 'medium',
    requiresOrchestration: true,
    allowedAutoActions: ['emit_event', 'write_timeline', 'mark_review_pending'],
    blockedActions: ['auto_full_rebuild'],
    workflowTrigger: 'story_to_shots_flow',
    description: '生成镜头表',
  },
  shot_version_created: {
    eventType: 'shot_version_created',
    impactLevel: 'low',
    requiresOrchestration: false,
    allowedAutoActions: ['emit_event', 'write_timeline'],
    blockedActions: [],
    description: '创建镜头版本',
  },
  confirmed_shot_modified: {
    eventType: 'confirmed_shot_modified',
    impactLevel: 'critical',
    requiresOrchestration: true,
    allowedAutoActions: ['emit_event', 'write_timeline', 'mark_review_pending', 'run_impact_analysis', 'generate_repair_suggestion'],
    blockedActions: ['auto_full_rebuild', 'auto_override_confirmed'],
    workflowTrigger: 'continuity_repair_flow',
    description: '已确认镜头被修改（关键影响）',
  },
  confirmed_shot_director_confirmed: {
    eventType: 'confirmed_shot_director_confirmed',
    impactLevel: 'medium',
    requiresOrchestration: false,
    allowedAutoActions: ['emit_event', 'write_timeline'],
    blockedActions: [],
    description: '镜头导演确认',
  },

  // ── 连续性事件 ─────────────────────────────────────────────
  continuity_check_run: {
    eventType: 'continuity_check_run',
    impactLevel: 'low',
    requiresOrchestration: false,
    allowedAutoActions: ['emit_event', 'write_timeline', 'write_decision_record'],
    blockedActions: [],
    description: '运行连续性检查',
  },
  continuity_block_resolved: {
    eventType: 'continuity_block_resolved',
    impactLevel: 'medium',
    requiresOrchestration: true,
    allowedAutoActions: ['emit_event', 'write_timeline', 'mark_resolved'],
    blockedActions: ['auto_override_confirmed'],
    workflowTrigger: 'continuity_repair_flow',
    description: '连续性阻断已解决',
  },
  main_reference_replaced: {
    eventType: 'main_reference_replaced',
    impactLevel: 'high',
    requiresOrchestration: true,
    allowedAutoActions: ['emit_event', 'write_timeline', 'run_impact_analysis', 'generate_repair_suggestion'],
    blockedActions: ['auto_full_rebuild', 'auto_override_confirmed'],
    workflowTrigger: 'continuity_repair_flow',
    description: '主参考图被替换',
  },

  // ── 导出事件 ───────────────────────────────────────────────
  export_draft_requested: {
    eventType: 'export_draft_requested',
    impactLevel: 'medium',
    requiresOrchestration: true,
    allowedAutoActions: ['emit_event', 'write_timeline', 'validate_export_gate', 'export_draft_package'],
    blockedActions: ['auto_full_rebuild'],
    workflowTrigger: 'export_final_flow',
    description: '请求导出草案包',
  },
  export_final_requested: {
    eventType: 'export_final_requested',
    impactLevel: 'critical',
    requiresOrchestration: true,
    allowedAutoActions: ['emit_event', 'write_timeline', 'validate_export_gate'],
    blockedActions: ['auto_full_rebuild', 'auto_force_export'],
    workflowTrigger: 'export_final_flow',
    description: '请求导出正式包（关键）',
  },

  // ── Skill 事件 ─────────────────────────────────────────────
  skill_uploaded: {
    eventType: 'skill_uploaded',
    impactLevel: 'medium',
    requiresOrchestration: true,
    allowedAutoActions: ['emit_event', 'write_timeline', 'parse_skill', 'estimate_impact'],
    blockedActions: ['auto_equip_skill', 'auto_override_confirmed'],
    workflowTrigger: 'skill_equip_review_flow',
    description: 'Skill 上传',
  },
  skill_equipped: {
    eventType: 'skill_equipped',
    impactLevel: 'high',
    requiresOrchestration: true,
    allowedAutoActions: ['emit_event', 'write_timeline', 'update_agent_card', 'run_test_mode'],
    blockedActions: ['auto_override_confirmed', 'auto_full_rebuild'],
    workflowTrigger: 'skill_equip_review_flow',
    description: 'Skill 装配到 Agent',
  },
  skill_test_completed: {
    eventType: 'skill_test_completed',
    impactLevel: 'low',
    requiresOrchestration: false,
    allowedAutoActions: ['emit_event', 'write_timeline', 'update_test_result'],
    blockedActions: [],
    description: 'Skill 测试完成',
  },

  // ── 高影响动作 ─────────────────────────────────────────────
  high_impact_rebuild_requested: {
    eventType: 'high_impact_rebuild_requested',
    impactLevel: 'critical',
    requiresOrchestration: true,
    allowedAutoActions: ['emit_event', 'write_timeline', 'run_impact_analysis', 'show_repair_options'],
    blockedActions: ['auto_full_rebuild', 'auto_override_confirmed'],
    workflowTrigger: 'continuity_repair_flow',
    description: '请求高影响重建',
  },
  repair_scope_decided: {
    eventType: 'repair_scope_decided',
    impactLevel: 'high',
    requiresOrchestration: true,
    allowedAutoActions: ['emit_event', 'write_timeline', 'mark_affected_entities'],
    blockedActions: ['auto_full_rebuild'],
    description: '修复范围已决定',
  },
  full_rebuild_confirmed: {
    eventType: 'full_rebuild_confirmed',
    impactLevel: 'critical',
    requiresOrchestration: true,
    allowedAutoActions: ['emit_event', 'write_timeline', 'execute_full_rebuild'],
    blockedActions: [],
    description: '全量重建已确认（需用户确认）',
  },
  partial_rebuild_confirmed: {
    eventType: 'partial_rebuild_confirmed',
    impactLevel: 'high',
    requiresOrchestration: true,
    allowedAutoActions: ['emit_event', 'write_timeline', 'execute_partial_rebuild'],
    blockedActions: ['auto_full_rebuild'],
    description: '局部重建已确认',
  },
};

// ── V3 确认闸门 ───────────────────────────────────────────────

export interface V3ConfirmGate {
  eventType: V3EventType;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  confirmVariant?: 'default' | 'danger';
  affectedScope?: string[];
  risks?: string[];
}

/**
 * 需要确认闸门的事件列表
 * 这些事件在自动处理前必须用户确认
 */
export const V3_CONFIRM_GATES: Record<V3EventType, V3ConfirmGate | null> = {
  character_main_ref_replaced: {
    eventType: 'character_main_ref_replaced',
    title: '替换主参考图（高影响）',
    description: '此操作将触发连续性影响分析。受影响的分场和镜头将进入「待复核」状态。',
    confirmLabel: '确认替换并分析影响',
    cancelLabel: '取消',
    confirmVariant: 'danger',
    risks: [
      '已确认的分场可能需要重新审核',
      '镜头表中的相关镜头将标记为待复核',
      '可能触发连续性修复工作流',
    ],
  },
  confirmed_scene_modified: {
    eventType: 'confirmed_scene_modified',
    title: '修改已确认的分场（高影响）',
    description: '修改已确认的分场内容将触发影响范围分析和修复建议。',
    confirmLabel: '确认修改并分析影响',
    cancelLabel: '取消',
    confirmVariant: 'danger',
  },
  confirmed_shot_modified: {
    eventType: 'confirmed_shot_modified',
    title: '修改已确认的镜头（关键影响）',
    description: '修改已确认镜头将触发详细的影响分析。请确认此修改。',
    confirmLabel: '确认修改',
    cancelLabel: '取消',
    confirmVariant: 'danger',
    risks: [
      '可能影响前后镜头的连续性',
      '相关分场可能需要重新审核',
    ],
  },
  main_reference_replaced: {
    eventType: 'main_reference_replaced',
    title: '主参考图替换（高影响）',
    description: '替换主参考图将触发连续性影响分析和修复范围规划。',
    confirmLabel: '确认替换',
    cancelLabel: '取消',
    confirmVariant: 'danger',
    risks: [
      '所有角色的主参考图将被此图影响',
      '受影响的镜头将进入待复核状态',
    ],
  },
  export_final_requested: {
    eventType: 'export_final_requested',
    title: '导出正式包（关键操作）',
    description: '正式包导出前需要通过连续性检查和导演确认。请确保所有内容已审核。',
    confirmLabel: '确认导出正式包',
    cancelLabel: '取消',
    confirmVariant: 'danger',
  },
  skill_equipped: {
    eventType: 'skill_equipped',
    title: '装配 Skill 到 Agent（高影响）',
    description: 'Skill 将影响 Agent 的执行策略和输出质量评估，但不改变权限。',
    confirmLabel: '确认装配',
    cancelLabel: '取消',
  },
  full_rebuild_confirmed: {
    eventType: 'full_rebuild_confirmed',
    title: '全量重建（关键操作）',
    description: '全量重建将重新生成所有分场和镜头。此操作不可撤销。',
    confirmLabel: '确认全量重建',
    cancelLabel: '取消',
    confirmVariant: 'danger',
    risks: [
      '所有已确认内容将被覆盖',
      '此操作不可撤销',
      '建议先导出备份',
    ],
  },
  // 以下事件不需要确认闸门
  project_created: null,
  startup_saved: null,
  startup_generated: null,
  character_created: null,
  character_main_ref_set: null,
  character_director_confirmed: null,
  scene_version_created: null,
  confirmed_scene_director_confirmed: null,
  shot_plan_generated: null,
  shot_version_created: null,
  confirmed_shot_director_confirmed: null,
  continuity_check_run: null,
  continuity_block_resolved: null,
  export_draft_requested: null,
  skill_uploaded: null,
  skill_test_completed: null,
  high_impact_rebuild_requested: null,
  repair_scope_decided: null,
  partial_rebuild_confirmed: null,
};

// ── V3 Event Router ────────────────────────────────────────────

export interface V3EventPayload {
  projectId: string;
  actor: 'user' | 'system' | 'agent';
  targetType?: string;
  targetId?: string;
  metadata?: Record<string, unknown>;
}

export interface V3EventResult {
  eventType: V3EventType;
  dispatched: boolean;
  workflowTriggered?: string;
  requiresConfirm?: boolean;
  confirmGate?: V3ConfirmGate;
  error?: string;
}

/**
 * V3 事件路由器
 * 统一接收页面意图，决定是否触发 workflow
 */
export class V3EventRouter {
  /**
   * 分发事件
   * 1. 查找事件定义
   * 2. 发射事件日志
   * 3. 如需要 orchestration，触发对应 workflow
   * 4. 如需要确认闸门，返回确认信息
   */
  async dispatch(
    eventType: V3EventType,
    payload: V3EventPayload
  ): Promise<V3EventResult> {
    const definition = V3_EVENT_DEFINITIONS[eventType];
    if (!definition) {
      return {
        eventType,
        dispatched: false,
        error: `未知事件类型: ${eventType}`,
      };
    }

    // 1. 发射事件日志
    emitEventTool({
      eventType,
      targetType: payload.targetType ?? 'project',
      targetId: payload.targetId ?? payload.projectId,
      impactLevel: definition.impactLevel,
    });

    // 2. 检查是否需要确认闸门
    const confirmGate = V3_CONFIRM_GATES[eventType];
    if (confirmGate) {
      return {
        eventType,
        dispatched: true,
        requiresConfirm: true,
        confirmGate: {
          ...confirmGate,
          affectedScope: payload.metadata?.affectedScope as string[] | undefined,
        },
      };
    }

    // 3. 检查是否需要 orchestration workflow
    if (definition.requiresOrchestration && definition.workflowTrigger) {
      try {
        const engine = getOrchestrationEngine();
        const result = await engine.executeWorkflow(definition.workflowTrigger, {
          ...payload,
          _eventType: eventType,
        });

        return {
          eventType,
          dispatched: true,
          workflowTriggered: definition.workflowTrigger,
        };
      } catch (err) {
        return {
          eventType,
          dispatched: false,
          error: err instanceof Error ? err.message : 'Workflow 执行失败',
        };
      }
    }

    return {
      eventType,
      dispatched: true,
    };
  }

  /**
   * 检查事件是否需要确认
   */
  requiresConfirm(eventType: V3EventType): boolean {
    return V3_CONFIRM_GATES[eventType] !== null;
  }

  /**
   * 获取事件定义
   */
  getEventDefinition(eventType: V3EventType): V3EventDefinition | undefined {
    return V3_EVENT_DEFINITIONS[eventType];
  }

  /**
   * 获取事件的影响级别
   */
  getImpactLevel(eventType: V3EventType): V3ImpactLevel {
    return V3_EVENT_DEFINITIONS[eventType]?.impactLevel ?? 'low';
  }

  /**
   * 获取事件允许的自动动作
   */
  getAllowedAutoActions(eventType: V3EventType): string[] {
    return V3_EVENT_DEFINITIONS[eventType]?.allowedAutoActions ?? [];
  }

  /**
   * 获取事件禁止的自动动作
   */
  getBlockedActions(eventType: V3EventType): string[] {
    return V3_EVENT_DEFINITIONS[eventType]?.blockedActions ?? [];
  }
}

// ── 全局实例 ─────────────────────────────────────────────────

let _router: V3EventRouter | null = null;

export function getV3EventRouter(): V3EventRouter {
  if (!_router) _router = new V3EventRouter();
  return _router;
}

// ── 便捷入口 ─────────────────────────────────────────────────

export async function dispatchV3Event(
  eventType: V3EventType,
  payload: V3EventPayload
): Promise<V3EventResult> {
  const router = getV3EventRouter();
  return router.dispatch(eventType, payload);
}
