import { useAppStore } from '../store';
import type { Scene, SceneSource } from '../types';

export function getCurrentScenes(): Scene[] {
  return useAppStore.getState().getCurrentScenes();
}

export function createSceneAction(input: {
  sceneNo: string;
  order: number;
  title: string;
  goal: string;
  conflict?: string;
  details?: string;
  dialogue?: string;
  visualAnchor?: string;
  source?: SceneSource;
}): { success: boolean; scene?: Scene; error?: string } {
  const store = useAppStore.getState();
  const { currentProjectId } = store;
  if (!currentProjectId) return { success: false, error: '无当前项目' };

  try {
    const scene = store.createScene({
      sceneNo: input.sceneNo,
      order: input.order,
      title: input.title,
      goal: input.goal,
      conflict: input.conflict ?? '',
      details: input.details ?? '',
      dialogue: input.dialogue ?? '',
      visualAnchor: input.visualAnchor ?? '',
      source: input.source ?? 'manual',
    });
    return { success: true, scene };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : '创建分场失败' };
  }
}

export function updateSceneAction(
  sceneId: string,
  patch: Partial<Scene>
): { success: boolean; scene?: Scene; error?: string; createdNewVersion?: boolean } {
  const store = useAppStore.getState();
  const { currentProjectId, scenes } = store;
  if (!currentProjectId) return { success: false, error: '无当前项目' };

  const scene = scenes.find((s) => s.id === sceneId && s.projectId === currentProjectId);
  if (!scene) return { success: false, error: `找不到分场: ${sceneId}` };

  if (scene.directorConfirmed) {
    const result = saveSceneVersionAction(sceneId, patch as any);
    return { success: result.success, scene: result.scene, error: result.error, createdNewVersion: result.success };
  }

  store.updateScene(sceneId, patch as any);
  const updated = store.scenes.find((s) => s.id === sceneId);
  return { success: true, scene: updated, createdNewVersion: false };
}

export function saveSceneVersionAction(
  sceneId: string,
  draft: Partial<Scene>
): { success: boolean; scene?: Scene; error?: string } {
  const store = useAppStore.getState();
  store.saveSceneVersion(sceneId, draft as any);
  const updated = store.scenes.find((s) => s.id === sceneId);
  return { success: true, scene: updated };
}

export function directorConfirmSceneAction(sceneId: string): { success: boolean; error?: string } {
  const store = useAppStore.getState();
  const { currentProjectId } = store;
  if (!currentProjectId) return { success: false, error: '无当前项目' };

  store.directorConfirmScene(sceneId);
  return { success: true };
}

export function importScenesFromStartupAction(): { success: boolean; scenes?: Scene[]; error?: string; count?: number } {
  const store = useAppStore.getState();
  const { currentProjectId } = store;
  if (!currentProjectId) return { success: false, error: '无当前项目' };

  try {
    const scenes = store.importScenesFromStartup();
    return { success: true, scenes, count: scenes.length };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : '导入分场失败' };
  }
}
