/**
 * Preferences 页面 — spec 10.9
 *
 * 核心变化：
 * - 强制只读（spec 10.9 硬规则：recommendation only）
 * - 无写入入口
 * - 展示 influenceScope / confidence / sourceProjectIds
 */
import { Settings, Clock, BookOpen, ArrowLeft, Info, ExternalLink } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAppStore } from '../store';
import { InfluenceScope } from '../types';

const scopeLabels: Record<InfluenceScope, string> = {
  startup_recommendation:  '启动推荐',
  character_visual_hint: '角色视觉提示',
  scene_rhythm_hint:      '分场节奏提示',
  shot_language_hint:      '镜头语言提示',
  export_pack_hint:        '导出包提示',
};

const confidenceColor: Record<string, string> = {
  low:    'bg-zinc-800 text-zinc-400 border-zinc-700',
  medium: 'bg-blue-900/30 text-blue-400 border-blue-900/50',
  high:   'bg-red-900/30 text-red-400 border-red-900/50',
};

export function Preferences() {
  const navigate = useNavigate();
  const { getPreferences, currentProjectId } = useAppStore();
  const preferences = getPreferences();

  return (
    <div className="p-8 max-w-6xl mx-auto space-y-8">
      <div className="flex items-center justify-between border-b border-zinc-800 pb-6">
        <div className="flex items-center gap-4">
          <button
            onClick={() => navigate(currentProjectId ? '/startup' : '/')}
            className="p-2 hover:bg-zinc-800 rounded-full transition-colors text-zinc-400 hover:text-zinc-200"
            title="返回"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-2xl font-semibold text-zinc-100 flex items-center gap-3">
              <Settings className="w-6 h-6 text-blue-500" />
              创作偏好
            </h1>
            <p className="text-sm text-zinc-400 mt-2">系统从您已归档和导出的项目中提炼的创作者级记忆（仅作推荐用）</p>
          </div>
        </div>
      </div>

      {/* 强制只读 Banner */}
      <div className="bg-blue-900/10 border border-blue-900/30 rounded-lg p-4 flex gap-3 items-start">
        <Info className="w-5 h-5 text-blue-400 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="text-sm font-medium text-blue-300">关于创作偏好</p>
          <p className="text-xs text-blue-400/80 leading-relaxed">
            此页面展示的内容为只读状态。系统仅在项目导出或归档后自动分析并更新您的创作者级记忆。
            这些偏好仅用于在未来新项目中提供更贴合个人风格的 AI 推荐，<strong>绝不会直接覆盖或修改当前正在编辑的项目内容</strong>。
          </p>
        </div>
      </div>

      {/* 空态 */}
      {preferences.length === 0 && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-12 text-center space-y-4">
          <div className="w-16 h-16 rounded-full bg-zinc-800 flex items-center justify-center mx-auto">
            <Settings className="w-8 h-8 text-zinc-600" />
          </div>
          <div>
            <h3 className="text-lg font-medium text-zinc-300">暂无创作偏好数据</h3>
            <p className="text-sm text-zinc-500 mt-1">
              偏好数据将在您完成并归档或导出项目后自动提炼生成。
            </p>
          </div>
        </div>
      )}

      {/* 偏好卡片 */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {preferences.map((pref) => (
          <div key={pref.id} className="bg-zinc-900 border border-zinc-800 rounded-lg p-5 space-y-4 flex flex-col relative overflow-hidden group">
            <div className="absolute top-0 left-0 w-1 h-full bg-blue-500/50"></div>

            <div className="flex items-center justify-between">
              <span className="px-2.5 py-1 bg-zinc-800 text-zinc-300 text-xs rounded-md border border-zinc-700">
                {scopeLabels[pref.influenceScope] ?? pref.influenceScope}
              </span>
              <span className={`px-2 py-0.5 rounded text-xs font-medium ${confidenceColor[pref.confidence]}`}>
                置信度: {pref.confidence === 'low' ? '低' : pref.confidence === 'medium' ? '中' : '高'}
              </span>
            </div>

            <div className="flex-1 py-2">
              <p className="text-sm text-zinc-200 leading-relaxed">{pref.value}</p>
            </div>

            <div className="space-y-3 pt-4 border-t border-zinc-800/50">
              <div className="flex items-start justify-between text-xs">
                <span className="text-zinc-500 flex items-center gap-1 mt-0.5 shrink-0"><BookOpen className="w-3 h-3" /> 来源项目</span>
                <div className="flex flex-col items-end gap-1">
                  <span className="text-zinc-400 text-right line-clamp-2" title={pref.sourceProjectIds.join(', ')}>
                    {pref.sourceProjectIds.length > 0 ? pref.sourceProjectIds.join(', ') : '—'}
                  </span>
                </div>
              </div>
              {pref.lastAppliedAt && (
                <div className="flex items-center justify-between text-xs">
                  <span className="text-zinc-500 flex items-center gap-1"><Clock className="w-3 h-3" /> 最近应用</span>
                  <span className="text-zinc-500">{new Date(pref.lastAppliedAt).toLocaleDateString()}</span>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
