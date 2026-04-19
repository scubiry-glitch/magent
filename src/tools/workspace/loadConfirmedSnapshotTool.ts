import { useAppStore } from '../../store';
import type { Character, Scene, Shot, SceneVersion } from '../../types';

export interface ConfirmedSnapshot {
  confirmedCharacters: Character[];
  confirmedSceneVersions: SceneVersion[];
  confirmedShots: Shot[];
  lastContinuityCheckAt: string | null;
}

/**
 * Load Confirmed Snapshot Tool
 * Retrieves all director-confirmed entities from the store.
 * Used by continuity agent to compare against current state.
 */
export function loadConfirmedSnapshotTool(): ConfirmedSnapshot {
  const state = useAppStore.getState();
  const { currentProjectId } = state;

  if (!currentProjectId) {
    return {
      confirmedCharacters: [],
      confirmedSceneVersions: [],
      confirmedShots: [],
      lastContinuityCheckAt: null,
    };
  }

  const confirmedCharacters = state.characters.filter(
    c => c.projectId === currentProjectId && c.directorConfirmed
  );

  const confirmedScenes = state.scenes.filter(
    s => s.projectId === currentProjectId && s.directorConfirmed
  );

  const confirmedShots = state.shots.filter(
    s => s.projectId === currentProjectId && s.directorConfirmed
  );

  // Get scene versions for confirmed scenes
  const confirmedSceneVersions: SceneVersion[] = [];
  confirmedScenes.forEach(scene => {
    const versions = state.sceneVersions.filter(
      v => v.projectId === currentProjectId && v.sceneId === scene.id
    );
    // Get the confirmed version (highest version that's confirmed)
    const latestConfirmed = versions.find(v => v.directorConfirmed);
    if (latestConfirmed) {
      confirmedSceneVersions.push(latestConfirmed);
    }
  });

  return {
    confirmedCharacters,
    confirmedSceneVersions,
    confirmedShots,
    lastContinuityCheckAt: state.currentProject?.lastContinuityCheckAt ?? null,
  };
}

/**
 * Get a diff summary between current and confirmed states
 */
export function getConfirmedSnapshotDiff(): {
  unconfirmedCharacters: Character[];
  unconfirmedScenes: Scene[];
  unconfirmedShots: Shot[];
  modifiedSinceLastCheck: boolean;
} {
  const state = useAppStore.getState();
  const { currentProjectId } = state;

  if (!currentProjectId) {
    return {
      unconfirmedCharacters: [],
      unconfirmedScenes: [],
      unconfirmedShots: [],
      modifiedSinceLastCheck: false,
    };
  }

  const unconfirmedCharacters = state.characters.filter(
    c => c.projectId === currentProjectId && !c.directorConfirmed
  );

  const unconfirmedScenes = state.scenes.filter(
    s => s.projectId === currentProjectId && !s.directorConfirmed
  );

  const unconfirmedShots = state.shots.filter(
    s => s.projectId === currentProjectId && !s.directorConfirmed
  );

  const lastCheckAt = state.currentProject?.lastContinuityCheckAt;
  const modifiedSinceLastCheck = lastCheckAt
    ? state.scenes.some(s => s.projectId === currentProjectId && new Date(s.updatedAt) > new Date(lastCheckAt))
    : false;

  return {
    unconfirmedCharacters,
    unconfirmedScenes,
    unconfirmedShots,
    modifiedSinceLastCheck,
  };
}
