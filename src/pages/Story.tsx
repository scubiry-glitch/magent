/**
 * Story 页面 — V2 规范完整重构
 *
 * 布局：左侧 26% 分场列表 | 中间 48% 分场编辑 | 右侧 26% 完整度/版本/操作
 * 功能：
 * - 分场完整度逐项检查（goal/conflict/visualAnchor/角色关联）
 * - 版本信息卡（当前版本/保存时间/确认时间/变更来源）
 * - 脏状态保护（切换场次时未保存 → 保存后切换 / 放弃修改 / 取消）
 * - AI 扩写 + AI 润色（带加载态）
 * - 空态：若启动结果存在但未导入，优先提示导入
 * - 变更来源显示
 */
import React, { useState, useCallback, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppStore } from '../store';
import {
  BookOpen,
  CheckCircle2,
  Sparkles,
  List,
  AlertCircle,
  Film,
  Download,
  Lock,
  RotateCcw,
  Save,
  Wand2,
  FileText,
  ArrowRight,
} from 'lucide-react';

// ── 脏状态确认弹窗 ────────────────────────────────────────────

interface DirtyDialogProps {
  open: boolean;
  sceneTitle: string;
  onSave: () => void;
  onDiscard: () => void;
  onCancel: () => void;
}

function DirtyDialog({ open, sceneTitle, onSave, onDiscard, onCancel }: DirtyDialogProps) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onCancel} />
      <div className="relative bg-zinc-900 border border-zinc-700 rounded-xl shadow-2xl w-full max-w-sm p-6 space-y-5">
        <div className="flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-orange-400 shrink-0 mt-0.5" />
          <div>
            <h3 className="text-sm font-semibold text-zinc-100">未保存的修改</h3>
            <p className="text-xs text-zinc-400 mt-1">
              「{sceneTitle}」有未保存的修改。切换场次将丢失这些内容。
            </p>
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <button
            onClick={onSave}
            className="w-full px-4 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-md text-sm font-medium transition-colors flex items-center justify-center gap-2"
          >
            <Save className="w-4 h-4" />
            保存后切换
          </button>
          <button
            onClick={onDiscard}
            className="w-full px-4 py-2.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-md text-sm font-medium transition-colors"
          >
            放弃修改
          </button>
          <button
            onClick={onCancel}
            className="w-full px-4 py-2.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-500 rounded-md text-sm transition-colors"
          >
            取消
          </button>
        </div>
      </div>
    </div>
  );
}

// ── 主组件 ────────────────────────────────────────────────────

export function Story() {
  const navigate = useNavigate();
  const {
    currentProject,
    currentProjectId,
    getCurrentScenes,
    getCurrentSceneVersions,
    getCurrentStartupResults,
    createScene,
    updateScene,
    saveSceneVersion,
    directorConfirmScene,
    importScenesFromStartup,
    generateSceneOutline,
    polishSceneText,
    requestDirectorConfirmation,
    getCurrentCharacters,
  } = useAppStore();

  const scenes = getCurrentScenes();
  const startupResults = getCurrentStartupResults();
  const savedStartup = startupResults.find(r => r.isSaved);
  const hasStartupSeeds = savedStartup && savedStartup.sceneSeeds.length > 0;
  const characters = getCurrentCharacters();

  const [selectedSceneId, setSelectedSceneId] = useState<string | null>(
    scenes.length > 0 ? scenes[0].id : null
  );
  const [isEditing, setIsEditing] = useState(false);
  const [editDraft, setEditDraft] = useState<Record<string, string>>({});
  const [isDirty, setIsDirty] = useState(false);
  const [pendingSceneId, setPendingSceneId] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState<'expand' | 'polish' | null>(null);

  const selectedScene = scenes.find(s => s.id === selectedSceneId) ?? null;
  const sceneVersions = selectedSceneId ? getCurrentSceneVersions(selectedSceneId) : [];

  // ── 切换场次（含脏状态保护） ────────────────────────────────
  const handleSelectScene = useCallback((sceneId: string) => {
    if (isDirty && selectedSceneId !== sceneId) {
      setPendingSceneId(sceneId);
    } else {
      setSelectedSceneId(sceneId);
      setIsEditing(false);
      setEditDraft({});
      setIsDirty(false);
    }
  }, [isDirty, selectedSceneId]);

  const handleDirtySave = useCallback(() => {
    if (selectedScene && pendingSceneId) {
      saveSceneVersion(selectedScene.id, editDraft);
    }
    setSelectedSceneId(pendingSceneId);
    setPendingSceneId(null);
    setIsEditing(false);
    setEditDraft({});
    setIsDirty(false);
  }, [selectedScene, pendingSceneId, editDraft, saveSceneVersion]);

  const handleDirtyDiscard = useCallback(() => {
    setSelectedSceneId(pendingSceneId);
    setPendingSceneId(null);
    setIsEditing(false);
    setEditDraft({});
    setIsDirty(false);
  }, [pendingSceneId]);

  // ── 编辑操作 ───────────────────────────────────────────────
  const startEdit = useCallback(() => {
    if (!selectedScene) return;
    setEditDraft({
      title: selectedScene.title,
      goal: selectedScene.goal,
      conflict: selectedScene.conflict,
      details: selectedScene.details,
      dialogue: selectedScene.dialogue,
      visualAnchor: selectedScene.visualAnchor,
    });
    setIsEditing(true);
    setIsDirty(false);
  }, [selectedScene]);

  const handleDraftChange = useCallback((key: string, value: string) => {
    setEditDraft(prev => ({ ...prev, [key]: value }));
    setIsDirty(true);
  }, []);

  const handleCancelEdit = useCallback(() => {
    setIsEditing(false);
    setEditDraft({});
    setIsDirty(false);
  }, []);

  // ── 保存版本 ───────────────────────────────────────────────
  const handleSaveVersion = useCallback(() => {
    if (!selectedScene || !editDraft) return;
    saveSceneVersion(selectedScene.id, editDraft);
    setIsEditing(false);
    setEditDraft({});
    setIsDirty(false);
  }, [selectedScene, editDraft, saveSceneVersion]);

  // ── AI 操作 ─────────────────────────────────────────────────
  const handleGenerateOutline = useCallback((sceneId: string) => {
    setAiLoading('expand');
    generateSceneOutline(sceneId);
    setTimeout(() => {
      setAiLoading(null);
      setIsEditing(false);
      setEditDraft({});
      setIsDirty(false);
    }, 1800);
  }, [generateSceneOutline]);

  const handlePolishText = useCallback((sceneId: string) => {
    if (isDirty) {
      // spec: 润色不得默认覆盖未保存本地草稿
      const ok = window.confirm('当前编辑区有未保存的修改。AI 润色将覆盖本地草稿，建议先保存。是否继续？');
      if (!ok) return;
    }
    setAiLoading('polish');
    polishSceneText(sceneId);
    setTimeout(() => {
      setAiLoading(null);
      setIsEditing(false);
      setEditDraft({});
      setIsDirty(false);
    }, 1500);
  }, [polishSceneText, isDirty]);

  // ── 导入 + 新建 ─────────────────────────────────────────────
  const handleImportFromStartup = useCallback(() => {
    if (!savedStartup) return;
    if (scenes.length > 0) {
      const ok = window.confirm('当前已存在分场，导入将追加新的分场。是否继续？');
      if (!ok) return;
    }
    const imported = importScenesFromStartup();
    if (imported.length > 0) {
      setSelectedSceneId(imported[0].id);
    }
  }, [savedStartup, scenes.length, importScenesFromStartup]);

  const handleCreateScene = useCallback(() => {
    const scene = createScene({
      sceneNo: '',
      order: scenes.length,
      title: '新场次',
      goal: '',
      conflict: '',
      details: '',
      dialogue: '',
      visualAnchor: '',
      source: 'manual',
    });
    setSelectedSceneId(scene.id);
    setIsEditing(true);
    setEditDraft({});
    setIsDirty(false);
  }, [scenes.length, createScene]);

  // ── 无项目 ─────────────────────────────────────────────────
  if (!currentProjectId || !currentProject) {
    return (
      <div className="p-8 max-w-2xl mx-auto space-y-6">
        <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-8 text-center space-y-4">
          <Lock className="w-12 h-12 text-zinc-600 mx-auto" />
          <h2 className="text-xl font-semibold text-zinc-300">暂无当前项目</h2>
          <p className="text-sm text-zinc-500">请先创建或切换到项目。</p>
          <button
            onClick={() => navigate('/create')}
            className="px-6 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-md text-sm font-medium"
          >
            创建项目
          </button>
        </div>
      </div>
    );
  }

  // ── 完整度检查 ───────────────────────────────────────────────
  const completeness = selectedScene ? {
    hasGoal: !!selectedScene.goal.trim(),
    hasConflict: !!selectedScene.conflict.trim(),
    hasVisualAnchor: !!selectedScene.visualAnchor.trim(),
    hasCharacter: characters.length > 0,
  } : null;

  const completenessItems = completeness
    ? [
        { key: 'hasGoal', label: '有目标', hint: '这一场不知道要推进什么。', ok: completeness.hasGoal },
        { key: 'hasConflict', label: '有冲突', hint: '这一场没有张力来源。', ok: completeness.hasConflict },
        { key: 'hasVisualAnchor', label: '有视觉支点', hint: '后面镜头拆解会发虚。', ok: completeness.hasVisualAnchor },
        { key: 'hasCharacter', label: '有角色关联', hint: '这一场里的角色不清楚。', ok: completeness.hasCharacter },
      ]
    : [];

  const confirmedCount = completenessItems.filter(i => i.ok).length;

  // ── 状态标签 ────────────────────────────────────────────────
  const statusLabel: Record<string, string> = {
    draft: '草稿',
    polished: '已润色',
    director_pending: '待导演确认',
    director_confirmed: '导演确认',
    review_pending: '修改待复核',
  };

  const statusColor: Record<string, string> = {
    draft: 'bg-zinc-800 text-zinc-400 border-zinc-700',
    polished: 'bg-blue-900/30 text-blue-400 border-blue-900/50',
    director_pending: 'bg-orange-900/30 text-orange-400 border-orange-900/50',
    director_confirmed: 'bg-green-900/30 text-green-400 border-green-900/50',
    review_pending: 'bg-red-900/30 text-red-400 border-red-900/50',
  };

  const sourceLabel: Record<string, string> = {
    manual: '手动创建',
    startup_import: '启动结果导入',
    ai_expand: 'AI 扩写',
    ai_polish: 'AI 润色',
  };

  const pendingScene = scenes.find(s => s.id === pendingSceneId);

  return (
    <div className="p-6 max-w-[1600px] mx-auto h-[calc(100vh-3.5rem)] flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-zinc-800 pb-4 shrink-0">
        <div>
          <h1 className="text-2xl font-semibold text-zinc-100 flex items-center gap-3">
            <BookOpen className="w-6 h-6 text-blue-500" />
            故事开发
          </h1>
          <p className="text-sm text-zinc-500 mt-1">这里处理的是分场骨架，不是散文写作。</p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={handleImportFromStartup}
            disabled={!savedStartup}
            className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 rounded-md text-sm font-medium transition-colors flex items-center gap-2 disabled:opacity-40"
            title={savedStartup ? '从 AI 启动结果导入分场草稿' : '请先保存 AI 启动结果'}
          >
            <Download className="w-4 h-4 text-blue-400" />
            导入启动结果为分场
          </button>
          <button
            onClick={handleCreateScene}
            className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 rounded-md text-sm font-medium transition-colors flex items-center gap-2"
          >
            <Film className="w-4 h-4" />
            新建分场
          </button>
          <button
            onClick={() => navigate('/shots')}
            disabled={scenes.length === 0}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-md text-sm font-medium transition-colors flex items-center gap-2 disabled:opacity-40"
          >
            <ArrowRight className="w-4 h-4" />
            生成镜头表
          </button>
        </div>
      </div>

      {/* 三栏主体 */}
      <div className="flex-1 min-h-0 flex gap-5 mt-4 overflow-hidden">
        {/* ── 左栏：分场列表 (26%) ─────────────────────────── */}
        <div className="w-64 shrink-0 flex flex-col gap-3 overflow-hidden">
          {/* 顶部提示 */}
          {scenes.length === 0 && hasStartupSeeds && (
            <div className="bg-blue-950/20 border border-blue-900/40 rounded-lg p-4 space-y-2">
              <div className="flex items-start gap-2">
                <Sparkles className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-medium text-blue-300">启动结果里已有场次种子</p>
                  <p className="text-[11px] text-blue-400/70 mt-0.5">现在可以把它们导入成第一版分场工作稿。</p>
                </div>
              </div>
            </div>
          )}

          {/* 空态1：无分场也无导入来源 */}
          {scenes.length === 0 && !hasStartupSeeds && (
            <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-4 space-y-2">
              <p className="text-sm font-medium text-zinc-400">还没有分场骨架</p>
              <p className="text-xs text-zinc-600 leading-relaxed">
                你可以新建分场，也可以保存启动结果后再导入第一版。
              </p>
            </div>
          )}

          {/* 分场列表 */}
          {scenes.length > 0 && (
            <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-4 flex flex-col min-h-0 flex-1 overflow-hidden">
              <h2 className="text-sm font-medium text-zinc-300 mb-3 flex items-center gap-2">
                <List className="w-4 h-4" />
                分场列表 ({scenes.length})
              </h2>
              <div className="space-y-2 overflow-y-auto flex-1 custom-scrollbar pr-1">
                {scenes.map(scene => (
                  <button
                    key={scene.id}
                    onClick={() => handleSelectScene(scene.id)}
                    className={`w-full text-left p-3 rounded-md border transition-colors ${
                      selectedSceneId === scene.id
                        ? 'bg-blue-900/20 border-blue-900/50'
                        : 'bg-zinc-950 border-zinc-800/50 hover:border-zinc-700'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className={`font-mono text-sm ${selectedSceneId === scene.id ? 'text-blue-400' : 'text-zinc-400'}`}>
                        {scene.sceneNo}
                      </span>
                      <span className={`text-[10px] px-1.5 py-0.5 rounded border ${statusColor[scene.status]}`}>
                        {statusLabel[scene.status]}
                      </span>
                    </div>
                    <div className={`text-xs line-clamp-2 ${selectedSceneId === scene.id ? 'text-zinc-200' : 'text-zinc-500'}`}>
                      {scene.title}
                    </div>
                    {scene.currentVersionNo > 1 && (
                      <div className="text-[10px] text-zinc-600 mt-0.5">v{scene.currentVersionNo}</div>
                    )}
                    {/* 缺核心字段提示 */}
                    {!scene.goal && !scene.conflict && selectedSceneId !== scene.id && (
                      <div className="text-[10px] text-yellow-600/70 mt-0.5">⚠ 缺目标/冲突</div>
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* 版本历史 */}
          {selectedScene && sceneVersions.length > 0 && (
            <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-3">
              <h3 className="text-xs font-medium text-zinc-300 mb-2 flex items-center gap-1.5">
                <RotateCcw className="w-3.5 h-3.5" />
                版本历史（共 {sceneVersions.length + 1} 个版本）
              </h3>
              <div className="space-y-1.5">
                <div className="p-2 bg-blue-950/20 rounded border border-blue-900/30">
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-medium text-blue-400">v{selectedScene.currentVersionNo}（当前）</span>
                    <span className={`text-[10px] px-1.5 py-0.5 rounded ${statusColor[selectedScene.status]}`}>
                      {statusLabel[selectedScene.status]}
                    </span>
                  </div>
                  <div className="text-[10px] text-zinc-500 mt-0.5">
                    {new Date(selectedScene.updatedAt).toLocaleString()}
                  </div>
                </div>
                {sceneVersions.slice(0, 3).map(v => (
                  <div key={v.id} className="p-2 bg-zinc-950 rounded border border-zinc-800/50">
                    <div className="flex justify-between items-center">
                      <span className="text-xs text-zinc-400">v{v.versionNo}</span>
                      <span className="text-[10px] text-zinc-600">{new Date(v.updatedAt).toLocaleDateString()}</span>
                    </div>
                  </div>
                ))}
                {sceneVersions.length > 3 && (
                  <div className="text-[10px] text-zinc-600 text-center">
                    +{sceneVersions.length - 3} 个历史版本
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* ── 中栏：分场编辑 (48%) ──────────────────────────── */}
        <div className="flex-1 bg-zinc-900 border border-zinc-800 rounded-lg flex flex-col min-w-0 overflow-hidden">
          {!selectedScene ? (
            <div className="flex-1 flex flex-col items-center justify-center text-zinc-500 space-y-3 p-12">
              <BookOpen className="w-12 h-12 opacity-30" />
              <div className="text-center">
                <p className="text-base font-medium text-zinc-400">
                  {scenes.length === 0 ? '还没有分场' : '从左侧选择一个分场'}
                </p>
                {scenes.length === 0 && (
                  <p className="text-sm text-zinc-600 mt-1">
                    {hasStartupSeeds ? '可以先导入启动结果，或新建分场。' : '点击上方按钮创建或导入分场。'}
                  </p>
                )}
              </div>
            </div>
          ) : (
            <>
              {/* 顶部工具栏 */}
              <div className="p-4 border-b border-zinc-800 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-5">
                  <div className="flex flex-col">
                    <span className="text-[10px] text-zinc-600 uppercase tracking-wider">场次</span>
                    <span className="text-lg font-mono font-medium text-zinc-100">{selectedScene.sceneNo}</span>
                  </div>
                  <div className="h-8 w-px bg-zinc-800" />
                  <div className="flex flex-col">
                    <span className="text-[10px] text-zinc-600 uppercase tracking-wider">状态</span>
                    <span className={`text-xs px-2 py-0.5 rounded border w-fit mt-0.5 ${statusColor[selectedScene.status]}`}>
                      {statusLabel[selectedScene.status]}
                    </span>
                  </div>
                  {selectedScene.currentVersionNo > 1 && (
                    <>
                      <div className="h-8 w-px bg-zinc-800" />
                      <div className="flex flex-col">
                        <span className="text-[10px] text-zinc-600 uppercase tracking-wider">版本</span>
                        <span className="text-xs text-zinc-400 mt-0.5">v{selectedScene.currentVersionNo}</span>
                      </div>
                    </>
                  )}
                  {isDirty && (
                    <>
                      <div className="h-8 w-px bg-zinc-800" />
                      <span className="text-xs px-2 py-0.5 rounded bg-orange-950/30 text-orange-400 border border-orange-900/50">
                        未保存修改
                      </span>
                    </>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {!isEditing ? (
                    <>
                      <button
                        onClick={startEdit}
                        disabled={selectedScene.status === 'director_pending'}
                        className="px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded text-xs font-medium transition-colors flex items-center gap-1.5 disabled:opacity-30 disabled:cursor-not-allowed"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-blue-400" />
                        编辑
                      </button>
                      {selectedScene.status === 'director_pending' ? (
                        <button
                          onClick={() => directorConfirmScene(selectedScene.id)}
                          className="px-3 py-1.5 bg-blue-600/20 hover:bg-blue-600/30 text-blue-400 border border-blue-900/50 rounded text-xs font-medium transition-colors flex items-center gap-1.5"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          导演通过
                        </button>
                      ) : selectedScene.status === 'review_pending' ? (
                        <button
                          onClick={() => requestDirectorConfirmation(selectedScene.id)}
                          className="px-3 py-1.5 bg-orange-600/20 hover:bg-orange-600/30 text-orange-400 border border-orange-900/50 rounded text-xs font-medium transition-colors flex items-center gap-1.5"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          重新提交导演确认
                        </button>
                      ) : (
                        <button
                          onClick={() => requestDirectorConfirmation(selectedScene.id)}
                          disabled={
                            selectedScene.status === 'director_confirmed' ||
                            !selectedScene.goal ||
                            !selectedScene.conflict
                          }
                          className="px-3 py-1.5 bg-green-600/20 hover:bg-green-600/30 text-green-500 border border-green-900/50 rounded text-xs font-medium transition-colors flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed"
                          title={
                            !selectedScene.goal || !selectedScene.conflict
                              ? '需补全目标与冲突后方可提交导演确认'
                              : undefined
                          }
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          提交导演确认
                        </button>
                      )}
                    </>
                  ) : (
                    <>
                      <button
                        onClick={handleCancelEdit}
                        className="px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded text-xs font-medium transition-colors"
                      >
                        取消
                      </button>
                      <button
                        onClick={handleSaveVersion}
                        className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded text-xs font-medium transition-colors flex items-center gap-1.5"
                      >
                        <Save className="w-3.5 h-3.5" />
                        保存版本
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* 编辑区 */}
              <div className="flex-1 overflow-y-auto custom-scrollbar p-6 space-y-5">
                {/* 已确认分场被修改警告 */}
                {selectedScene.directorConfirmed && isEditing && (
                  <div className="bg-orange-900/10 border border-orange-900/30 rounded-md p-3 flex items-start gap-3">
                    <AlertCircle className="w-4 h-4 text-orange-400 mt-0.5 shrink-0" />
                    <div className="text-xs text-orange-300/80">
                      <strong>版本管理规则：</strong>已确认分场被修改时，系统将新建版本快照，保留原版本历史。
                      确认后将进入「修改待复核」状态，需要重新提交导演确认。
                    </div>
                  </div>
                )}

                {/* 表单字段 */}
                {[
                  { key: 'title', label: '场次标题', rows: 1 },
                  { key: 'goal', label: '目标 *', rows: 3, required: true, hint: '这一场不知道要推进什么' },
                  { key: 'conflict', label: '冲突 *', rows: 3, required: true, hint: '这一场没有张力来源' },
                  { key: 'details', label: '场景细节', rows: 5 },
                  { key: 'dialogue', label: '对白草稿', rows: 4 },
                  { key: 'visualAnchor', label: '视觉支点 *', rows: 2, hint: '后面镜头拆解会发虚' },
                ].map(({ key, label, rows, hint }) => {
                  const value = isEditing
                    ? (editDraft[key] ?? '')
                    : ((selectedScene as unknown as Record<string, string>)[key] ?? '');
                  const isMissing = isEditing && rows > 1 && !value.trim();

                  return (
                    <div key={key} className="space-y-1.5">
                      <div className="flex items-center gap-2">
                        <label className="text-sm font-medium text-zinc-400">{label}</label>
                        {hint && (
                          <span className="text-[10px] text-zinc-600">({hint})</span>
                        )}
                      </div>
                      {isEditing ? (
                        <textarea
                          value={value}
                          onChange={e => handleDraftChange(key, e.target.value)}
                          rows={rows}
                          className={`w-full bg-zinc-950 border rounded-md p-3 text-sm text-zinc-300 focus:outline-none focus:border-blue-500 resize-none leading-relaxed ${
                            isMissing ? 'border-orange-500' : 'border-zinc-800'
                          }`}
                        />
                      ) : (
                        <div className={`bg-zinc-950 border border-zinc-800/50 rounded-md p-3 text-sm text-zinc-300 leading-relaxed min-h-[2.5rem] ${
                          !value.trim() ? 'text-zinc-600 italic' : ''
                        }`}>
                          {value.trim() || '未填写'}
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* 来源 */}
                <div className="flex items-center gap-3 text-xs text-zinc-500">
                  <span>来源：</span>
                  <span className={`px-2 py-0.5 rounded text-[10px] border ${
                    selectedScene.source === 'startup_import' ? 'bg-blue-900/30 text-blue-400 border-blue-900/50' :
                    selectedScene.source === 'ai_expand' ? 'bg-purple-900/30 text-purple-400 border-purple-900/50' :
                    selectedScene.source === 'ai_polish' ? 'bg-purple-900/30 text-purple-300 border-purple-900/50' :
                    'bg-zinc-800 text-zinc-400 border-zinc-700'
                  }`}>
                    {sourceLabel[selectedScene.source] ?? '手动创建'}
                  </span>
                </div>
              </div>
            </>
          )}
        </div>

        {/* ── 右栏：完整度/版本/操作 (26%) ─────────────────── */}
        <div className="w-64 shrink-0 space-y-4 overflow-y-auto custom-scrollbar">
          {/* 分场完整度提示 */}
          {selectedScene && (
            <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-4 space-y-3">
              <h2 className="text-sm font-medium text-zinc-300">分场完整度</h2>
              <div className="space-y-1.5">
                {completenessItems.map(item => (
                  <div key={item.key} className="flex items-start gap-2">
                    {item.ok ? (
                      <CheckCircle2 className="w-4 h-4 text-green-400 shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle className="w-4 h-4 text-orange-500 shrink-0 mt-0.5" />
                    )}
                    <div className="flex-1">
                      <span className={`text-xs ${item.ok ? 'text-green-400' : 'text-orange-400'}`}>
                        {item.label}
                      </span>
                      {!item.ok && (
                        <p className="text-[10px] text-orange-500/70 mt-0.5">{item.hint}</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
              <div className="pt-2 border-t border-zinc-800/50">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-zinc-500">完整率</span>
                  <span className={`text-xs font-medium ${
                    confirmedCount === 4 ? 'text-green-400' :
                    confirmedCount >= 2 ? 'text-yellow-400' : 'text-orange-400'
                  }`}>
                    {confirmedCount} / 4
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 bg-zinc-800 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      confirmedCount === 4 ? 'bg-green-500' :
                      confirmedCount >= 2 ? 'bg-yellow-500' : 'bg-orange-500'
                    }`}
                    style={{ width: `${(confirmedCount / 4) * 100}%` }}
                  />
                </div>
              </div>
            </div>
          )}

          {/* 版本信息卡 */}
          {selectedScene && (
            <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-4 space-y-3">
              <h2 className="text-sm font-medium text-zinc-300">版本信息</h2>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-zinc-500">当前版本</span>
                  <span className="text-zinc-300">v{selectedScene.currentVersionNo}</span>
                </div>
                {selectedScene.updatedAt && (
                  <div className="flex justify-between">
                    <span className="text-zinc-500">最近保存</span>
                    <span className="text-zinc-400">{new Date(selectedScene.updatedAt).toLocaleString()}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-zinc-500">变更来源</span>
                  <span className="text-zinc-400">{sourceLabel[selectedScene.source] ?? '手动'}</span>
                </div>
                {sceneVersions.length > 0 && sceneVersions[0] && (
                  <div className="flex justify-between">
                    <span className="text-zinc-500">最近确认</span>
                    <span className={selectedScene.directorConfirmed ? 'text-green-400' : 'text-zinc-500'}>
                      {selectedScene.directorConfirmed ? '已确认' : '—'}
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 操作按钮区 */}
          {selectedScene && (
            <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-4 space-y-2">
              <h2 className="text-sm font-medium text-zinc-300 mb-3">AI 操作</h2>

              <button
                onClick={() => handleGenerateOutline(selectedScene.id)}
                disabled={aiLoading !== null}
                className="w-full px-3 py-2.5 bg-purple-900/20 hover:bg-purple-900/30 text-purple-300 border border-purple-900/40 rounded-md text-xs font-medium transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
                title="基于项目信息生成完整的分场骨架（目标、冲突、细节、视觉支点）"
              >
                {aiLoading === 'expand' ? (
                  <>
                    <svg className="animate-spin w-3.5 h-3.5" viewBox="0 0 24 24" fill="none">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                    扩写中...
                  </>
                ) : (
                  <>
                    <Wand2 className="w-3.5 h-3.5" />
                    AI 扩写
                  </>
                )}
              </button>

              <button
                onClick={() => handlePolishText(selectedScene.id)}
                disabled={aiLoading !== null}
                className="w-full px-3 py-2.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 border border-zinc-700 rounded-md text-xs font-medium transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
                title="优化对白文本，但不改写核心事实"
              >
                {aiLoading === 'polish' ? (
                  <>
                    <svg className="animate-spin w-3.5 h-3.5" viewBox="0 0 24 24" fill="none">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                    润色中...
                  </>
                ) : (
                  <>
                    <FileText className="w-3.5 h-3.5" />
                    AI 润色
                  </>
                )}
              </button>

              <button
                onClick={handleSaveVersion}
                disabled={!isDirty}
                className="w-full px-3 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-md text-xs font-medium transition-colors flex items-center justify-center gap-2 disabled:opacity-40"
              >
                <Save className="w-3.5 h-3.5" />
                保存版本
              </button>

              <button
                onClick={() => navigate('/shots')}
                disabled={scenes.length === 0}
                className="w-full px-3 py-2.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 border border-zinc-700 rounded-md text-xs font-medium transition-colors flex items-center justify-center gap-2 disabled:opacity-40"
              >
                <Film className="w-3.5 h-3.5" />
                进入镜头表
              </button>
            </div>
          )}
        </div>
      </div>

      {/* ── 脏状态确认弹窗 ─────────────────────────────────── */}
      <DirtyDialog
        open={pendingSceneId !== null}
        sceneTitle={pendingScene?.title ?? ''}
        onSave={handleDirtySave}
        onDiscard={handleDirtyDiscard}
        onCancel={() => setPendingSceneId(null)}
      />
    </div>
  );
}
