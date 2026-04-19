/**
 * Timeline 页面 — V6 规范
 *
 * 定位：可读版本时间线视图，帮助用户看清"当前项目发生了什么、从哪一版开始偏了"
 *
 * 布局：上下结构
 * 1. TimelineHero — 项目概览 + 版本风险摘要
 * 2. TimelineFilterBar — 过滤 / 开关
 * 3. TimelineStream — 时间倒序事件流（分页）
 * 4. VersionBranchPanel — 版本关系列表
 * 5. CompareEntryPanel — 对比入口
 */
import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppStore } from '../store';
import { TimelineEntityType } from '../types';
import {
  History,
  Filter,
  Clock,
  ChevronRight,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  ArrowRightLeft,
  BookOpen,
  Video,
  Users,
  Rocket,
  Package,
  Layers,
} from 'lucide-react';

// ── 常量 ─────────────────────────────────────────────────────

const ENTITY_ICONS: Record<TimelineEntityType, typeof Rocket> = {
  startup: Rocket,
  character: Users,
  scene: BookOpen,
  shot: Video,
  continuity: Layers,
  export: Package,
};

const ENTITY_LABELS: Record<TimelineEntityType, string> = {
  startup: '启动',
  character: '角色',
  scene: '分场',
  shot: '镜头',
  continuity: '连续性',
  export: '导出',
};

const RISK_BADGE: Record<string, { label: string; color: string }> = {
  high: { label: '高影响', color: 'bg-red-950/20 border-red-900/40 text-red-400' },
  medium: { label: '中影响', color: 'bg-yellow-950/20 border-yellow-900/40 text-yellow-400' },
  low: { label: '低影响', color: 'bg-blue-950/20 border-blue-900/40 text-blue-400' },
  none: { label: '普通', color: 'bg-zinc-800 border-zinc-700 text-zinc-400' },
};

// ── TimelineHero ─────────────────────────────────────────────

function TimelineHero({ project, itemCount, riskCount }: {
  project: { name: string; phase: string; status: string; continuityState: string };
  itemCount: number;
  riskCount: number;
}) {
  const phaseLabels: Record<string, string> = {
    startup: 'AI 启动', characters: '角色设定', story: '故事开发',
    shots: '镜头计划', continuity: '连续性', delivery: '交付',
  };

  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 flex items-start gap-4">
      <div className="p-3 bg-zinc-800/80 rounded-xl shrink-0">
        <History className="w-8 h-8 text-blue-500" />
      </div>
      <div className="flex-1">
        <div className="text-lg font-semibold text-zinc-100">{project.name}</div>
        <div className="flex items-center gap-3 mt-1 text-xs text-zinc-500">
          <span>{phaseLabels[project.phase] ?? project.phase}</span>
          <span>·</span>
          <span>{itemCount} 条时间线记录</span>
          {riskCount > 0 && (
            <>
              <span>·</span>
              <span className="text-yellow-400">{riskCount} 条高影响事件</span>
            </>
          )}
        </div>
      </div>
      <div className="text-right shrink-0">
        <div className="text-xs text-zinc-500">连续性状态</div>
        <div className={`text-sm font-medium ${
          project.continuityState === 'normal' ? 'text-green-400' :
          project.continuityState === 'minor_deviation' ? 'text-blue-400' :
          project.continuityState === 'major_deviation' ? 'text-yellow-400' :
          'text-red-400'
        }`}>
          {project.continuityState === 'normal' ? '正常' :
           project.continuityState === 'minor_deviation' ? '轻微偏差' :
           project.continuityState === 'major_deviation' ? '重大偏差' :
           project.continuityState === 'conflict' ? '冲突' :
           project.continuityState === 'processed_pending_confirm' ? '待确认' :
           project.continuityState}
        </div>
      </div>
    </div>
  );
}

// ── TimelineFilterBar ────────────────────────────────────────

const FILTER_OPTIONS: Array<{ key: TimelineEntityType | 'all'; label: string }> = [
  { key: 'all', label: '全部' },
  { key: 'startup', label: '启动' },
  { key: 'character', label: '角色' },
  { key: 'scene', label: '分场' },
  { key: 'shot', label: '镜头' },
  { key: 'continuity', label: '连续性' },
  { key: 'export', label: '导出' },
];

function TimelineFilterBar({ filter, setFilter, highImpactOnly, setHighImpactOnly }: {
  filter: TimelineEntityType | 'all';
  setFilter: (f: TimelineEntityType | 'all') => void;
  highImpactOnly: boolean;
  setHighImpactOnly: (v: boolean) => void;
}) {
  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-lg px-4 py-3 flex items-center gap-3 flex-wrap">
      <div className="flex items-center gap-1.5 text-zinc-500 shrink-0">
        <Filter className="w-3.5 h-3.5" />
        <span className="text-xs">筛选</span>
      </div>
      {FILTER_OPTIONS.map(opt => (
        <button
          key={opt.key}
          onClick={() => setFilter(opt.key)}
          className={`px-2.5 py-1 rounded text-xs transition-colors ${
            filter === opt.key
              ? 'bg-blue-900/30 text-blue-400 border border-blue-900/50'
              : 'text-zinc-400 hover:bg-zinc-800 border border-transparent'
          }`}
        >
          {opt.label}
        </button>
      ))}
      <div className="flex-1" />
      <label className="flex items-center gap-1.5 cursor-pointer shrink-0">
        <input
          type="checkbox"
          checked={highImpactOnly}
          onChange={e => setHighImpactOnly(e.target.checked)}
          className="rounded border-zinc-700 bg-zinc-900 text-blue-600"
        />
        <span className="text-xs text-zinc-400">只看高影响</span>
      </label>
    </div>
  );
}

// ── TimelineStream ────────────────────────────────────────────

function TimelineStream({ items, navigate }: {
  items: { id: string; itemType: TimelineEntityType; entityTitle: string; actionLabel: string;
    riskLevel: string; versionLabel: string; hasFork: boolean;
    affectedSceneCount: number; affectedShotCount: number; triggeredAt: string }[];
  navigate: (entityType: TimelineEntityType, entityId: string) => void;
}) {
  const [visible, setVisible] = useState(20);
  const displayItems = items.slice(0, visible);

  if (items.length === 0) {
    return (
      <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-12 text-center">
        <History className="w-12 h-12 text-zinc-600 mx-auto mb-3" />
        <p className="text-sm text-zinc-400">暂无时间线记录</p>
        <p className="text-xs text-zinc-600 mt-1">在角色、分场、镜头等页面进行操作后，时间线会自动生成。</p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {displayItems.map((item, idx) => {
        const Icon = ENTITY_ICONS[item.itemType] ?? Rocket;
        const badge = RISK_BADGE[item.riskLevel] ?? RISK_BADGE.none;
        const isLast = idx === displayItems.length - 1;

        return (
          <div
            key={item.id}
            className="bg-zinc-900 border border-zinc-800 hover:border-zinc-700 rounded-lg p-3 flex items-start gap-3 cursor-pointer transition-colors group"
            onClick={() => navigate(item.itemType, item.id)}
          >
            {/* 时间线连接线 */}
            <div className="flex flex-col items-center shrink-0">
              <div className={`w-7 h-7 rounded-full flex items-center justify-center ${
                item.riskLevel === 'high' ? 'bg-red-950/30 border border-red-900/50' :
                item.riskLevel === 'medium' ? 'bg-yellow-950/30 border border-yellow-900/50' :
                'bg-zinc-800 border border-zinc-700'
              }`}>
                <Icon className={`w-3.5 h-3.5 ${
                  item.riskLevel === 'high' ? 'text-red-400' :
                  item.riskLevel === 'medium' ? 'text-yellow-400' :
                  'text-zinc-400'
                }`} />
              </div>
              {!isLast && <div className="w-px flex-1 bg-zinc-800 min-h-[16px]" />}
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className={`text-[10px] px-1.5 py-0.5 rounded border font-medium ${badge.color}`}>
                  {badge.label}
                </span>
                <span className="text-[10px] px-1.5 py-0.5 bg-zinc-800 text-zinc-500 rounded border border-zinc-700">
                  {ENTITY_LABELS[item.itemType] ?? item.itemType}
                </span>
                {item.versionLabel !== '当前版' && (
                  <span className="text-[10px] px-1.5 py-0.5 bg-zinc-800 text-zinc-500 rounded border border-zinc-700">
                    {item.versionLabel}
                  </span>
                )}
                {item.hasFork && (
                  <span className="text-[10px] px-1.5 py-0.5 bg-purple-950/20 text-purple-400 rounded border border-purple-900/40">
                    分叉
                  </span>
                )}
              </div>
              <div className="text-sm text-zinc-200 mt-1">{item.actionLabel}</div>
              <div className="text-xs text-zinc-500 mt-0.5">{item.entityTitle}</div>
              {(item.affectedSceneCount > 0 || item.affectedShotCount > 0) && (
                <div className="flex items-center gap-2 mt-1">
                  {item.affectedSceneCount > 0 && (
                    <span className="text-[10px] text-yellow-400">{item.affectedSceneCount} 个场次受影响</span>
                  )}
                  {item.affectedShotCount > 0 && (
                    <span className="text-[10px] text-orange-400">{item.affectedShotCount} 个镜头受影响</span>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="text-[10px] text-zinc-600">
                {new Date(item.triggeredAt).toLocaleDateString()}
              </div>
              <ChevronRight className="w-3.5 h-3.5 text-zinc-600 group-hover:text-zinc-400 transition-colors" />
            </div>
          </div>
        );
      })}

      {visible < items.length && (
        <button
          onClick={() => setVisible(v => v + 20)}
          className="w-full py-2.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 rounded-lg text-xs text-zinc-400 transition-colors"
        >
          加载更多（{items.length - visible} 条剩余）
        </button>
      )}
    </div>
  );
}

// ── VersionBranchPanel ────────────────────────────────────────

function VersionBranchPanel({ branches, navigate }: {
  branches: { entityType: string; entityId: string; entityTitle: string;
    currentVersionId: string; confirmedVersionId?: string; previousVersionId?: string;
    hasFork: boolean; latestBranchType?: string }[];
  navigate: (type: string, id: string) => void;
}) {
  if (branches.length === 0) {
    return (
      <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-4">
        <div className="flex items-center gap-2 mb-3">
          <ArrowRightLeft className="w-4 h-4 text-zinc-500" />
          <h3 className="text-xs font-medium text-zinc-400 uppercase tracking-wider">版本关系</h3>
        </div>
        <p className="text-xs text-zinc-600">暂无版本记录</p>
      </div>
    );
  }

  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-4">
      <div className="flex items-center gap-2 mb-3">
        <ArrowRightLeft className="w-4 h-4 text-zinc-500" />
        <h3 className="text-xs font-medium text-zinc-400 uppercase tracking-wider">版本关系</h3>
      </div>
      <div className="space-y-2">
        {branches.map(branch => (
          <div
            key={branch.entityId + branch.entityType}
            className="bg-zinc-950 border border-zinc-800 rounded p-2.5 space-y-1.5 cursor-pointer hover:border-zinc-700 transition-colors"
            onClick={() => navigate(branch.entityType, branch.entityId)}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                {branch.entityType === 'startup' && <Rocket className="w-3.5 h-3.5 text-zinc-500" />}
                {branch.entityType === 'scene' && <BookOpen className="w-3.5 h-3.5 text-zinc-500" />}
                {branch.entityType === 'shot' && <Video className="w-3.5 h-3.5 text-zinc-500" />}
                <span className="text-xs font-medium text-zinc-200">{branch.entityTitle}</span>
              </div>
              {branch.hasFork && (
                <span className="text-[10px] px-1.5 py-0.5 bg-purple-950/20 text-purple-400 rounded border border-purple-900/40">
                  分叉
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              {branch.confirmedVersionId && (
                <span className="text-[10px] text-green-400 bg-green-950/20 px-1.5 py-0.5 rounded border border-green-900/30">
                  确认版 v{branch.confirmedVersionId}
                </span>
              )}
              <span className="text-[10px] text-blue-400 bg-blue-950/20 px-1.5 py-0.5 rounded border border-blue-900/30">
                当前版 v{branch.currentVersionId}
              </span>
              {branch.previousVersionId && (
                <span className="text-[10px] text-zinc-500 bg-zinc-800 px-1.5 py-0.5 rounded border border-zinc-700">
                  上一版 v{branch.previousVersionId}
                </span>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── CompareEntryPanel ─────────────────────────────────────────

function CompareEntryPanel({ branches, onCompare }: {
  branches: { entityType: string; entityId: string; entityTitle: string; currentVersionId: string; confirmedVersionId?: string }[];
  onCompare: (entityType: string, entityId: string, mode: string) => void;
}) {
  const sceneBranches = branches.filter(b => b.entityType === 'scene');

  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-4">
      <div className="flex items-center gap-2 mb-3">
        <ArrowRightLeft className="w-4 h-4 text-zinc-500" />
        <h3 className="text-xs font-medium text-zinc-400 uppercase tracking-wider">版本对比</h3>
      </div>
      <div className="space-y-2">
        <div className="text-[10px] text-zinc-600 mb-1.5">仅做只读对比，不修改项目事实</div>
        {sceneBranches.length === 0 ? (
          <p className="text-xs text-zinc-600">无可对比的分场版本</p>
        ) : sceneBranches.map(branch => (
          <div key={branch.entityId} className="bg-zinc-950 border border-zinc-800 rounded p-2.5 space-y-1.5">
            <div className="text-xs font-medium text-zinc-300">{branch.entityTitle}</div>
            <div className="flex flex-col gap-1">
              <button
                onClick={() => onCompare(branch.entityType, branch.entityId, 'current_vs_confirmed')}
                disabled={!branch.confirmedVersionId}
                className="w-full flex items-center gap-1.5 px-2 py-1.5 bg-zinc-800 hover:bg-zinc-700 disabled:opacity-40 disabled:cursor-not-allowed rounded text-xs text-zinc-300 transition-colors"
              >
                <ArrowRightLeft className="w-3 h-3 shrink-0" />
                当前版 vs 确认版
              </button>
              <button
                onClick={() => onCompare(branch.entityType, branch.entityId, 'current_vs_previous')}
                className="w-full flex items-center gap-1.5 px-2 py-1.5 bg-zinc-800 hover:bg-zinc-700 rounded text-xs text-zinc-300 transition-colors"
              >
                <ArrowRightLeft className="w-3 h-3 shrink-0" />
                当前版 vs 上一版
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── CompareResultPanel ────────────────────────────────────────

function CompareResultPanel({ result, onClose }: {
  result: { requestId: string; modifiedFields: { field: string; leftValue: string; rightValue: string }[]; summary: string; isSignificant: boolean };
  onClose: () => void;
}) {
  const fieldLabels: Record<string, string> = {
    title: '标题', goal: '目标', conflict: '冲突', visualAnchor: '视觉锚点',
    description: '描述', framing: '构图', cameraMovement: '镜头运动', lensLanguage: '镜头语言',
  };

  return (
    <div className="bg-zinc-800 border border-zinc-700 rounded-lg p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <ArrowRightLeft className="w-4 h-4 text-blue-400" />
          <h3 className="text-sm font-medium text-zinc-200">对比结果</h3>
        </div>
        <button onClick={onClose} className="text-zinc-500 hover:text-zinc-300 transition-colors">
          ✕
        </button>
      </div>

      <div className="text-xs text-zinc-400">
        {result.summary}
        {result.isSignificant && (
          <span className="ml-2 text-yellow-400">（重大差异）</span>
        )}
      </div>

      {result.modifiedFields.length === 0 ? (
        <p className="text-xs text-zinc-500 py-2 text-center">两版本无差异字段</p>
      ) : (
        <div className="space-y-1.5">
          {result.modifiedFields.map((f, i) => (
            <div key={i} className="bg-zinc-950 border border-zinc-700 rounded p-2 space-y-1">
              <div className="text-[10px] text-zinc-500">{fieldLabels[f.field] ?? f.field}</div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <div className="text-[10px] text-zinc-600 mb-0.5">当前版</div>
                  <div className="text-xs text-blue-300 truncate">{f.leftValue}</div>
                </div>
                <div>
                  <div className="text-[10px] text-zinc-600 mb-0.5">对比版</div>
                  <div className="text-xs text-zinc-300 truncate">{f.rightValue}</div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <p className="text-[10px] text-zinc-600 leading-relaxed">
        此对比结果为只读分析，不会修改任何项目事实。
      </p>
    </div>
  );
}

// ── 主页面 ────────────────────────────────────────────────────

export function Timeline() {
  const navigate = useNavigate();
  const {
    currentProject,
    currentProjectId,
    getTimelineItems,
    getVersionBranches,
    compareResults,
    runCompare,
  } = useAppStore();

  const [filter, setFilter] = useState<TimelineEntityType | 'all'>('all');
  const [highImpactOnly, setHighImpactOnly] = useState(false);
  const [latestCompareResult, setLatestCompareResult] = useState<ReturnType<typeof runCompare> | null>(null);

  const allItems = getTimelineItems(filter === 'all' ? undefined : filter);
  const filteredItems = highImpactOnly
    ? allItems.filter(i => i.riskLevel === 'high' || i.riskLevel === 'medium')
    : allItems;
  const branches = getVersionBranches();
  const highImpactCount = allItems.filter(i => i.riskLevel === 'high' || i.riskLevel === 'medium').length;

  const handleNavigate = (entityType: TimelineEntityType, itemId: string) => {
    const pageMap: Record<TimelineEntityType, string> = {
      character: '/characters',
      scene: '/story',
      shot: '/shots',
      startup: '/startup',
      continuity: '/continuity',
      export: '/delivery',
    };
    navigate(pageMap[entityType] ?? '/cockpit');
  };

  const handleCompare = (entityType: string, entityId: string, mode: string) => {
    const result = runCompare(
      entityType as 'scene' | 'shot',
      entityId,
      mode as 'current_vs_confirmed' | 'current_vs_previous'
    );
    setLatestCompareResult(result);
  };

  if (!currentProjectId || !currentProject) {
    return (
      <div className="p-5 max-w-[1200px] mx-auto h-[calc(100vh-3.5rem)] flex items-center justify-center">
        <div className="text-center space-y-4">
          <History className="w-16 h-16 text-zinc-600 mx-auto" />
          <h2 className="text-xl font-semibold text-zinc-300">无项目上下文</h2>
          <p className="text-sm text-zinc-500">请先选择一个项目。</p>
          <button onClick={() => navigate('/')} className="px-6 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-sm font-medium transition-colors">
            返回项目列表
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="p-5 max-w-[1100px] mx-auto h-[calc(100vh-3.5rem)] flex flex-col">
      {/* Header */}
      <div className="border-b border-zinc-800 pb-3 shrink-0">
        <h1 className="text-xl font-semibold text-zinc-100 flex items-center gap-2.5">
          <History className="w-5 h-5 text-blue-500" />
          版本时间线
        </h1>
        <div className="flex items-center gap-2 mt-1 text-xs text-zinc-500">
          <span className="text-purple-400">{currentProject.name}</span>
          <span>·</span>
          <span>{filteredItems.length} 条记录</span>
          {highImpactCount > 0 && <span className="text-yellow-400">· {highImpactCount} 条高影响</span>}
        </div>
      </div>

      {/* 内容 */}
      <div className="flex-1 min-h-0 mt-4 flex flex-col gap-4 overflow-y-auto custom-scrollbar pr-1">
        {/* Hero */}
        <TimelineHero
          project={currentProject}
          itemCount={allItems.length}
          riskCount={highImpactCount}
        />

        {/* 过滤栏 */}
        <TimelineFilterBar
          filter={filter}
          setFilter={setFilter as (f: TimelineEntityType | 'all') => void}
          highImpactOnly={highImpactOnly}
          setHighImpactOnly={setHighImpactOnly}
        />

        {/* 左侧：时间流 + 版本分支 */}
        <div className="flex gap-4">
          <div className="flex-1 min-w-0">
            <TimelineStream
              items={filteredItems}
              navigate={handleNavigate}
            />
          </div>

          {/* 右侧：版本分支 + 对比 */}
          <div className="w-72 shrink-0 space-y-3">
            <VersionBranchPanel branches={branches} navigate={handleNavigate} />
            <CompareEntryPanel branches={branches} onCompare={handleCompare} />

            {/* 最新对比结果 */}
            {latestCompareResult && (
              <CompareResultPanel
                result={latestCompareResult}
                onClose={() => setLatestCompareResult(null)}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
