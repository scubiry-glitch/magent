/**
 * Shots 页面 — V3 规范完整重构
 *
 * 布局：左栏场景列表 (18%) | 中间镜头分组工作区 (56%) | 右栏上下文 (26%)
 * 功能：
 * - 4项前置条件 gate（含跳转按钮）
 * - 按 scene 分组展示镜头
 * - 单场重生成 + 全量重生成（含高影响确认弹窗）
 * - 上游新鲜度追踪（是否基于最新角色/分场/风格）
 * - 局部编辑模式 + 保存镜头修订
 * - 仅查看待复核项筛选开关
 */
import React, { useState, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppStore } from '../store';
import {
  Video,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  RefreshCw,
  Users,
  Palette,
  Camera,
  Layers,
  Lock,
  ChevronDown,
  ChevronRight,
  Edit3,
  Save,
  X,
  ArrowRight,
  AlertTriangle,
  Filter,
  Wrench,
} from 'lucide-react';

// ── 高影响确认弹窗 ─────────────────────────────────────────────

interface ImpactDialogProps {
  open: boolean;
  title: string;
  description: React.ReactNode;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}

function ImpactDialog({ open, title, description, confirmLabel, onConfirm, onCancel }: ImpactDialogProps) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onCancel} />
      <div className="relative bg-zinc-900 border border-zinc-700 rounded-xl shadow-2xl w-full max-w-md p-6 space-y-5">
        <div className="flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-orange-400 shrink-0 mt-0.5" />
          <div>
            <h3 className="text-sm font-semibold text-zinc-100">{title}</h3>
            <div className="text-xs text-zinc-400 mt-1 leading-relaxed space-y-1">{description}</div>
          </div>
        </div>
        <div className="flex justify-end gap-3">
          <button onClick={onCancel} className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-md text-sm transition-colors">
            取消
          </button>
          <button onClick={onConfirm} className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white rounded-md text-sm font-medium transition-colors">
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── 单镜头编辑行 ─────────────────────────────────────────────

interface ShotEditorProps {
  shot: {
    id: string;
    shotNo: string;
    description: string;
    framing: string;
    cameraMovement: string;
    lensLanguage: string;
    characterRefs: string[];
    continuityNotes: string;
    status: string;
    version: number;
  };
  characters: Array<{ id: string; name: string }>;
  onSave: (patch: Partial<{ description: string; framing: string; cameraMovement: string; lensLanguage: string; continuityNotes: string }>) => void;
  onCancel: () => void;
}

function ShotEditor({ shot, characters, onSave, onCancel }: ShotEditorProps) {
  type ShotDraft = { description: string; framing: string; cameraMovement: string; lensLanguage: string; continuityNotes: string };
  const [draft, setDraft] = useState<ShotDraft>({
    description: shot.description,
    framing: shot.framing,
    cameraMovement: shot.cameraMovement,
    lensLanguage: shot.lensLanguage,
    continuityNotes: shot.continuityNotes,
  });

  return (
    <tr className="bg-zinc-800/50">
      <td className="px-3 py-2 font-mono text-xs text-zinc-400">{shot.shotNo}</td>
      {(['description', 'framing', 'cameraMovement', 'lensLanguage', 'continuityNotes'] as const).map(field => (
        <td key={field} className="px-3 py-2">
          <textarea
            value={draft[field]}
            onChange={e => setDraft(p => ({ ...p, [field]: e.target.value }))}
            rows={2}
            className="w-full bg-zinc-950 border border-zinc-700 rounded px-2 py-1 text-xs text-zinc-300 focus:outline-none focus:border-blue-500 resize-none"
          />
        </td>
      ))}
      <td className="px-3 py-2 text-xs text-zinc-500">v{shot.version}</td>
      <td className="px-3 py-2 text-xs text-zinc-500">{shot.status}</td>
      <td className="px-3 py-2 text-right whitespace-nowrap">
        <div className="flex items-center justify-end gap-1">
          <button onClick={onSave} className="p-1 bg-blue-600 hover:bg-blue-500 text-white rounded text-[10px]">保存</button>
          <button onClick={onCancel} className="p-1 bg-zinc-700 hover:bg-zinc-600 text-zinc-300 rounded text-[10px]">取消</button>
        </div>
      </td>
    </tr>
  );
}

// ── 主组件 ────────────────────────────────────────────────────

export function Shots() {
  const navigate = useNavigate();
  const {
    currentProject,
    currentProjectId,
    getCurrentCharacters,
    getCurrentScenes,
    getCurrentShots,
    generateShots,
    generateSceneShots,
    updateShot,
    markShotsReviewPending,
    directorConfirmShot,
    latestContinuityRiskLevel,
    latestContinuityCheck,
    partialRefreshShots,
    markAffectedReviewPending,
  } = useAppStore();

  const characters = getCurrentCharacters();
  const scenes = getCurrentScenes();
  const shots = getCurrentShots();
  const riskLevel = latestContinuityRiskLevel();
  const cc = latestContinuityCheck();

  const [sceneFilter, setSceneFilter] = useState<string>('all');
  const [showOnlyPending, setShowOnlyPending] = useState(false);
  const [editingShotId, setEditingShotId] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [impactDialog, setImpactDialog] = useState({ open: false, type: 'scene' as 'scene' | 'all' });
  const [expandedScenes, setExpandedScenes] = useState<Set<string>>(new Set());

  // V3 前置条件 gate
  const hasScenes = scenes.length > 0;
  const hasCharacterAssets = characters.length > 0;
  const hasMainReference = characters.some(c => !!c.mainReferenceImage);
  const hasStyle = !!currentProject?.style;
  const gates = [
    { key: 'hasScenes', ok: hasScenes, label: '已有分场', value: `${scenes.length} 个`, goto: () => navigate('/story') },
    { key: 'hasCharacterAssets', ok: hasCharacterAssets, label: '已有角色资产', value: `${characters.length} 个`, goto: () => navigate('/characters') },
    { key: 'hasMainReference', ok: hasMainReference, label: '主参考图已设置', value: `${characters.filter(c => c.mainReferenceImage).length} 个`, goto: () => navigate('/characters') },
    { key: 'hasStyle', ok: hasStyle, label: '项目风格已设定', value: hasStyle ? '已设定' : '未设定', goto: () => navigate('/startup') },
  ];
  const canGenerate = hasScenes && hasCharacterAssets && hasStyle;

  // 按 scene 分组镜头
  const groupedShots = useMemo(() => {
    return scenes.map(scene => ({
      scene,
      shots: shots.filter(s => s.sceneId === scene.id),
    }));
  }, [scenes, shots]);

  // 过滤后按 scene 分组的镜头
  const filteredGrouped = useMemo(() => {
    let groups = groupedShots;
    if (sceneFilter !== 'all') {
      groups = groups.filter(g => g.scene.id === sceneFilter);
    }
    if (showOnlyPending) {
      groups = groups.map(g => ({
        ...g,
        shots: g.shots.filter(s => s.status === 'review_pending'),
      })).filter(g => g.shots.length > 0);
    }
    return groups;
  }, [groupedShots, sceneFilter, showOnlyPending]);

  const toggleScene = useCallback((id: string) => {
    setExpandedScenes(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }, []);

  const handleGenerateAll = useCallback(() => {
    setIsGenerating(true);
    generateShots();
    setTimeout(() => setIsGenerating(false), 1500);
  }, [generateShots]);

  const handleGenerateScene = useCallback((sceneId: string) => {
    setImpactDialog({ open: true, type: 'scene' });
    // 延迟执行，等待用户确认弹窗
  }, []);

  const confirmRegenerateScene = useCallback(() => {
    if (sceneFilter !== 'all') {
      generateSceneShots(sceneFilter);
    }
    setImpactDialog({ open: false, type: 'scene' });
  }, [sceneFilter, generateSceneShots]);

  const handleFullRegenerate = useCallback(() => {
    setImpactDialog({ open: true, type: 'all' });
  }, []);

  const confirmFullRegenerate = useCallback(() => {
    setIsGenerating(true);
    generateShots();
    setImpactDialog({ open: false, type: 'all' });
    setTimeout(() => setIsGenerating(false), 1500);
  }, [generateShots]);

  const handleSaveShot = useCallback((shotId: string, patch: Record<string, string>) => {
    updateShot(shotId, patch);
    setEditingShotId(null);
  }, [updateShot]);

  const handleDirectorConfirm = useCallback((shotId: string) => {
    directorConfirmShot(shotId);
  }, [directorConfirmShot]);

  const pendingShotCount = shots.filter(s => s.status === 'review_pending').length;
  const confirmedShotCount = shots.filter(s => s.directorConfirmed).length;

  const statusLabel: Record<string, string> = {
    draft: '草案',
    generated: '已生成',
    director_pending: '待确认',
    director_confirmed: '已确认',
    review_pending: '待复核',
  };

  const statusColor: Record<string, string> = {
    draft: 'bg-zinc-800 text-zinc-400 border-zinc-700',
    generated: 'bg-blue-900/30 text-blue-400 border-blue-900/50',
    director_pending: 'bg-orange-900/30 text-orange-400 border-orange-900/50',
    director_confirmed: 'bg-green-900/30 text-green-400 border-green-900/50',
    review_pending: 'bg-red-900/30 text-red-400 border-red-900/50',
  };

  // ── 无项目 ─────────────────────────────────────────────────
  if (!currentProjectId || !currentProject) {
    return (
      <div className="p-8 max-w-2xl mx-auto space-y-6">
        <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-8 text-center space-y-4">
          <Lock className="w-12 h-12 text-zinc-600 mx-auto" />
          <h2 className="text-xl font-semibold text-zinc-300">暂无当前项目</h2>
          <button onClick={() => navigate('/create')} className="px-6 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-md text-sm font-medium">
            创建项目
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="p-5 max-w-[1600px] mx-auto h-[calc(100vh-3.5rem)] flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-zinc-800 pb-3 shrink-0">
        <div>
          <h1 className="text-xl font-semibold text-zinc-100 flex items-center gap-2.5">
            <Video className="w-5 h-5 text-blue-500" />
            镜头计划
          </h1>
          <p className="text-xs text-zinc-500 mt-1">镜头表必须建立在分场、角色资产、风格倾向之上。</p>
        </div>
        {/* 顶部摘要 */}
        <div className="flex items-center gap-4 text-xs text-zinc-400">
          <span>{scenes.length} 场</span>
          <span>·</span>
          <span>{characters.length} 角色</span>
          <span>·</span>
          <span>{characters.filter(c => c.mainReferenceImage).length} 有主图</span>
          <span>·</span>
          <span>{shots.length} 镜头</span>
          {pendingShotCount > 0 && (
            <>
              <span>·</span>
              <span className="text-orange-400">{pendingShotCount} 待复核</span>
            </>
          )}
        </div>
      </div>

      {/* 生成条件 Gate */}
      <div className="border-b border-zinc-800 pb-3 pt-3 shrink-0">
        <div className="flex items-center gap-3">
          <span className="text-xs text-zinc-500 uppercase tracking-wider shrink-0">前置条件</span>
          <div className="flex items-center gap-2 flex-wrap">
            {gates.map(g => (
              <button
                key={g.key}
                onClick={g.ok ? undefined : g.goto}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs border transition-colors ${
                  g.ok
                    ? 'bg-green-950/20 border-green-900/40 text-green-400'
                    : 'bg-red-950/20 border-red-900/40 text-red-400 hover:bg-red-950/40 cursor-pointer'
                }`}
                title={g.ok ? g.label : `点击前往补充：${g.label}`}
              >
                {g.ok ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertCircle className="w-3.5 h-3.5" />}
                {g.label}
                <span className="text-[10px] opacity-70">{g.value}</span>
                {!g.ok && <ArrowRight className="w-3 h-3" />}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* V6: 上游影响摘要条 */}
      {(cc && (cc.affectedSceneIds?.length > 0 || cc.affectedShotIds?.length > 0 || cc.rebuildScope?.length > 0)) && (
        <div className="border-b border-zinc-800 pb-3 pt-3 shrink-0">
          <div className="bg-yellow-950/20 border border-yellow-900/30 rounded-lg p-3 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-yellow-400" />
                <span className="text-xs font-medium text-yellow-300">上游变更影响范围</span>
              </div>
              <span className={`text-[10px] px-2 py-0.5 rounded border font-medium ${
                cc.riskLevel === 'block' ? 'bg-red-950/20 border-red-900/30 text-red-400' :
                cc.riskLevel === 'warning' ? 'bg-yellow-950/20 border-yellow-900/30 text-yellow-400' :
                'bg-blue-950/20 border-blue-900/30 text-blue-400'
              }`}>
                {cc.rebuildScope?.join(', ') ?? 'unknown'} 范围
              </span>
            </div>
            <div className="flex items-center gap-4 text-xs text-zinc-400">
              {cc.affectedSceneIds?.length > 0 && (
                <span>受影响场次：<strong className="text-yellow-300">{cc.affectedSceneIds.length}</strong> 个</span>
              )}
              {cc.affectedShotIds?.length > 0 && (
                <span>受影响镜头：<strong className="text-orange-300">{cc.affectedShotIds.length}</strong> 个</span>
              )}
              {cc.primaryRecommendedAction && (
                <span>推荐动作：<strong className="text-blue-300">{cc.primaryRecommendedAction.reason}</strong></span>
              )}
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <button
                onClick={() => {
                  const ids = cc.affectedSceneIds ?? [];
                  partialRefreshShots(ids, true);
                }}
                className="px-3 py-1.5 bg-yellow-600 hover:bg-yellow-500 text-white rounded text-xs font-medium transition-colors flex items-center gap-1.5"
              >
                <RefreshCw className="w-3 h-3" />
                仅刷新受影响场次
              </button>
              <button
                onClick={() => {
                  const ids = cc.affectedShotIds ?? [];
                  markAffectedReviewPending(ids);
                }}
                className="px-3 py-1.5 bg-orange-600 hover:bg-orange-500 text-white rounded text-xs font-medium transition-colors flex items-center gap-1.5"
              >
                <AlertTriangle className="w-3 h-3" />
                仅标记待复核
              </button>
              <button
                onClick={() => navigate('/continuity')}
                className="px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded text-xs transition-colors flex items-center gap-1.5"
              >
                <Wrench className="w-3 h-3" />
                查看修复建议
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 工具条 */}
      <div className="flex items-center gap-2 py-3 shrink-0 border-b border-zinc-800">
        <button
          onClick={handleGenerateAll}
          disabled={!canGenerate || isGenerating}
          className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-md text-xs font-medium transition-colors flex items-center gap-1.5 disabled:opacity-40"
        >
          {isGenerating ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
          生成镜头表草案
        </button>

        <div className="flex items-center gap-1.5">
          <select
            value={sceneFilter}
            onChange={e => setSceneFilter(e.target.value)}
            className="bg-zinc-900 border border-zinc-700 rounded px-2 py-1.5 text-xs text-zinc-300 focus:outline-none focus:border-blue-500"
          >
            <option value="all">全部场次</option>
            {scenes.map(s => (
              <option key={s.id} value={s.id}>{s.sceneNo} {s.title}</option>
            ))}
          </select>
          {sceneFilter !== 'all' && (
            <button
              onClick={() => {
                if (window.confirm('确定要重新生成该场次的镜头吗？')) {
                  generateSceneShots(sceneFilter);
                }
              }}
              disabled={!canGenerate}
              className="px-2.5 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-md text-xs transition-colors disabled:opacity-40"
              title="重新生成当前选中场次的镜头"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <button
          onClick={() => setShowOnlyPending(p => !p)}
          className={`px-2.5 py-1.5 rounded-md text-xs transition-colors flex items-center gap-1.5 ${
            showOnlyPending
              ? 'bg-orange-900/30 border border-orange-900/50 text-orange-400'
              : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-400'
          }`}
        >
          <Filter className="w-3.5 h-3.5" />
          仅待复核
          {pendingShotCount > 0 && (
            <span className="bg-orange-600 text-white text-[10px] rounded-full w-4 h-4 flex items-center justify-center">
              {pendingShotCount}
            </span>
          )}
        </button>

        <div className="ml-auto flex items-center gap-2">
          {pendingShotCount > 0 && (
            <button
              onClick={handleFullRegenerate}
              className="px-2.5 py-1.5 bg-red-900/20 hover:bg-red-900/30 text-red-400 border border-red-900/50 rounded-md text-xs transition-colors"
            >
              全量重生成
            </button>
          )}
        </div>
      </div>

      {/* 三栏主体 */}
      <div className="flex-1 min-h-0 flex gap-5 mt-3 overflow-hidden">
        {/* ── 左栏：场次列表 (18%) ─────────────────────────── */}
        <div className="w-48 shrink-0 overflow-y-auto custom-scrollbar">
          <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-3 h-full overflow-y-auto custom-scrollbar">
            <h3 className="text-xs font-medium text-zinc-300 mb-2 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5" />
              场次列表 ({scenes.length})
            </h3>
            {scenes.map(scene => {
              const sceneShots = shots.filter(s => s.sceneId === scene.id);
              const hasPending = sceneShots.some(s => s.status === 'review_pending');
              return (
                <button
                  key={scene.id}
                  onClick={() => {
                    setSceneFilter(scene.id);
                    setExpandedScenes(prev => { const n = new Set(prev); n.add(scene.id); return n; });
                  }}
                  className={`w-full text-left p-2 rounded-md mb-1 border transition-colors ${
                    sceneFilter === scene.id
                      ? 'bg-blue-900/20 border-blue-900/50'
                      : 'bg-zinc-950 border-zinc-800/50 hover:border-zinc-700'
                  }`}
                >
                  <div className="flex items-center justify-between mb-0.5">
                    <span className="font-mono text-xs text-zinc-300">{scene.sceneNo}</span>
                    {hasPending && <AlertTriangle className="w-3 h-3 text-orange-400" />}
                  </div>
                  <div className="text-[10px] text-zinc-500 line-clamp-1">{scene.title}</div>
                  <div className="text-[10px] text-zinc-600 mt-0.5">{sceneShots.length} 镜头</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* ── 中栏：镜头分组区 (56%) ───────────────────────── */}
        <div className="flex-1 bg-zinc-900 border border-zinc-800 rounded-lg flex flex-col min-w-0 overflow-hidden">
          {shots.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-zinc-500 space-y-3 p-12">
              <Video className="w-12 h-12 opacity-20" />
              <div className="text-center">
                <p className="text-sm font-medium text-zinc-400">
                  {canGenerate ? '暂无镜头，生成一个吧' : '前置条件未满足'}
                </p>
                {!canGenerate && (
                  <p className="text-xs text-zinc-600 mt-1">
                    请先补充分场、角色和风格
                  </p>
                )}
              </div>
              {canGenerate && (
                <button
                  onClick={handleGenerateAll}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-sm font-medium transition-colors"
                >
                  生成镜头表草案
                </button>
              )}
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto custom-scrollbar">
              {/* 镜头新鲜度提示 */}
              {(pendingShotCount > 0 || riskLevel !== 'pass') && (
                <div className={`px-4 py-2 border-b flex items-center gap-2 text-xs shrink-0 ${
                  riskLevel === 'block' ? 'bg-red-950/20 border-red-900/30 text-red-400' :
                  pendingShotCount > 0 ? 'bg-orange-950/20 border-orange-900/30 text-orange-400' :
                  'bg-yellow-950/20 border-yellow-900/30 text-yellow-400'
                }`}>
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  {pendingShotCount > 0 ? `${pendingShotCount} 个镜头处于待复核状态，请处理` :
                   riskLevel === 'block' ? '连续性存在阻断项，镜头表不可靠' : '上游存在变更，镜头可能需要更新'}
                </div>
              )}

              {/* 按场次分组 */}
              {filteredGrouped.map(({ scene, shots: sceneShots }) => {
                const isExpanded = expandedScenes.has(scene.id) || sceneFilter !== 'all';
                return (
                  <div key={scene.id} className="border-b border-zinc-800/50 last:border-b-0">
                    {/* 分组头部 */}
                    <button
                      onClick={() => toggleScene(scene.id)}
                      className="w-full px-4 py-2.5 flex items-center justify-between bg-zinc-950/50 hover:bg-zinc-800/20 transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        {isExpanded ? <ChevronDown className="w-4 h-4 text-zinc-500" /> : <ChevronRight className="w-4 h-4 text-zinc-500" />}
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-sm text-zinc-200">{scene.sceneNo}</span>
                          <span className="text-sm text-zinc-400">{scene.title}</span>
                        </div>
                        <span className={`text-[10px] px-1.5 py-0.5 rounded border ${statusColor[scene.status]}`}>
                          {statusLabel[scene.status]}
                        </span>
                        {sceneShots.some(s => s.status === 'review_pending') && (
                          <AlertTriangle className="w-3.5 h-3.5 text-orange-400" />
                        )}
                      </div>
                      <div className="flex items-center gap-3 text-xs text-zinc-500">
                        <span>{sceneShots.length} 镜头</span>
                        <span className="text-green-400">{sceneShots.filter(s => s.directorConfirmed).length} 已确认</span>
                      </div>
                    </button>

                    {/* 镜头行 */}
                    {isExpanded && (
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="text-[10px] text-zinc-600 uppercase bg-zinc-950/30">
                            <th className="px-3 py-1.5 font-medium text-left w-16">镜头号</th>
                            <th className="px-3 py-1.5 font-medium text-left">画面描述</th>
                            <th className="px-3 py-1.5 font-medium text-left w-20">景别</th>
                            <th className="px-3 py-1.5 font-medium text-left w-20">机位/运动</th>
                            <th className="px-3 py-1.5 font-medium text-left w-24">镜头语言</th>
                            <th className="px-3 py-1.5 font-medium text-left">连续性备注</th>
                            <th className="px-3 py-1.5 font-medium text-left w-10">版本</th>
                            <th className="px-3 py-1.5 font-medium text-left w-16">状态</th>
                            <th className="px-3 py-1.5 font-medium text-right w-16">操作</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-800/30">
                          {sceneShots.map(shot => (
                            editingShotId === shot.id ? (
                              <React.Fragment key={shot.id}>
                                <ShotEditor
                                  shot={shot as any}
                                  characters={characters}
                                  onSave={patch => handleSaveShot(shot.id, patch)}
                                  onCancel={() => setEditingShotId(null)}
                                />
                              </React.Fragment>
                            ) : (
                              <tr key={shot.id} className="hover:bg-zinc-800/20 group transition-colors">
                              <td className="px-3 py-2 font-mono text-zinc-300 whitespace-nowrap">{shot.shotNo}</td>
                              <td className="px-3 py-2 text-zinc-400 leading-relaxed max-w-xs truncate">{shot.description}</td>
                              <td className="px-3 py-2 text-zinc-400 whitespace-nowrap">{shot.framing}</td>
                              <td className="px-3 py-2 text-zinc-400 whitespace-nowrap">{shot.cameraMovement}</td>
                              <td className="px-3 py-2 text-zinc-400 whitespace-nowrap text-[10px]">{shot.lensLanguage}</td>
                              <td className="px-3 py-2 text-zinc-500 text-[10px] leading-relaxed max-w-xs truncate">{shot.continuityNotes || '—'}</td>
                              <td className="px-3 py-2 text-zinc-600">v{shot.version}</td>
                              <td className="px-3 py-2 whitespace-nowrap">
                                <span className={`px-1.5 py-0.5 rounded border text-[10px] ${statusColor[shot.status]}`}>
                                  {statusLabel[shot.status]}
                                </span>
                              </td>
                              <td className="px-3 py-2 text-right whitespace-nowrap">
                                <div className="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                  <button
                                    onClick={() => setEditingShotId(shot.id)}
                                    className="p-1 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded transition-colors"
                                    title="编辑镜头"
                                  >
                                    <Edit3 className="w-3 h-3" />
                                  </button>
                                  <button
                                    onClick={() => handleDirectorConfirm(shot.id)}
                                    disabled={shot.status === 'director_confirmed'}
                                    className="p-1 bg-zinc-800 hover:bg-green-700 text-zinc-300 hover:text-green-400 rounded transition-colors disabled:opacity-30"
                                    title="导演确认"
                                  >
                                    <CheckCircle2 className="w-3 h-3" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                            )
                          ))}
                          {sceneShots.length === 0 && (
                            <tr>
                              <td colSpan={9} className="px-4 py-4 text-center text-zinc-600 text-xs">
                                该场次暂无镜头
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* ── 右栏：上下文侧栏 (26%) ─────────────────────── */}
        <div className="w-64 shrink-0 space-y-3 overflow-y-auto custom-scrollbar">
          {/* 镜头新鲜度状态卡 */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-3 space-y-2">
            <h3 className="text-xs font-medium text-zinc-300">镜头新鲜度</h3>
            <div className="space-y-1.5">
              {[
                { label: '基于最新角色资产', ok: !characters.some(c => c.requiresReconfirm), hint: characters.some(c => c.requiresReconfirm) ? '角色资产已变更' : '正常' },
                { label: '基于最新分场版本', ok: !scenes.some(s => s.status === 'review_pending'), hint: scenes.some(s => s.status === 'review_pending') ? '分场版本已更新' : '正常' },
                { label: '基于最新风格方向', ok: true, hint: '正常' },
              ].map(({ label, ok, hint }) => (
                <div key={label} className="flex items-center gap-2">
                  {ok ? <CheckCircle2 className="w-3.5 h-3.5 text-green-400 shrink-0" /> : <AlertTriangle className="w-3.5 h-3.5 text-orange-400 shrink-0" />}
                  <div className="flex-1">
                    <div className={`text-[11px] ${ok ? 'text-zinc-300' : 'text-orange-400'}`}>{label}</div>
                    <div className={`text-[10px] ${ok ? 'text-zinc-600' : 'text-orange-500/70'}`}>{hint}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 镜头统计卡 */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-3 space-y-2">
            <h3 className="text-xs font-medium text-zinc-300">镜头统计</h3>
            <div className="grid grid-cols-2 gap-2">
              {[
                { label: '总镜头', value: shots.length, color: 'text-zinc-200' },
                { label: '已确认', value: confirmedShotCount, color: 'text-green-400' },
                { label: '待复核', value: pendingShotCount, color: 'text-orange-400' },
                { label: '分场数', value: scenes.length, color: 'text-zinc-200' },
              ].map(({ label, value, color }) => (
                <div key={label} className="bg-zinc-950 rounded p-2 text-center">
                  <div className={`text-lg font-bold ${color}`}>{value}</div>
                  <div className="text-[10px] text-zinc-600">{label}</div>
                </div>
              ))}
            </div>
          </div>

          {/* 局部修复动作卡 */}
          {pendingShotCount > 0 && (
            <div className="bg-zinc-900 border border-orange-900/40 rounded-lg p-3 space-y-2">
              <h3 className="text-xs font-medium text-orange-400">受上游影响镜头</h3>
              <p className="text-[11px] text-zinc-400 leading-relaxed">
                {pendingShotCount} 个镜头因上游变更需要复核。
              </p>
              <button
                onClick={handleFullRegenerate}
                className="w-full px-3 py-2 bg-red-900/20 hover:bg-red-900/30 text-red-400 border border-red-900/50 rounded-md text-xs font-medium transition-colors"
              >
                全量重生成
              </button>
              <button
                onClick={() => navigate('/continuity')}
                className="w-full px-3 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 border border-zinc-700 rounded-md text-xs transition-colors flex items-center justify-center gap-1.5"
              >
                <ArrowRight className="w-3.5 h-3.5" />
                前往连续性处理台
              </button>
            </div>
          )}

          {/* 连续性状态 */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-3 space-y-2">
            <h3 className="text-xs font-medium text-zinc-300">连续性状态</h3>
            <div className={`text-xs px-2 py-1.5 rounded border ${
              riskLevel === 'pass' ? 'bg-green-950/20 border-green-900/40 text-green-400' :
              riskLevel === 'watch' ? 'bg-yellow-950/20 border-yellow-900/40 text-yellow-400' :
              riskLevel === 'warning' ? 'bg-orange-950/20 border-orange-900/40 text-orange-400' :
              'bg-red-950/20 border-red-900/40 text-red-400'
            }`}>
              {riskLevel === 'pass' ? '✓ 通过' :
               riskLevel === 'watch' ? '⚠ 轻微偏离' :
               riskLevel === 'warning' ? '⚠ 明显偏离' : '✗ 阻断'}
            </div>
            <button
              onClick={() => navigate('/continuity')}
              className="w-full px-3 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-md text-xs transition-colors flex items-center justify-center gap-1.5"
            >
              <Camera className="w-3.5 h-3.5" />
              查看详情
            </button>
          </div>

          {/* 下一步动作 */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-3 space-y-2">
            <h3 className="text-xs font-medium text-zinc-300">下一步动作</h3>
            <div className="space-y-1.5">
              {confirmedShotCount > 0 && (
                <button
                  onClick={() => navigate('/delivery')}
                  className="w-full px-3 py-2 bg-blue-900/20 hover:bg-blue-900/30 text-blue-400 border border-blue-900/40 rounded-md text-xs transition-colors text-left flex items-center justify-between"
                >
                  <span>导出交付包</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                onClick={() => navigate('/story')}
                className="w-full px-3 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-md text-xs transition-colors text-left flex items-center justify-between"
              >
                <span>故事开发</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 高影响确认弹窗 */}
      <ImpactDialog
        open={impactDialog.open}
        title={impactDialog.type === 'all' ? '全量重生成镜头表' : '重新生成本场镜头'}
        description={
          <p>
            全量重生成将清除所有现有镜头草案并生成新版镜头表。
            已确认的镜头内容将被替换，受影响内容将进入待复核状态。
          </p>
        }
        confirmLabel={impactDialog.type === 'all' ? '确认全量重生成' : '确认重生成'}
        onConfirm={impactDialog.type === 'all' ? confirmFullRegenerate : confirmRegenerateScene}
        onCancel={() => setImpactDialog({ open: false, type: 'scene' })}
      />
    </div>
  );
}
