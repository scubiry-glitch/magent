import { useAppStore } from '../../store';
import { Clock, CheckCircle2, AlertCircle, HardDrive } from 'lucide-react';

const STATUS_CONFIG: Record<string, { label: string; color: string }> = {
  idle: { label: '空闲', color: 'text-zinc-400' },
  saving_local: { label: '保存中...', color: 'text-blue-400' },
  saved_local: { label: '已保存', color: 'text-green-400' },
  save_failed: { label: '保存失败', color: 'text-red-400' },
};

const MODE_CONFIG: Record<string, { label: string }> = {
  local_only: { label: '本地存储' },
  cloud_sync: { label: '云同步' },
  file_based: { label: '文件模式' },
};

export function SaveStatusCard() {
  const { currentProject } = useAppStore();
  if (!currentProject) return null;

  const status = (currentProject as any).persistenceStatus ?? 'idle';
  const mode = (currentProject as any).persistenceMode ?? 'local_only';
  const lastSaved = (currentProject as any).lastSavedAt;

  const sCfg = STATUS_CONFIG[status] ?? STATUS_CONFIG.idle;
  const mCfg = MODE_CONFIG[mode] ?? MODE_CONFIG.local_only;

  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-3 space-y-2">
      <div className="text-xs text-zinc-500 uppercase tracking-wider">存储状态</div>
      <div className="flex items-center gap-2">
        {status === 'saved_local' ? (
          <CheckCircle2 className={`w-4 h-4 ${sCfg.color}`} />
        ) : status === 'save_failed' ? (
          <AlertCircle className={`w-4 h-4 ${sCfg.color}`} />
        ) : (
          <Clock className={`w-4 h-4 ${sCfg.color}`} />
        )}
        <span className={`text-xs font-medium ${sCfg.color}`}>{sCfg.label}</span>
      </div>
      <div className="flex items-center gap-2">
        <HardDrive className="w-3.5 h-3.5 text-zinc-500" />
        <span className="text-xs text-zinc-400">{mCfg.label}</span>
      </div>
      {lastSaved && (
        <div className="text-[10px] text-zinc-600">
          上次保存：{new Date(lastSaved).toLocaleString('zh-CN', { hour12: false })}
        </div>
      )}
    </div>
  );
}
