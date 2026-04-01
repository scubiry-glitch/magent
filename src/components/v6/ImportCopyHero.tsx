import { FileArchive, Info } from 'lucide-react';

interface Props {
  sourceProjectId?: string;
  importedFromPackageId?: string;
  projectName?: string;
}

export function ImportCopyHero({ sourceProjectId, importedFromPackageId, projectName }: Props) {
  return (
    <div className="bg-indigo-950/20 border border-indigo-900/40 rounded-lg p-4 flex items-start gap-3">
      <FileArchive className="w-5 h-5 text-indigo-400 shrink-0 mt-0.5" />
      <div>
        <h3 className="text-sm font-medium text-indigo-300">导入的新工作副本</h3>
        <p className="text-xs text-indigo-400/70 mt-1">
          此项目{importedFromPackageId ? `是从「${importedFromPackageId}」` : ''}导入的新工作副本。内容级确认状态已保留，但需重新确认工作状态。
        </p>
        {sourceProjectId && (
          <div className="flex items-center gap-1 mt-2 text-[10px] text-indigo-500/60">
            <Info className="w-3 h-3" />
            原始项目ID：{sourceProjectId}
          </div>
        )}
      </div>
    </div>
  );
}
