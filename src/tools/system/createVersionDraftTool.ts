import { useAppStore } from '../../store';
import type { Scene, Shot } from '../../types';

export interface CreateVersionDraftParams {
  entityType: 'scene' | 'shot';
  entityId: string;
  draftData: Partial<Scene> | Partial<Shot>;
}

export interface VersionDraftResult {
  success: true;
  versionId: string;
  versionNo: number;
}

/**
 * Create Version Draft Tool
 * Creates a new draft version for scenes or shots.
 * Does NOT save to confirmed state - marks as draft only.
 */
export function createVersionDraftTool(
  params: CreateVersionDraftParams
): VersionDraftResult | { success: false; error: string } {
  const state = useAppStore.getState();
  const { currentProjectId } = state;

  if (!currentProjectId) {
    return { success: false, error: 'No current project' };
  }

  const { entityType, entityId, draftData } = params;

  if (entityType === 'scene') {
    const scene = state.scenes.find(s => s.id === entityId && s.projectId === currentProjectId);
    if (!scene) {
      return { success: false, error: 'Scene not found' };
    }

    // Create a draft update (not a confirmed version)
    state.updateScene(entityId, { ...draftData, status: 'draft' });

    return {
      success: true,
      versionId: `draft_${Date.now()}`,
      versionNo: scene.currentVersionNo,
    };
  }

  if (entityType === 'shot') {
    const shot = state.shots.find(s => s.id === entityId && s.projectId === currentProjectId);
    if (!shot) {
      return { success: false, error: 'Shot not found' };
    }

    // Create a draft update (not a confirmed version)
    state.updateShot(entityId, { ...draftData, status: 'draft' });

    return {
      success: true,
      versionId: `draft_${Date.now()}`,
      versionNo: shot.version,
    };
  }

  return { success: false, error: 'Invalid entity type' };
}

/**
 * Save draft as new version (promotes draft to versioned state)
 */
export function promoteDraftToVersion(params: CreateVersionDraftParams): VersionDraftResult | { success: false; error: string } {
  const state = useAppStore.getState();
  const { currentProjectId } = state;

  if (!currentProjectId) {
    return { success: false, error: 'No current project' };
  }

  const { entityType, entityId, draftData } = params;

  if (entityType === 'scene') {
    // Save scene version creates a version snapshot
    state.saveSceneVersion(entityId, draftData as Partial<Scene>);
    
    const scene = state.scenes.find(s => s.id === entityId);
    return {
      success: true,
      versionId: `sv_${Date.now()}`,
      versionNo: scene?.currentVersionNo ?? 1,
    };
  }

  return { success: false, error: 'Shot versioning not implemented in this tool' };
}
