import { AlertTriangle, Download } from 'lucide-react';

interface Props {
  projectName?: string;
  onDismiss?: () => void;
  onExport?: () => void;
  hasShownReminder?: boolean;
}

export function BackupReminderCard({ projectName, onDismiss, onExport }: Props) {
  return (
    <div className="bg-orange-950/20 border border-orange-900/40 rounded-lg p-4 flex items-start gap-3">
      <AlertTriangle className="w-5 h-5 text-orange-400 shrink-0 mt-0.5" />
      <div className="flex-1">
        <h3 className="text-sm font-medium text-orange-300">本地存储风险提醒</h3>
        <p className="text-xs text-orange-400/70 mt-1">
          「{projectName ?? '当前项目'}」目前存储在本地浏览器中，清理浏览器数据可能导致项目丢失。建议尽快导出工程文件备份。
        </p>
        <div className="flex gap-2 mt-3">
          <button onClick={onExport} className="px-3 py-1.5 bg-orange-600 hover:bg-orange-500 text-white rounded text-xs font-medium flex items-center gap-1.5">
            <Download className="w-3.5 h-3.5" /> 导出备份
          </button>
          <button onClick={onDismiss} className="px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-400 rounded text-xs">
            知道了
          </button>
        </div>
      </div>
    </div>
  );
}
