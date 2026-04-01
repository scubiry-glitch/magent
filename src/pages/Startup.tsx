/**
 * Startup 页面 — Phase 2 规范重构
 *
 * - 删除 generateMockStartupResult mock 注入
 * - 使用 startupActions 的真实 action creators
 * - 4 种页面状态
 * - CTA 收敛
 */
import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppStore } from '../store';
import {
  Rocket, CheckCircle2, Video, Info, BookOpen, User, List, Users,
  Sparkles, RefreshCw, Lock, AlertCircle, ShieldCheck, Save,
} from 'lucide-react';
import {
  getStartupState,
  generateStartupAction,
  saveStartupAction,
  canGenerateStartup,
} from '../actions/startupActions';

export function Startup() {
  const navigate = useNavigate();
  const { currentProject, currentProjectId, advancePhase, generateShots } = useAppStore();

  const startupState = getStartupState();
  const { state: pageState, hasSaved, savedResult, draftResults } = startupState;
  const currentResult = draftResults[0] ?? savedResult ?? null;
  const genCheck = canGenerateStartup();

  const canGenerateShotsDirectly = !!(savedResult &&
    savedResult.sceneSeeds.length > 0 &&
    useAppStore.getState().getCurrentCharacters().length > 0 &&
    currentProject?.style);

  const handleGenerate = useCallback(() => {
    if (!currentProjectId || !currentProject) return;
    generateStartupAction({
      sourceBrief: currentProject.brief ?? '',
      sourceEntryType: (currentProject.entryType as 'idea' | 'script' | 'novel'),
      generationMode: hasSaved ? 'regenerate' : 'initial',
      forkedFromVersionId: savedResult ? savedResult.versionId : undefined,
    });
  }, [currentProjectId, currentProject, hasSaved, savedResult]);

  const handleSave = useCallback(() => {
    if (!currentResult) return;
    const result = saveStartupAction(currentResult.id);
    if (result.success) advancePhase('characters');
  }, [currentResult, advancePhase]);

  const handleGenerateShots = useCallback(() => {
    generateShots();
    navigate('/shots');
  }, [generateShots, navigate]);

  const entryTypeLabels: Record<string, string> = {
    idea: '一句话创意', script: '已有剧本', novel: '小说改编',
  };
  const durationLabels: Record<string, string> = {
    short: '短片 (1-15分钟)', feature: '长片 (90-120分钟)',
    series: '剧集', commercial: '广告/宣传片',
  };
  const outputGoalLabels: Record<string, string> = {
    outline: '故事大纲', script: '完整剧本',
    shot_plan: '镜头计划表', storyboard: '分镜草图',
  };

  // 无项目
  if (!currentProject || !currentProjectId) {
    return (
      <div className="p-8 max-w-2xl mx-auto space-y-6">
        <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-8 text-center space-y-4">
          <Lock className="w-12 h-12 text-zinc-600 mx-auto" />
          <h2 className="text-xl font-semibold text-zinc-300">暂无当前项目</h2>
          <p className="text-sm text-zinc-500">请先创建或切换项目</p>
          <button onClick={() => navigate('/create')}
            className="px-6 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-md text-sm font-medium">
            创建新项目
          </button>
        </div>
      </div>
    );
  }

  // 项目信息不完整（无结果且不可生成）
  if (!genCheck.ok && !currentResult) {
    return (
      <div className="p-8 max-w-2xl mx-auto space-y-6">
        <div className="bg-yellow-900/20 border border-yellow-900/50 rounded-lg p-6 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-yellow-500 shrink-0 mt-0.5" />
          <div>
            <h3 className="text-sm font-medium text-yellow-400">项目基础信息不完整</h3>
            <p className="text-xs text-yellow-500/80 mt-1">{genCheck.reason ?? '请补充项目信息。'}</p>
          </div>
        </div>
        <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-8 text-center">
          <button onClick={() => navigate('/create')}
            className="px-6 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-md text-sm font-medium">
            补充项目信息
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="p-8 max-w-5xl mx-auto space-y-8">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-zinc-800 pb-6">
        <div>
          <h1 className="text-2xl font-semibold text-zinc-100 flex items-center gap-3">
            <Rocket className="w-6 h-6 text-blue-500" />
            AI 启动结果
          </h1>
          <div className="flex items-center gap-3 mt-2">
            <span className="text-sm text-zinc-400">
              {currentProject.name}
              <span className="ml-2 text-zinc-600">·</span>
              <span className="ml-2 text-zinc-500">{currentProject.phase}</span>
            </span>
            {currentResult && (
              <span className={`px-2 py-0.5 rounded text-[10px] border ${
                currentResult.isSaved
                  ? 'bg-green-900/30 text-green-400 border-green-900/50'
                  : 'bg-blue-900/30 text-blue-400 border-blue-900/50'
              }`}>
                {currentResult.isSaved ? `已保存 ${currentResult.versionId}` : `草稿 ${currentResult.versionId}（未保存）`}
              </span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={handleGenerate}
            disabled={!genCheck.ok || pageState === 'saved_result'}
            className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 rounded-md text-sm font-medium transition-colors flex items-center gap-2 disabled:opacity-40"
          >
            <RefreshCw className="w-4 h-4" />
            {hasSaved ? '重新生成（新版本）' : '重新生成'}
          </button>
          {pageState === 'draft_result' && (
            <button onClick={handleSave}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-md text-sm font-medium transition-colors flex items-center gap-2">
              <Save className="w-4 h-4" />
              保存并进入角色设定
            </button>
          )}
          {pageState === 'saved_result' && (
            <button onClick={() => advancePhase('characters')}
              className="px-4 py-2 bg-green-900/30 hover:bg-green-900/50 text-green-400 border border-green-900/50 rounded-md text-sm font-medium transition-colors">
              已保存 · 进入角色设定
            </button>
          )}
        </div>
      </div>

      {/* CTA Banner — saved_result */}
      {pageState === 'saved_result' && (
        <div className="bg-gradient-to-r from-green-900/20 to-emerald-900/20 border border-green-500/30 rounded-lg p-5 flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="p-2 bg-green-500/20 rounded-full shrink-0">
              <ShieldCheck className="w-5 h-5 text-green-400" />
            </div>
            <div>
              <h3 className="text-base font-medium text-green-100">项目骨架已确认保存</h3>
              <p className="text-xs text-green-300/80 mt-1">系统已基于您的创意生成了项目骨架。</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button onClick={() => navigate('/characters')}
              className="px-4 py-2 bg-zinc-800/80 hover:bg-zinc-700 text-zinc-200 rounded-md text-sm font-medium transition-colors">
              角色设定
            </button>
            <button onClick={() => navigate('/story')}
              className="px-4 py-2 bg-zinc-800/80 hover:bg-zinc-700 text-zinc-200 rounded-md text-sm font-medium transition-colors">
              故事开发
            </button>
            {canGenerateShotsDirectly ? (
              <button onClick={handleGenerateShots}
                className="px-6 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-md text-sm font-medium transition-colors shadow-lg shadow-blue-900/20 flex items-center gap-2">
                <Video className="w-4 h-4" />
                生成镜头表
              </button>
            ) : (
              <div className="px-6 py-2 bg-zinc-800 text-zinc-500 rounded-md text-sm cursor-not-allowed">
                <Video className="w-4 h-4 inline mr-1" />
                生成镜头表
              </div>
            )}
          </div>
        </div>
      )}

      {/* 项目基础信息 Card */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-6 space-y-4">
          <h2 className="text-base font-medium text-zinc-200 flex items-center gap-2">
            <Info className="w-4 h-4 text-zinc-400" />
            项目基础信息
          </h2>
          <div className="grid grid-cols-2 gap-y-3 gap-x-6 text-sm">
            <div className="space-y-1">
              <div className="text-xs text-zinc-500">项目名称</div>
              <div className="text-zinc-200 font-medium">{currentProject.name}</div>
            </div>
            <div className="space-y-1">
              <div className="text-xs text-zinc-500">入口类型</div>
              <div className="text-zinc-300">{entryTypeLabels[currentProject.entryType] ?? currentProject.entryType}</div>
            </div>
            <div className="space-y-1">
              <div className="text-xs text-zinc-500">目标时长</div>
              <div className="text-zinc-300">{durationLabels[currentProject.duration] ?? currentProject.duration}</div>
            </div>
            <div className="space-y-1">
              <div className="text-xs text-zinc-500">风格倾向</div>
              <div className={currentProject.style ? 'text-zinc-300' : 'text-zinc-600 italic'}>{currentProject.style || '未设定'}</div>
            </div>
            <div className="space-y-1 col-span-2">
              <div className="text-xs text-zinc-500">输出目标</div>
              <div className="text-zinc-300">{outputGoalLabels[currentProject.outputGoal] ?? currentProject.outputGoal}</div>
            </div>
            {currentProject.brief && (
              <div className="space-y-1 col-span-2">
                <div className="text-xs text-zinc-500">创意简述</div>
                <div className="text-zinc-300 bg-zinc-950 p-3 rounded border border-zinc-800/50 leading-relaxed">
                  {currentProject.brief}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* 故事骨架 Card */}
        {currentResult ? (
          <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-6 space-y-4">
            <h2 className="text-base font-medium text-zinc-200 flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-zinc-400" />
              故事骨架 {currentResult.versionId && (
                <span className="text-xs text-zinc-500 font-normal">({currentResult.versionId})</span>
              )}
            </h2>
            <div className="space-y-3">
              {currentResult.hook && (
                <div className="space-y-1.5">
                  <div className="text-xs text-zinc-500">Hook（开场钩子）</div>
                  <div className="text-sm text-zinc-300 bg-zinc-950 p-3 rounded border border-zinc-800/50 leading-relaxed">{currentResult.hook}</div>
                </div>
              )}
              {currentResult.premise && (
                <div className="space-y-1.5">
                  <div className="text-xs text-zinc-500">Premise（故事前提）</div>
                  <div className="text-sm text-zinc-300 bg-zinc-950 p-3 rounded border border-zinc-800/50 leading-relaxed">{currentResult.premise}</div>
                </div>
              )}
              {currentResult.world && (
                <div className="space-y-1.5">
                  <div className="text-xs text-zinc-500">World（世界观）</div>
                  <div className="text-sm text-zinc-300 bg-zinc-950 p-3 rounded border border-zinc-800/50 leading-relaxed">{currentResult.world}</div>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-6 flex flex-col items-center justify-center text-zinc-500">
            <Sparkles className="w-8 h-8 opacity-30 mb-2" />
            <p className="text-sm">暂无故事骨架</p>
            <p className="text-xs text-zinc-600 mt-1">点击上方「重新生成」</p>
          </div>
        )}
      </div>

      {/* 角色 + 分场草图 */}
      {currentResult && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-6 space-y-4">
            <h2 className="text-base font-medium text-zinc-200 flex items-center gap-2">
              <User className="w-4 h-4 text-zinc-400" />
              角色种子 ({currentResult.characterSeeds.length})
            </h2>
            <div className="space-y-3">
              {currentResult.characterSeeds.length === 0 ? (
                <p className="text-sm text-zinc-500 italic">暂无角色种子</p>
              ) : (
                currentResult.characterSeeds.map((seed, i) => (
                  <div key={i} className="flex items-start gap-4 bg-zinc-950 p-4 rounded border border-zinc-800/50">
                    <div className="w-10 h-10 rounded-full bg-zinc-800 flex items-center justify-center shrink-0">
                      <User className="w-5 h-5 text-zinc-500" />
                    </div>
                    <div className="space-y-1.5 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-zinc-200">{seed.name}</span>
                        {seed.role && (
                          <span className="text-xs text-zinc-500 px-2 py-0.5 bg-zinc-800 rounded">{seed.role}</span>
                        )}
                      </div>
                      {seed.motivation && (
                        <p className="text-xs text-zinc-400"><span className="text-zinc-600">动机：</span>{seed.motivation}</p>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-6 space-y-4">
            <h2 className="text-base font-medium text-zinc-200 flex items-center gap-2">
              <List className="w-4 h-4 text-zinc-400" />
              分场草案 ({currentResult.sceneSeeds.length}场)
            </h2>
            <div className="space-y-2">
              {currentResult.sceneSeeds.length === 0 ? (
                <p className="text-sm text-zinc-500 italic">暂无分场草稿</p>
              ) : (
                currentResult.sceneSeeds.map((scene) => (
                  <div key={scene.id} className="flex items-start gap-3 p-3 bg-zinc-950 rounded-md border border-zinc-800/50 hover:border-zinc-700 transition-colors">
                    <div className="text-zinc-500 font-mono text-xs w-6 shrink-0 mt-0.5">{scene.id}</div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm text-zinc-200">{scene.title}</div>
                      {scene.goal && <div className="text-xs text-zinc-400 mt-0.5">{scene.goal}</div>}
                    </div>
                    {scene.characters && (
                      <div className="text-xs text-zinc-500 shrink-0 flex items-center gap-1">
                        <Users className="w-3 h-3" />
                        {scene.characters}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* 空态 - ready_to_generate */}
      {!currentResult && pageState === 'ready_to_generate' && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-12 text-center space-y-4">
          <div className="p-4 bg-zinc-800/50 rounded-full w-fit mx-auto">
            <Sparkles className="w-8 h-8 text-blue-400" />
          </div>
          <div>
            <h3 className="text-lg font-medium text-zinc-200">准备生成 AI 启动骨架</h3>
            <p className="text-sm text-zinc-400 mt-1">点击「重新生成」，AI 将构建角色种子和分场草图。</p>
          </div>
          <button onClick={handleGenerate} disabled={!genCheck.ok}
            className="px-8 py-3 bg-blue-600 hover:bg-blue-500 disabled:bg-zinc-700 disabled:text-zinc-500 disabled:cursor-not-allowed text-white rounded-lg text-sm font-medium transition-colors shadow-lg shadow-blue-900/20 flex items-center gap-2 mx-auto">
            <Rocket className="w-4 h-4" />
            生成 AI 启动骨架
          </button>
        </div>
      )}
    </div>
  );
}
