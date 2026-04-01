import { useAppStore } from '../store';

export function useCurrentWorkspace() {
  const store = useAppStore.getState();
  const { currentProjectId, currentProject, projects } = store;
  return { currentProjectId, currentProject, isProjectLoaded: !!currentProject && !!currentProjectId, allProjects: projects };
}

export function useCurrentCharacters() {
  return useAppStore.getState().getCurrentCharacters();
}

export function useCurrentScenes() {
  return useAppStore.getState().getCurrentScenes();
}

export function useCurrentShots() {
  return useAppStore.getState().getCurrentShots();
}

export function useCurrentContinuityChecks() {
  return useAppStore.getState().getCurrentContinuityChecks();
}

export function useLatestContinuityCheck(): any {
  return useAppStore.getState().latestContinuityCheck();
}

export function useContinuityRiskLevel(): 'pass' | 'watch' | 'warning' | 'block' {
  return useAppStore.getState().latestContinuityRiskLevel();
}

export function useCanExportFinal() {
  return useAppStore.getState().canExportFinal();
}

export function usePersistenceStatus() {
  return useAppStore.getState().getPersistenceStatus();
}
