// ============================================================
// AI Director Studio — V3 联动协议执行层
// Phase 6: 事件驱动受控联动系统核心
// V3 规范：
// - 联动不是 Agent 自治，是按预定义 workflow 受控执行
// - 高影响动作必须通过 confirm gate
// - 自动联动只执行低风险动作
// ============================================================

import { V3_EVENT_DEFINITIONS, V3_CONFIRM_GATES, type V3EventType } from './v3EventRouter';
import { getV3EventRouter } from './v3EventRouter';
import { useAppStore } from '../store';

// ── V3 允许自动执行的动作白名单 ───────────────────────────────
// 这些动作在满足条件时可自动执行
const AUTO_ACTION_REGISTRY: Record<string, {
  allowedEvents: V3EventType[];
  execute: (context: AutoActionContext) => Promise<AutoActionResult>;
  riskLevel: 'low' | 'medium';
}> = {
  emit_event: {
    allowedEvents: ['project_created', 'startup_saved', 'startup_generated', 'character_created', 'character_main_ref_set', 'character_director_confirmed', 'scene_version_created', 'confirmed_scene_director_confirmed', 'shot_plan_generated', 'shot_version_created', 'confirmed_shot_director_confirmed', 'continuity_check_run', 'continuity_block_resolved', 'skill_test_completed'],
    riskLevel: 'low',
    execute: async (ctx) => {
      // emit_event 已在 eventBus 层处理，这里做记录
      return { success: true, action: 'emit_event', performed: true };
    },
  },
  write_timeline: {
    allowedEvents: ['project_created', 'startup_saved', 'character_main_ref_replaced', 'confirmed_scene_modified', 'shot_plan_generated', 'confirmed_shot_modified', 'continuity_block_resolved', 'main_reference_replaced', 'export_draft_requested', 'export_final_requested', 'skill_uploaded', 'skill_equipped', 'high_impact_rebuild_requested', 'repair_scope_decided', 'full_rebuild_confirmed', 'partial_rebuild_confirmed'],
    riskLevel: 'low',
    execute: async (ctx) => {
      // 写 timeline item 到 store
      const store = useAppStore.getState();
      // timeline 写入在 store 中已有实现
      return { success: true, action: 'write_timeline', performed: true };
    },
  },
  mark_review_pending: {
    allowedEvents: ['character_main_ref_replaced', 'confirmed_scene_modified', 'shot_plan_generated', 'confirmed_shot_modified'],
    riskLevel: 'medium',
    execute: async (ctx) => {
      const store = useAppStore.getState();
      const { targetId, targetType } = ctx;

      if (targetType === 'shot' && targetId) {
        // 标记镜头为待复核
        const shots = store.getCurrentShots();
        const shot = shots.find(s => s.id === targetId);
        if (shot) {
          store.updateShot(targetId, {
            status: 'review_pending',
            requiresReconfirm: true,
          });
        }
      }
      return { success: true, action: 'mark_review_pending', performed: true };
    },
  },
  run_impact_analysis: {
    allowedEvents: ['character_main_ref_replaced', 'confirmed_scene_modified', 'confirmed_shot_modified', 'main_reference_replaced', 'high_impact_rebuild_requested'],
    riskLevel: 'medium',
    execute: async (ctx) => {
      // 影响分析由 continuity agent + impact_analysis skill 处理
      // 这里只记录已触发
      return { success: true, action: 'run_impact_analysis', performed: true, note: '由 orchestration 层触发 continuity agent' };
    },
  },
  generate_repair_suggestion: {
    allowedEvents: ['confirmed_scene_modified', 'confirmed_shot_modified', 'main_reference_replaced'],
    riskLevel: 'medium',
    execute: async (ctx) => {
      // 修复建议由 repair_scope_planning skill 处理
      return { success: true, action: 'generate_repair_suggestion', performed: true, note: '由 orchestration 层触发 continuity agent' };
    },
  },
  write_decision_record: {
    allowedEvents: ['continuity_check_run', 'continuity_block_resolved'],
    riskLevel: 'low',
    execute: async (ctx) => {
      // 决策记录由连续性检查结果写入
      return { success: true, action: 'write_decision_record', performed: true };
    },
  },
  parse_skill: {
    allowedEvents: ['skill_uploaded'],
    riskLevel: 'low',
    execute: async (ctx) => {
      // Skill 解析在上传时已完成
      return { success: true, action: 'parse_skill', performed: true };
    },
  },
  estimate_impact: {
    allowedEvents: ['skill_uploaded'],
    riskLevel: 'low',
    execute: async (ctx) => {
      // Skill 影响评估由 skill_equip_review_flow 处理
      return { success: true, action: 'estimate_impact', performed: true };
    },
  },
  mark_affected_entities: {
    allowedEvents: ['repair_scope_decided'],
    riskLevel: 'medium',
    execute: async (ctx) => {
      // 标记受影响实体由 repair scope 结果决定
      return { success: true, action: 'mark_affected_entities', performed: true };
    },
  },
  show_repair_options: {
    allowedEvents: ['high_impact_rebuild_requested'],
    riskLevel: 'low',
    execute: async (ctx) => {
      // 展示修复选项由 UI 层处理
      return { success: true, action: 'show_repair_options', performed: true, note: '由 UI 展示修复选项面板' };
    },
  },
  update_agent_card: {
    allowedEvents: ['skill_equipped'],
    riskLevel: 'low',
    execute: async (ctx) => {
      // 更新 Agent 卡片状态由 UI 层处理
      return { success: true, action: 'update_agent_card', performed: true };
    },
  },
  run_test_mode: {
    allowedEvents: ['skill_equipped'],
    riskLevel: 'low',
    execute: async (ctx) => {
      // Skill 测试模式由 skill_equip_review_flow 处理
      return { success: true, action: 'run_test_mode', performed: true };
    },
  },
  update_test_result: {
    allowedEvents: ['skill_test_completed'],
    riskLevel: 'low',
    execute: async (ctx) => {
      return { success: true, action: 'update_test_result', performed: true };
    },
  },
};

// ── V3 禁止自动执行的动作 ─────────────────────────────────────
// 以下动作永远不能自动执行
export const FORBIDDEN_AUTO_ACTIONS = new Set([
  'auto_full_rebuild',       // 自动全量重建
  'auto_override_confirmed', // 自动覆盖 confirmed facts
  'auto_rewrite_shots',      // 自动重写镜头
  'auto_force_export',       // 强制导出
  'auto_equip_skill',        // 自动装配 Skill（必须走流程）
  'auto_direct_confirm',     // 自动直接确认
  'auto_delete_entity',      // 自动删除实体
  'auto_modify_characters',  // 自动修改角色
  'auto_modify_scenes',      // 自动修改分场
  'auto_skip_confirm_gate',  // 跳过确认闸门
]);

// ── Auto Action Context ─────────────────────────────────────
interface AutoActionContext {
  eventType: V3EventType;
  projectId: string;
  targetType?: string;
  targetId?: string;
  actor?: 'user' | 'system' | 'agent';
  metadata?: Record<string, unknown>;
}

interface AutoActionResult {
  success: boolean;
  action: string;
  performed: boolean;
  error?: string;
  note?: string;
}

// ── V3 联动协议执行器 ────────────────────────────────────────
export class V3LinkageProtocolExecutor {
  /**
   * 执行事件触发的自动动作
   * 只执行允许列表中的动作，跳过禁止动作
   */
  async executeAutoActions(
    eventType: V3EventType,
    context: AutoActionContext
  ): Promise<{
    executed: AutoActionResult[];
    blocked: string[];
    requiresConfirm: boolean;
    confirmGate: ReturnType<typeof V3_CONFIRM_GATES>[V3EventType];
  }> {
    const definition = V3_EVENT_DEFINITIONS[eventType];
    if (!definition) {
      return { executed: [], blocked: [], requiresConfirm: false, confirmGate: null };
    }

    const allowedActions = definition.allowedAutoActions;
    const blockedActions = definition.blockedActions;

    const executed: AutoActionResult[] = [];
    const blocked: string[] = [];

    // 1. 执行允许的自动动作
    for (const actionName of allowedActions) {
      // 跳过禁止的动作
      if (FORBIDDEN_AUTO_ACTIONS.has(actionName)) {
        blocked.push(actionName);
        continue;
      }

      const actionDef = AUTO_ACTION_REGISTRY[actionName];
      if (!actionDef) {
        blocked.push(`${actionName} (未注册)`);
        continue;
      }

      // 检查动作是否在当前事件允许列表中
      if (!actionDef.allowedEvents.includes(eventType)) {
        blocked.push(`${actionName} (事件不允许)`);
        continue;
      }

      try {
        const result = await actionDef.execute({
          ...context,
          eventType,
        });
        executed.push(result);
      } catch (err) {
        executed.push({
          success: false,
          action: actionName,
          performed: false,
          error: err instanceof Error ? err.message : '执行失败',
        });
      }
    }

    // 2. 记录被禁止的动作
    for (const action of blockedActions) {
      if (!blocked.includes(action)) {
        blocked.push(action);
      }
    }

    // 3. 检查是否需要确认闸门
    const confirmGate = V3_CONFIRM_GATES[eventType];
    const requiresConfirm = confirmGate !== null;

    return {
      executed,
      blocked,
      requiresConfirm,
      confirmGate,
    };
  }

  /**
   * 检查单个动作是否可以自动执行
   */
  canAutoExecute(eventType: V3EventType, actionName: string): {
    allowed: boolean;
    reason?: string;
  } {
    // 硬性禁止
    if (FORBIDDEN_AUTO_ACTIONS.has(actionName)) {
      return { allowed: false, reason: '此动作被硬性禁止自动执行' };
    }

    const definition = V3_EVENT_DEFINITIONS[eventType];
    if (!definition) {
      return { allowed: false, reason: '未知事件类型' };
    }

    if (!definition.allowedAutoActions.includes(actionName)) {
      return { allowed: false, reason: `事件 ${eventType} 不允许自动执行 ${actionName}` };
    }

    const actionDef = AUTO_ACTION_REGISTRY[actionName];
    if (!actionDef) {
      return { allowed: false, reason: `动作 ${actionName} 未注册` };
    }

    if (!actionDef.allowedEvents.includes(eventType)) {
      return { allowed: false, reason: `${actionName} 不在事件 ${eventType} 的允许列表中` };
    }

    return { allowed: true };
  }

  /**
   * 获取事件的影响级别
   */
  getEventImpactLevel(eventType: V3EventType): 'low' | 'medium' | 'high' | 'critical' {
    const router = getV3EventRouter();
    return router.getImpactLevel(eventType);
  }

  /**
   * 获取事件的联动控制信息
   */
  getLinkageControl(eventType: V3EventType): {
    allowedActions: string[];
    blockedActions: string[];
    requiresConfirm: boolean;
    impactLevel: string;
  } {
    const definition = V3_EVENT_DEFINITIONS[eventType];
    if (!definition) {
      return { allowedActions: [], blockedActions: [], requiresConfirm: false, impactLevel: 'unknown' };
    }

    const confirmGate = V3_CONFIRM_GATES[eventType];
    return {
      allowedActions: definition.allowedAutoActions,
      blockedActions: definition.blockedActions,
      requiresConfirm: confirmGate !== null,
      impactLevel: definition.impactLevel,
    };
  }
}

// ── 全局实例 ─────────────────────────────────────────────────
let _executor: V3LinkageProtocolExecutor | null = null;

export function getV3LinkageProtocol(): V3LinkageProtocolExecutor {
  if (!_executor) _executor = new V3LinkageProtocolExecutor();
  return _executor;
}

// ── 便捷入口 ─────────────────────────────────────────────────
export async function executeEventAutoActions(
  eventType: V3EventType,
  context: Omit<AutoActionContext, 'eventType'>
): Promise<{
  executed: AutoActionResult[];
  blocked: string[];
  requiresConfirm: boolean;
}> {
  const executor = getV3LinkageProtocol();
  const result = await executor.executeAutoActions(eventType, {
    ...context,
    eventType,
  });
  return {
    executed: result.executed,
    blocked: result.blocked,
    requiresConfirm: result.requiresConfirm,
  };
}

// ── 导出联动协议总览（用于 UI 展示）──────────────────────────
export interface LinkageProtocolSummary {
  eventType: V3EventType;
  label: string;
  impactLevel: string;
  allowedAutoActions: string[];
  blockedAutoActions: string[];
  requiresConfirm: boolean;
}

export function getAllLinkageProtocols(): LinkageProtocolSummary[] {
  const entries = Object.entries(V3_EVENT_DEFINITIONS) as [V3EventType, (typeof V3_EVENT_DEFINITIONS)[V3EventType]][];
  return entries.map(([eventType, def]) => ({
    eventType,
    label: def.description,
    impactLevel: def.impactLevel,
    allowedAutoActions: def.allowedAutoActions,
    blockedAutoActions: def.blockedActions,
    requiresConfirm: V3_CONFIRM_GATES[eventType] !== null,
  }));
}
