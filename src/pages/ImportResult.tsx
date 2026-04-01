import { useAppStore } from '../store';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, ArrowRight, FileArchive } from 'lucide-react';

export function ImportResult() {
  const navigate = useNavigate();
  const { lastImportResult } = useAppStore();

  if (!lastImportResult) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-200 p-8 flex items-center justify-center">
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-8 text-center max-w-lg space-y-4">
          <FileArchive className="w-12 h-12 text-zinc-600 mx-auto" />
          <h2 className="text-xl font-semibold text-zinc-300">暂无导入记录</h2>
          <p className="text-sm text-zinc-500">请先从工程文件导入项目。</p>
          <button onClick={() => navigate('/')} className="px-6 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-sm font-medium">
            返回项目列表
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-200 p-8">
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-8 space-y-6">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="w-8 h-8 text-green-400" />
            <div>
              <h1 className="text-xl font-bold text-white">导入成功</h1>
              <p className="text-sm text-zinc-500 mt-1">{lastImportResult.newProjectName}</p>
            </div>
          </div>
          <div className="space-y-2 text-sm text-zinc-400">
            <p>原始项目：{lastImportResult.sourceProjectName ?? '未知'}</p>
            <p>包含内容：共 {lastImportResult.includedRecords?.startupVersions ?? 0} 个启动版本，{lastImportResult.includedRecords?.characters ?? 0} 个角色，{lastImportResult.includedRecords?.scenes ?? 0} 个分场</p>
          </div>
          <div className="flex gap-3 pt-4 border-t border-zinc-800">
            <button onClick={() => navigate('/startup')} className="px-6 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-sm font-medium flex items-center gap-2">
              进入项目 <ArrowRight className="w-4 h-4" />
            </button>
            <button onClick={() => navigate('/')} className="px-6 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-lg text-sm">
              返回列表
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
