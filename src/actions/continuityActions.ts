import { useAppStore } from '../store';
import type { ContinuityCheckResult, ContinuityIssue } from '../types';

export function getLatestContinuityCheck(): ContinuityCheckResult | null {
  return useAppStore.getState().latestContinuityCheck();
}

export function runContinuityCheckAction(): {
  success: boolean;
  result?: ContinuityCheckResult;
  error?: string;
} {
  const store = useAppStore.getState();
  const { currentProjectId } = store;
  if (!currentProjectId) return { success: false, error: '无当前项目' };

  try {
    const result = store.runContinuityCheck();
    return { success: true, result };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : '连续性检查失败' };
  }
}

export function getCurrentRiskLevel(): 'pass' | 'watch' | 'warning' | 'block' {
  return useAppStore.getState().latestContinuityRiskLevel();
}

export function isExportBlocked(): { blocked: boolean; reasons: string[] } {
  const risk = getCurrentRiskLevel();
  const store = useAppStore.getState();
  const { currentProject } = store;
  const reasons: string[] = [];

  if (risk === 'block') reasons.push('连续性检查存在阻断项');

  const chars = store.getCurrentCharacters();
  const scenes = store.getCurrentScenes();
  const shots = store.getCurrentShots();

  const unconfirmedChars = chars.filter((c) => !c.directorConfirmed).length;
  const unconfirmedScenes = scenes.filter((s) => !s.directorConfirmed).length;
  const unconfirmedShots = shots.filter((s) => !s.directorConfirmed).length;

  if (unconfirmedChars > 0) reasons.push(`${unconfirmedChars} 个角色未确认`);
  if (unconfirmedScenes > 0) reasons.push(`${unconfirmedScenes} 个分场未确认`);
  if (unconfirmedShots > 0) reasons.push(`${unconfirmedShots} 个镜头未确认`);

  return { blocked: reasons.length > 0, reasons };
}
