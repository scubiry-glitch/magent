import { useAppStore } from '../../store';

export interface ProjectSnapshot {
  project: any;
  characters: any[];
  scenes: any[];
  shots: any[];
  startupResults: any[];
  timestamp: string;
  schemaVersion: string;
}

export function buildCurrentProjectSnapshot(): ProjectSnapshot | null {
  const store = useAppStore.getState();
  const { currentProject, currentProjectId } = store;
  if (!currentProject || !currentProjectId) return null;

  return {
    project: currentProject,
    characters: store.getCurrentCharacters(),
    scenes: store.getCurrentScenes(),
    shots: store.getCurrentShots(),
    startupResults: store.getCurrentStartupResults(),
    timestamp: new Date().toISOString(),
    schemaVersion: (currentProject as any).schemaVersion ?? 'v0.2',
  };
}
