import { useAppStore } from '../../store';
import type { Project, Character, Scene, Shot, StartupResult, ContinuityCheckResult } from '../../types';

export interface ProjectContext {
  project: Project | null;
  startupResults: StartupResult[];
  characters: Character[];
  scenes: Scene[];
  shots: Shot[];
  continuityChecks: ContinuityCheckResult[];
}

/**
 * Load Project Context Tool
 * Retrieves the current project context including all related entities
 * from the Zustand store.
 */
export function loadProjectContextTool(): ProjectContext {
  const state = useAppStore.getState();

  return {
    project: state.currentProject,
    startupResults: state.getCurrentStartupResults(),
    characters: state.getCurrentCharacters(),
    scenes: state.getCurrentScenes(),
    shots: state.getCurrentShots(),
    continuityChecks: state.getCurrentContinuityChecks(),
  };
}

/**
 * Get a summary of the current project context
 */
export function getProjectContextSummary(): string {
  const context = loadProjectContextTool();
  const { project, characters, scenes, shots } = context;

  if (!project) {
    return 'No active project';
  }

  const confirmedChars = characters.filter(c => c.directorConfirmed).length;
  const confirmedScenes = scenes.filter(s => s.directorConfirmed).length;
  const confirmedShots = shots.filter(s => s.directorConfirmed).length;

  return `Project: ${project.name} (${project.phase}/${project.status})
- Characters: ${confirmedChars}/${characters.length} confirmed
- Scenes: ${confirmedScenes}/${scenes.length} confirmed
- Shots: ${confirmedShots}/${shots.length} confirmed
- Continuity: ${project.continuityState}`;
}
