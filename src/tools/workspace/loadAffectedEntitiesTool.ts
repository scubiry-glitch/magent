import { useAppStore } from '../../store';
import type { Character, Scene, Shot } from '../../types';

export interface AffectedEntities {
  characters: Character[];
  scenes: Scene[];
  shots: Shot[];
}

/**
 * Load Affected Entities Tool
 * Loads only the specified entities from the store.
 * Used when regenerating shots for specific scenes/characters.
 */
export function loadAffectedEntitiesTool(params: {
  sceneIds?: string[];
  shotIds?: string[];
  characterIds?: string[];
}): AffectedEntities {
  const state = useAppStore.getState();
  const { currentProjectId } = state;

  if (!currentProjectId) {
    return { characters: [], scenes: [], shots: [] };
  }

  const { sceneIds = [], shotIds = [], characterIds = [] } = params;

  const characters = characterIds.length > 0
    ? state.characters.filter(
        c => c.projectId === currentProjectId && characterIds.includes(c.id)
      )
    : [];

  const scenes = sceneIds.length > 0
    ? state.scenes.filter(
        s => s.projectId === currentProjectId && sceneIds.includes(s.id)
      )
    : [];

  const shots = shotIds.length > 0
    ? state.shots.filter(
        s => s.projectId === currentProjectId && shotIds.includes(s.id)
      )
    : [];

  return { characters, scenes, shots };
}

/**
 * Get all shots affected by the given scenes or characters
 */
export function getAffectedShots(params: {
  sceneIds?: string[];
  characterIds?: string[];
}): Shot[] {
  const state = useAppStore.getState();
  const { currentProjectId } = state;

  if (!currentProjectId) {
    return [];
  }

  const { sceneIds = [], characterIds = [] } = params;

  return state.shots.filter(s => {
    if (s.projectId !== currentProjectId) return false;

    // Match by scene ID
    if (sceneIds.length > 0 && sceneIds.includes(s.sceneId)) {
      return true;
    }

    // Match by character reference
    if (characterIds.length > 0) {
      return s.characterRefs.some(ref => characterIds.includes(ref));
    }

    return false;
  });
}
