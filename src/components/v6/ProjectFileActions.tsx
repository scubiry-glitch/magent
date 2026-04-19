import { useAppStore } from '../../store';
import { Download, Upload, FileArchive } from 'lucide-react';
import type { Project } from '../../types';

export function ProjectFileActions() {
  const store = useAppStore.getState();
  const currentProject = store.currentProject;

  const handleExport = () => {
    if (!currentProject) return;
    try {
      const { blob, fileName } = store.exportProjectFile();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('[V6] Export failed:', err);
    }
  };

  const handleImport = async (file: File) => {
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      const manifest = data.manifest as Record<string, unknown>;
      store.importProjectFile(manifest, data);
      window.location.href = '/import-result';
    } catch (err) {
      console.error('[V6] Import failed:', err);
    }
  };

  if (!currentProject) return null;

  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-3 flex items-center gap-3">
      <FileArchive className="w-4 h-4 text-zinc-500" />
      <button onClick={handleExport} className="px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded text-xs font-medium flex items-center gap-1.5">
        <Download className="w-3.5 h-3.5" /> 导出工程文件
      </button>
      <label className="px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded text-xs font-medium flex items-center gap-1.5 cursor-pointer">
        <Upload className="w-3.5 h-3.5" /> 导入
        <input type="file" accept=".vdproj,.json" className="hidden" onChange={(e: any) => {
          const file = e.target.files?.[0];
          if (file) handleImport(file);
        }} />
      </label>
    </div>
  );
}
