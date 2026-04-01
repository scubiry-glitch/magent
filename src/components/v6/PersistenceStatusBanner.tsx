import { useAppStore } from '../../store';
import { Clock, CheckCircle2, AlertCircle, RefreshCw, HardDrive } from 'lucide-react';

const statusMap: Record<string, { label: string; color: string }> = {
  idle: { label: '空闲', color: 'text-zinc-400' },
  saving_local: { label: '正在保存...', color: 'text-blue-400' },
  saved_local: { label: '已保存', color: 'text-green-400' },
  save_failed: { label: '保存失败', color: 'text-red-400' },
};

export function PersistenceStatusBanner() {
  const { currentProject } = useAppStore();
  if (!currentProject) return null;

  const status = (currentProject as any).persistenceStatus ?? 'idle';
  const mode = (currentProject as any).persistenceMode ?? 'local_only';
  const cfg = statusMap[status] ?? statusMap.idle;

  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-3 flex items-center gap-3 text-xs">
      <span className={cfg.color}>{cfg.label}</span>
      <span className="text-zinc-600">·</span>
      <HardDrive className="w-3.5 h-3.5 text-zinc-500" />
      <span className="text-zinc-400">{mode === 'local_only' ? '本地存储' : mode === 'cloud_sync' ? '云同步' : '文件模式'}</span>
      {(currentProject as any).hasUnsavedChanges && (
        <>
          <span className="text-zinc-600">·</span>
          <span className="text-orange-400">有未保存更改</span>
        </>
      )}
    </div>
  );
}
