import { useAppStore } from '../store';
import type { Shot, ShotStatus } from '../types';

export function getCurrentShots(): Shot[] {
  return useAppStore.getState().getCurrentShots();
}

export function getShotsByScene(sceneId: string): Shot[] {
  return getCurrentShots().filter((s) => s.sceneId === sceneId);
}

export function canGenerateShots(): {
  ok: boolean;
  reason?: string;
  fixPath?: string;
  missingRequirements: string[];
} {
  const store = useAppStore.getState();
  const scenes = store.getCurrentScenes();
  const chars = store.getCurrentCharacters();
  const style = store.currentProject?.style;

  const missing: string[] = [];
  if (scenes.length === 0) missing.push('分场数据');
  if (chars.length === 0) missing.push('角色资产');
  if (!style) missing.push('项目风格');

  if (missing.length > 0) {
    return {
      ok: false,
      reason: `生成镜头表前需要：${missing.join('、')}`,
      fixPath: missing.includes('分场数据') ? '/story' : '/characters',
      missingRequirements: missing,
    };
  }

  return { ok: true, missingRequirements: [] };
}

export function generateShotsAction(): { success: boolean; shots?: Shot[]; error?: string } {
  const store = useAppStore.getState();
  const { currentProjectId } = store;
  if (!currentProjectId) return { success: false, error: '无当前项目' };

  const gate = canGenerateShots();
  if (!gate.ok) return { success: false, error: gate.reason };

  try {
    const shots = store.generateShots();
    return { success: true, shots };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : '生成镜头表失败' };
  }
}

export function directorConfirmShotAction(shotId: string): { success: boolean; error?: string } {
  const store = useAppStore.getState();
  const { currentProjectId } = store;
  if (!currentProjectId) return { success: false, error: '无当前项目' };

  store.directorConfirmShot(shotId);
  return { success: true };
}

export function getShotConfirmStats(): {
  total: number; confirmed: number; draft: number;
  reviewPending: number; confirmedRate: number; needsAttention: boolean;
} {
  const shots = getCurrentShots();
  const confirmed = shots.filter((s) => s.directorConfirmed).length;
  const draft = shots.filter((s) => !s.directorConfirmed && s.status === 'draft').length;
  const reviewPending = shots.filter((s) => s.status === 'review_pending').length;

  return {
    total: shots.length,
    confirmed,
    draft,
    reviewPending,
    confirmedRate: shots.length > 0 ? Math.round((confirmed / shots.length) * 100) : 0,
    needsAttention: reviewPending > 0,
  };
}
