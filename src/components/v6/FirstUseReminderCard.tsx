import { AlertTriangle, Download } from 'lucide-react';

interface Props {
  projectName: string;
  onDismiss: () => void;
  onExport: () => void;
}

export function FirstUseReminderCard({ projectName, onDismiss, onExport }: Props) {
  return (
    <div className="bg-blue-950/20 border border-blue-900/40 rounded-lg p-4 flex items-start gap-3">
      <AlertTriangle className="w-5 h-5 text-blue-400 shrink-0 mt-0.5" />
      <div className="flex-1">
        <h3 className="text-sm font-medium text-blue-300">首次使用建议</h3>
        <p className="text-xs text-blue-400/70 mt-1">
          建议立即导出「{projectName}」的工程文件备份，避免本地存储数据丢失。
        </p>
        <div className="flex gap-2 mt-3">
          <button onClick={onExport} className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded text-xs font-medium flex items-center gap-1.5">
            <Download className="w-3.5 h-3.5" /> 导出备份
          </button>
          <button onClick={onDismiss} className="px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-400 rounded text-xs">
            稍后
          </button>
        </div>
      </div>
    </div>
  );
}
