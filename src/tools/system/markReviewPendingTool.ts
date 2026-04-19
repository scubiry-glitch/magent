import { useAppStore } from '../../store';
import { EventBus } from '../../lib/eventBus';
import type { ProjectEventType } from '../../types';

export interface MarkReviewPendingParams {
  entityType: 'character' | 'scene' | 'shot';
  entityIds: string[];
  reason?: string;
}

export interface MarkReviewPendingResult {
  success: true;
  markedIds: string[];
}

/**
 * Mark Review Pending Tool
 * Marks entities as review pending in the store and dispatches events.
 */
export function markReviewPendingTool(
  params: MarkReviewPendingParams
): MarkReviewPendingResult | { success: false; error: string } {
  const state = useAppStore.getState();
  const { currentProjectId } = state;

  if (!currentProjectId) {
    return { success: false, error: 'No current project' };
  }

  const { entityType, entityIds, reason } = params;
  const markedIds: string[] = [];

  switch (entityType) {
    case 'character':
      entityIds.forEach(id => {
        const char = state.characters.find(c => c.id === id);
        if (char && char.projectId === currentProjectId) {
          state.updateCharacter(id, {
            status: 'review_pending',
            requiresReconfirm: true,
          });
          markedIds.push(id);

          EventBus.buildAndDispatch(
            'director_confirm_character',
            currentProjectId,
            'agent',
            'character',
            id,
            'medium',
            { requiresDirectorReconfirm: true, payload: { reason } }
          );
        }
      });
      break;

    case 'scene':
      entityIds.forEach(id => {
        const scene = state.scenes.find(s => s.id === id);
        if (scene && scene.projectId === currentProjectId) {
          state.updateScene(id, { status: 'review_pending' });
          markedIds.push(id);

          EventBus.buildAndDispatch(
            'request_director_confirmation',
            currentProjectId,
            'agent',
            'scene',
            id,
            'medium',
            { payload: { reason } }
          );
        }
      });
      break;

    case 'shot':
      state.markShotsReviewPending(entityIds);
      markedIds.push(...entityIds);

      entityIds.forEach(id => {
        EventBus.buildAndDispatch(
          'director_confirm_shot',
          currentProjectId,
          'agent',
          'shot',
          id,
          'medium',
          { requiresDirectorReconfirm: true, payload: { reason } }
        );
      });
      break;
  }

  // Trigger continuity check after marking entities
  state.runContinuityCheck();

  return { success: true, markedIds };
}

/**
 * Clear review pending status (after director confirms)
 */
export function clearReviewPendingTool(params: {
  entityType: 'character' | 'scene' | 'shot';
  entityIds: string[];
}): MarkReviewPendingResult | { success: false; error: string } {
  const state = useAppStore.getState();
  const { currentProjectId } = state;

  if (!currentProjectId) {
    return { success: false, error: 'No current project' };
  }

  const { entityType, entityIds } = params;

  switch (entityType) {
    case 'character':
      entityIds.forEach(id => {
        state.directorConfirmCharacter(id);
      });
      break;

    case 'scene':
      entityIds.forEach(id => {
        state.directorConfirmScene(id);
      });
      break;

    case 'shot':
      entityIds.forEach(id => {
        state.directorConfirmShot(id);
      });
      break;
  }

  return { success: true, markedIds: entityIds };
}
