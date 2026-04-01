import { useAppStore } from '../../store';

export interface RepairAction {
  actionType: string;
  targetType: string;
  targetId: string;
  reason: string;
  priority: 'now' | 'next' | 'later';
}

export async function executeContinuityRepairFlow(): Promise<{
  success: boolean;
  actions: RepairAction[];
  error?: string;
}> {
  const store = useAppStore.getState();
  const check = store.latestContinuityCheck();
  if (!check) return { success: false, actions: [], error: '无连续性检查结果' };

  const actions: RepairAction[] = check.issues
    .filter((i: any) => i.riskLevel === 'block' || i.riskLevel === 'warning')
    .map((issue: any) => ({
      actionType: issue.recommendedActions?.[0] ?? 'mark_review_pending',
      targetType: issue.affectedShotIds?.length > 0 ? 'shot' :
                  issue.affectedSceneIds?.length > 0 ? 'scene' : 'character',
      targetId: issue.affectedShotIds?.[0] ?? issue.affectedSceneIds?.[0] ?? issue.affectedCharacterIds?.[0] ?? '',
      reason: issue.summary,
      priority: issue.riskLevel === 'block' ? 'now' as const : 'next' as const,
    }));

  return { success: true, actions };
}
