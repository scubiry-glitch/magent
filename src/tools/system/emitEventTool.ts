import { EventBus } from '../../lib/eventBus';
import type { ProjectEventType, ImpactLevel, TargetType, EventActor } from '../../types';
import { useAppStore } from '../../store';

export interface EmitEventParams {
  eventType: ProjectEventType;
  targetType: TargetType;
  targetId: string;
  impactLevel: ImpactLevel;
  actor?: EventActor;
  payload?: Record<string, unknown>;
  affectedSceneCount?: number;
  affectedShotCount?: number;
  requiresDirectorReconfirm?: boolean;
}

/**
 * Emit Event Tool
 * Dispatches an event through the EventBus with proper typing.
 */
export function emitEventTool(params: EmitEventParams) {
  const { currentProjectId } = useAppStore.getState();

  if (!currentProjectId) {
    console.warn('[emitEventTool] No current project ID available');
    return null;
  }

  const {
    eventType,
    targetType,
    targetId,
    impactLevel,
    actor = 'agent',
    payload,
    affectedSceneCount,
    affectedShotCount,
    requiresDirectorReconfirm,
  } = params;

  return EventBus.buildAndDispatch(
    eventType,
    currentProjectId,
    actor,
    targetType,
    targetId,
    impactLevel,
    {
      payload,
      affectedSceneCount,
      affectedShotCount,
      requiresDirectorReconfirm,
    }
  );
}

/**
 * Quick emit for common event patterns
 */
export function emitAgentRecommendation(
  agentId: string,
  recommendation: string,
  priority: 'low' | 'medium' | 'high'
) {
  return emitEventTool({
    eventType: 'update_agent_route_policy',
    targetType: 'project',
    targetId: agentId,
    impactLevel: priority === 'high' ? 'high' : priority === 'medium' ? 'medium' : 'low',
    payload: { recommendation },
  });
}
