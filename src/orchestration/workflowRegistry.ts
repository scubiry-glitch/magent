// ============================================================
// AI Director Studio — Workflow Registry
// Phase 2: 符合文档第 10 节 workflowRegistry.ts 草案
// 4 条核心 workflow：startup / story_to_shots / continuity_repair / export_final
// ============================================================

import type { WorkflowStepDefinition } from './orchestrationEngine';

export interface WorkflowDefinition {
  workflowId: string;
  label: string;
  purpose: string;
  triggerEvents: string[];
  steps: WorkflowStepDefinition[];
}

export const WORKFLOW_DEFINITIONS: Record<string, WorkflowDefinition> = {
  // ── 1. startup_flow ──────────────────────────────────────
  // 链路：producer -> director -> writer_a
  startup_flow: {
    workflowId: 'startup_flow',
    label: 'Startup Generation Flow',
    purpose: '从创意简述生成故事前提、世界观、角色种子和初始分场',
    triggerEvents: ['generate_startup_result', 'regenerate_startup'],
    steps: [
      {
        stepId: 'producer_phase_check',
        agentName: 'producer',
        skillName: 'readiness_check',
        onSuccess: 'director_style_anchor',
        onFailure: 'workflow_end',
      },
      {
        stepId: 'director_style_anchor',
        agentName: 'director',
        skillName: 'director_reconfirm_decision',
        onSuccess: 'writer_a_scene_skeleton',
        onBlocked: 'workflow_end',
        onFailure: 'workflow_end',
      },
      {
        stepId: 'writer_a_scene_skeleton',
        agentName: 'writer_a',
        skillName: 'scene_outline_generation',
        onSuccess: 'workflow_end',
        onFailure: 'workflow_end',
      },
    ],
  },

  // ── 2. story_to_shots_flow ────────────────────────────────
  // 链路：writer_a/writer_b -> cinematographer -> continuity
  story_to_shots_flow: {
    workflowId: 'story_to_shots_flow',
    label: 'Story to Shots Flow',
    purpose: '从分场内容生成镜头表，执行连续性检查',
    triggerEvents: ['generate_shot_plan', 'save_story_version'],
    steps: [
      {
        stepId: 'cinematographer_shot_plan',
        agentName: 'cinematographer',
        skillName: 'shot_plan_generation',
        onSuccess: 'continuity_check',
        onFailure: 'workflow_end',
      },
      {
        stepId: 'continuity_check',
        agentName: 'continuity',
        skillName: 'impact_analysis',
        onSuccess: 'workflow_end',
        onBlocked: 'workflow_end',
        onFailure: 'workflow_end',
      },
    ],
  },

  // ── 3. continuity_repair_flow ─────────────────────────────
  // 链路：continuity -> director -> cinematographer
  // 符合文档第 10 节 JSON 草案
  continuity_repair_flow: {
    workflowId: 'continuity_repair_flow',
    label: 'Continuity Repair Flow',
    purpose: '在高影响变更后，先分析影响范围，再给修复建议，再决定局部重生成路径',
    triggerEvents: [
      'set_main_reference_image',
      'save_story_version_on_confirmed_scene',
      'save_shot_version_on_confirmed_shot',
      'manual_repair_request',
    ],
    steps: [
      {
        stepId: 'impact_analysis',
        agentName: 'continuity',
        skillName: 'impact_analysis',
        onSuccess: 'repair_scope_planning',
        onBlocked: 'workflow_end',
      },
      {
        stepId: 'repair_scope_planning',
        agentName: 'continuity',
        skillName: 'repair_scope_planning',
        onSuccess: 'director_reconfirm_decision',
        onFailure: 'workflow_end',
      },
      {
        stepId: 'director_reconfirm_decision',
        agentName: 'director',
        skillName: 'director_reconfirm_decision',
        requiresHumanConfirm: true,
        onSuccess: 'shot_regeneration',
        onBlocked: 'workflow_end',
      },
      {
        stepId: 'shot_regeneration',
        agentName: 'cinematographer',
        skillName: 'shot_plan_generation',
        onSuccess: 'workflow_end',
        onFailure: 'workflow_end',
      },
    ],
  },

  // ── 4. export_final_flow ──────────────────────────────────
  // 链路：continuity -> director(confirm gate) -> export system
  export_final_flow: {
    workflowId: 'export_final_flow',
    label: 'Export Final Flow',
    purpose: '导出正式包前验证 confirmed、continuity、director confirm 是否满足条件',
    triggerEvents: ['export_final_package', 'export_draft_package'],
    steps: [
      {
        stepId: 'continuity_export_gate',
        agentName: 'continuity',
        skillName: 'export_gate_validation',
        onSuccess: 'director_export_confirm',
        onBlocked: 'workflow_end',
        onFailure: 'workflow_end',
      },
      {
        stepId: 'director_export_confirm',
        agentName: 'director',
        skillName: 'director_reconfirm_decision',
        onSuccess: 'workflow_end',
        onBlocked: 'workflow_end',
        onFailure: 'workflow_end',
      },
    ],
  },
  // ── 5. skill_equip_review_flow ──────────────────────────────
  // 链路：parser -> evaluator -> recommend -> test -> user confirm
  // 符合文档第 10 节 skill_equip_review_flow 草案
  skill_equip_review_flow: {
    workflowId: 'skill_equip_review_flow',
    label: 'Skill Equip Review Flow',
    purpose: 'Skill 上传后解析分类、评估影响、推荐适配 Agent、测试运行、用户确认后正式装配',
    triggerEvents: ['skill_uploaded', 'skill_equipped'],
    steps: [
      {
        stepId: 'parse_skill',
        agentName: 'producer',
        skillName: 'readiness_check',
        onSuccess: 'evaluate_skill_impact',
        onFailure: 'workflow_end',
      },
      {
        stepId: 'evaluate_skill_impact',
        agentName: 'continuity',
        skillName: 'impact_analysis',
        onSuccess: 'recommend_compatible_agents',
        onFailure: 'workflow_end',
      },
      {
        stepId: 'recommend_compatible_agents',
        agentName: 'director',
        skillName: 'director_reconfirm_decision',
        onSuccess: 'test_mode_run',
        onBlocked: 'workflow_end',
      },
      {
        stepId: 'test_mode_run',
        agentName: 'producer',
        skillName: 'readiness_check',
        onSuccess: 'user_confirm_equip',
        onFailure: 'workflow_end',
      },
      {
        stepId: 'user_confirm_equip',
        agentName: 'producer',
        skillName: 'readiness_check',
        requiresHumanConfirm: true,
        onSuccess: 'write_event_update_card',
        onBlocked: 'workflow_end',
      },
      {
        stepId: 'write_event_update_card',
        agentName: 'producer',
        skillName: 'readiness_check',
        onSuccess: 'workflow_end',
        onFailure: 'workflow_end',
      },
    ],
  },

  // ── 6. main_reference_repair_flow ──────────────────────────
  // 链路：continuity -> director -> cinematographer -> user confirm
  // 符合文档第 10 节 main_reference_repair_flow 草案
  main_reference_repair_flow: {
    workflowId: 'main_reference_repair_flow',
    label: 'Main Reference Repair Flow',
    purpose: '主参考图替换后分析影响范围、出修复建议、导演确认后执行修复',
    triggerEvents: ['main_reference_replaced', 'character_main_ref_replaced'],
    steps: [
      {
        stepId: 'impact_analysis',
        agentName: 'continuity',
        skillName: 'impact_analysis',
        onSuccess: 'repair_scope_planning',
        onBlocked: 'workflow_end',
      },
      {
        stepId: 'repair_scope_planning',
        agentName: 'continuity',
        skillName: 'repair_scope_planning',
        onSuccess: 'director_reconfirm_decision',
        onFailure: 'workflow_end',
      },
      {
        stepId: 'director_reconfirm_decision',
        agentName: 'director',
        skillName: 'director_reconfirm_decision',
        requiresHumanConfirm: true,
        onSuccess: 'regenerate_affected_scope',
        onBlocked: 'workflow_end',
      },
      {
        stepId: 'regenerate_affected_scope',
        agentName: 'cinematographer',
        skillName: 'shot_plan_generation',
        onSuccess: 'workflow_end',
        onFailure: 'workflow_end',
      },
    ],
  },

  // ── 7. confirmed_scene_change_flow ────────────────────────
  // 链路：version draft -> continuity -> cinematographer -> producer -> user confirm
  // 符合文档第 10 节 confirmed_scene_change_flow 草案
  confirmed_scene_change_flow: {
    workflowId: 'confirmed_scene_change_flow',
    label: 'Confirmed Scene Change Flow',
    purpose: '已确认分场被修改后创建版本草案、分析影响、映射镜头、建议修复范围、用户确认',
    triggerEvents: ['confirmed_scene_modified', 'scene_version_created'],
    steps: [
      {
        stepId: 'version_draft_create',
        agentName: 'producer',
        skillName: 'readiness_check',
        onSuccess: 'continuity_impact_analysis',
        onFailure: 'workflow_end',
      },
      {
        stepId: 'continuity_impact_analysis',
        agentName: 'continuity',
        skillName: 'impact_analysis',
        onSuccess: 'affected_shot_mapping',
        onBlocked: 'workflow_end',
      },
      {
        stepId: 'affected_shot_mapping',
        agentName: 'cinematographer',
        skillName: 'shot_plan_generation',
        onSuccess: 'producer_status_suggestion',
        onFailure: 'workflow_end',
      },
      {
        stepId: 'producer_status_suggestion',
        agentName: 'producer',
        skillName: 'readiness_check',
        onSuccess: 'user_confirm_repair_scope',
        onFailure: 'workflow_end',
      },
      {
        stepId: 'user_confirm_repair_scope',
        agentName: 'producer',
        skillName: 'readiness_check',
        requiresHumanConfirm: true,
        onSuccess: 'workflow_end',
        onBlocked: 'workflow_end',
      },
    ],
  },
};

// ── 便捷查找 ─────────────────────────────────────────────

export function getWorkflowDefinition(workflowId: string): WorkflowDefinition | undefined {
  return WORKFLOW_DEFINITIONS[workflowId];
}

export function getTriggeringWorkflow(eventType: string): WorkflowDefinition[] {
  return Object.values(WORKFLOW_DEFINITIONS).filter(w =>
    w.triggerEvents.includes(eventType)
  );
}
