import { useAppStore } from '../store';
import type { ExportType, ExportRecord } from '../types';

export function exportDraftPackageAction(): { success: boolean; record?: ExportRecord; error?: string } {
  const store = useAppStore.getState();
  const { currentProjectId } = store;
  if (!currentProjectId) return { success: false, error: '无当前项目' };

  try {
    const record = store.exportPackage('draft');
    return { success: true, record };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : '导出草案包失败' };
  }
}

export function exportFinalPackageAction(): {
  success: boolean;
  record?: ExportRecord;
  error?: string;
  blocked?: boolean;
  blockReasons?: string[];
} {
  const store = useAppStore.getState();
  const { currentProjectId } = store;
  if (!currentProjectId) return { success: false, error: '无当前项目' };

  const { blocked, reasons } = isExportBlockedAction();
  if (blocked) {
    return { success: false, blocked: true, blockReasons: reasons };
  }

  try {
    const record = store.exportPackage('final');
    return { success: true, record };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : '导出正式包失败' };
  }
}

function isExportBlockedAction(): { blocked: boolean; reasons: string[] } {
  const risk = useAppStore.getState().latestContinuityRiskLevel();
  const reasons: string[] = [];
  if (risk === 'block') reasons.push('连续性检查存在阻断项');
  return { blocked: reasons.length > 0, reasons };
}
