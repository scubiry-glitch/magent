// ============================================================
// AI Director Studio — V3 Orchestration 层统一导出
// 整合所有 orchestration 相关组件
// ============================================================

// Core Engine
export {
  OrchestrationEngine,
  getOrchestrationEngine,
  executeWorkflowAction,
  WorkflowStepDefinition,
  StepResult,
  WorkflowExecutionResult,
  StepStatus,
} from './orchestrationEngine';

// Event Router
export {
  V3EventRouter,
  getV3EventRouter,
  dispatchV3Event,
  V3EventPayload,
  V3EventResult,
  V3EventType,
  V3ImpactLevel,
  V3EventDefinition,
  V3ConfirmGate,
  V3_EVENT_DEFINITIONS,
  V3_CONFIRM_GATES,
} from './v3EventRouter';

// Workflow Registry
export {
  WORKFLOW_DEFINITIONS,
  getWorkflowDefinition,
  getTriggeringWorkflow,
  WorkflowDefinition,
} from './workflowRegistry';

// Linkage Protocol (联动协议执行层)
export {
  V3LinkageProtocolExecutor,
  getV3LinkageProtocol,
  executeEventAutoActions,
  getAllLinkageProtocols,
  FORBIDDEN_AUTO_ACTIONS,
  type LinkageProtocolSummary,
  type AutoActionResult,
  type AutoActionContext,
} from './v3LinkageProtocol';

// Task Types
export type { OrchestrationContext, OrchestrationResult, OrchestrationTask } from './taskTypes';

// 便捷：自动分发高影响事件
export async function dispatchHighImpactEvent(
  eventType: import('./v3EventRouter').V3EventType,
  payload: {
    projectId: string;
    targetId?: string;
    targetType?: string;
    metadata?: Record<string, unknown>;
  }
): Promise<import('./v3EventRouter').V3EventResult> {
  const { dispatchV3Event } = await import('./v3EventRouter');
  return dispatchV3Event(eventType, {
    projectId: payload.projectId,
    actor: 'user',
    targetId: payload.targetId,
    targetType: payload.targetType,
    metadata: payload.metadata,
  });
}
