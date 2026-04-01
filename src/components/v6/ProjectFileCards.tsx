import { Download, Upload } from 'lucide-react';

interface ExportCardProps {
  onExport?: () => void;
  disabled?: boolean;
}

export function ProjectFileExportCard({ onExport, disabled }: ExportCardProps) {
  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-4">
      <div className="flex items-center gap-2 mb-2">
        <Download className="w-4 h-4 text-blue-400" />
        <h3 className="text-sm font-medium text-zinc-200">导出工程文件</h3>
      </div>
      <p className="text-xs text-zinc-500 mb-3">将项目导出为 .vdproj 工程文件。</p>
      <button onClick={onExport} disabled={disabled} className="px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:bg-zinc-700 disabled:text-zinc-500 text-white rounded text-sm font-medium disabled:cursor-not-allowed">
        导出 .vdproj
      </button>
    </div>
  );
}

interface ImportCardProps {
  onImport?: (file: File) => void;
}

export function ProjectFileImportCard({ onImport }: ImportCardProps) {
  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-4">
      <div className="flex items-center gap-2 mb-2">
        <Upload className="w-4 h-4 text-purple-400" />
        <h3 className="text-sm font-medium text-zinc-200">导入工程文件</h3>
      </div>
      <p className="text-xs text-zinc-500 mb-3">从 .vdproj 文件导入项目，创建为新的工作副本。</p>
      <label className="px-4 py-2 bg-purple-600 hover:bg-purple-500 text-white rounded text-sm font-medium cursor-pointer inline-block">
        选择 .vdproj 文件
        <input type="file" accept=".vdproj,.json" className="hidden" onChange={(e: any) => {
          const file = e.target.files?.[0];
          if (file && onImport) onImport(file);
        }} />
      </label>
    </div>
  );
}
