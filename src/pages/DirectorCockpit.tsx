/**
 * DirectorCockpit 页面 — V5 规范
 *
 * 目标：用户进入后 10 秒内回答四个问题：
 * 1. 项目现在到哪一步了
 * 2. 卡住没有，卡在哪
 * 3. 哪些内容待我确认
 * 4. 我下一步最该点什么
 *
 * 布局：左栏(项目总览 20%) + 中栏(风险与待办主区) + 右栏(动作区 25%)
 *
 * 页面状态：
 * - no_project / loading / healthy / warning / blocked
 * - imported_copy_review / save_failed
 */
import React, { useState, useMemo, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppStore } from '../store';
import {
  Radar,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  ArrowRight,
  Clock,
  Users,
  BookOpen,
  Video,
  History,
  Package,
  MessageCircle,
  RefreshCw,
  Download,
  Upload,
  Play,
  RotateCcw,
  Info,
  Zap,
  ChevronRight,
  Database,
  FileArchive,
  HardDriveDownload,
  Bell,
} from 'lucide-react';
// V6 Operations components
import { SaveStatusCard as V6SaveStatusCard } from '../components/v6/SaveStatusCard';
import { BackupReminderCard } from '../components/v6/BackupReminderCard';
import { ImportCopyHero } from '../components/v6/ImportCopyHero';

// ── 常量 ─────────────────────────────────────────────────────

const PHASE_LABELS: Record<string, string> = {
  startup: 'AI 启动',
  characters: '角色设定',
  story: '故事开发',
  shots: '镜头计划',
  continuity: '连续性',
  delivery: '交付',
};

const STATUS_COLOR: Record<string, string> = {
  draft: 'text-zinc-400',
  in_progress: 'text-blue-400',
  review_pending: 'text-yellow-400',
  blocked: 'text-red-400',
  ready_for_export: 'text-green-400',
  archived: 'text-zinc-500',
};

const RISK_COLOR: Record<string, string> = {
  pass: 'text-green-400 bg-green-950/20 border-green-900/30',
  watch: 'text-blue-400 bg-blue-950/20 border-blue-900/30',
  warning: 'text-yellow-400 bg-yellow-950/20 border-yellow-900/30',
  block: 'text-red-400 bg-red-950/20 border-red-900/30',
};

// ── 状态卡片组件 ───────────────────────────────────────────────

function SectionCard({ title, icon: Icon, children, className = '' }: {
  title: string;
  icon: typeof Info;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`bg-zinc-900 border border-zinc-800 rounded-lg p-4 ${className}`}>
      <div className="flex items-center gap-2 mb-3">
        <Icon className="w-4 h-4 text-zinc-500" />
        <h3 className="text-xs font-medium text-zinc-400 uppercase tracking-wider">{title}</h3>
      </div>
      {children}
    </div>
  );
}

// ── CockpitHero ────────────────────────────────────────────────

function CockpitHero({ viewState, riskLevel }: { viewState: string; riskLevel: string }) {
  const heroConfig: Record<string, { label: string; color: string; icon: typeof CheckCircle2; desc: string }> = {
    healthy: {
      label: '状态良好',
      color: 'border-green-500/40 bg-green-950/20',
      icon: CheckCircle2,
      desc: '项目可正常推进',
    },
    warning: {
      label: '存在风险',
      color: 'border-yellow-500/40 bg-yellow-950/20',
      icon: AlertTriangle,
      desc: '存在待处理风险，建议优先处理',
    },
    blocked: {
      label: '阻断状态',
      color: 'border-red-500/40 bg-red-950/20',
      icon: ShieldAlert,
      desc: '存在阻断性问题，必须先处理',
    },
    imported_copy_review: {
      label: '导入副本',
      color: 'border-purple-500/40 bg-purple-950/20',
      icon: FileArchive,
      desc: '这是导入的新工作副本，请先查看启动结果',
    },
    no_project: {
      label: '无项目',
      color: 'border-zinc-700 bg-zinc-900',
      icon: Info,
      desc: '当前没有选中项目',
    },
    save_failed: {
      label: '保存失败',
      color: 'border-red-500/40 bg-red-950/20',
      icon: AlertTriangle,
      desc: '本机保存失败，请导出工程文件备份',
    },
  };

  const config = heroConfig[viewState] ?? heroConfig.healthy;
  const Icon = config.icon;

  return (
    <div className={`border-2 rounded-xl p-5 flex items-start gap-4 ${config.color}`}>
      <div className="p-3 bg-zinc-900/80 rounded-xl shrink-0">
        <Icon className="w-8 h-8 text-current" />
      </div>
      <div>
        <div className="text-lg font-semibold text-zinc-100">{config.label}</div>
        <div className="text-sm text-zinc-400 mt-1">{config.desc}</div>
        {viewState !== 'no_project' && (
          <div className="flex items-center gap-3 mt-2">
            <span className={`text-xs px-2 py-0.5 rounded border font-medium ${RISK_COLOR[riskLevel] ?? RISK_COLOR.pass}`}>
              连续性风险：{riskLevel === 'pass' ? '通过' : riskLevel === 'watch' ? '观察中' : riskLevel === 'warning' ? '警告' : '阻断'}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

// ── NextBestAction 主按钮 ──────────────────────────────────────

function NextBestActionCard({ action, target, reason }: {
  action: string;
  target: string;
  reason: string;
}) {
  const navigate = useNavigate();

  const actionColor: Record<string, string> = {
    return_to_project_list: 'bg-zinc-800 hover:bg-zinc-700',
    resolve_continuity_block: 'bg-red-600 hover:bg-red-500',
    handle_risk: 'bg-yellow-600 hover:bg-yellow-500',
    review_import: 'bg-purple-600 hover:bg-purple-500',
    confirm_characters: 'bg-blue-600 hover:bg-blue-500',
    confirm_scenes: 'bg-blue-600 hover:bg-blue-500',
    proceed_to_next_phase: 'bg-green-600 hover:bg-green-500',
  };

  const actionLabel: Record<string, string> = {
    return_to_project_list: '返回项目列表',
    resolve_continuity_block: '处理阻断问题',
    handle_risk: '处理风险',
    review_import: '查看导入说明',
    confirm_characters: '确认角色',
    confirm_scenes: '确认分场',
    proceed_to_next_phase: '采纳建议推进',
  };

  return (
    <SectionCard title="下一步建议" icon={Zap}>
      <div className="space-y-3">
        <div className="text-sm text-zinc-200 font-medium">{actionLabel[action] ?? action}</div>
        <div className="text-xs text-zinc-500">{reason}</div>
        <button
          onClick={() => navigate(target)}
          className={`w-full px-4 py-2.5 rounded-lg text-sm font-medium text-white transition-colors flex items-center justify-center gap-2 ${actionColor[action] ?? 'bg-blue-600 hover:bg-blue-500'}`}
        >
          <ArrowRight className="w-4 h-4" />
          {actionLabel[action] ?? '执行动作'}
        </button>
      </div>
    </SectionCard>
  );
}

// ── 项目推进总览卡 ─────────────────────────────────────────────

function PhaseOverviewCard({ project, phase }: { project: { name: string; status: string; continuityState: string; phase: string }; phase: string }) {
  const phaseSteps = ['startup', 'characters', 'story', 'shots', 'continuity', 'delivery'];
  const currentIndex = phaseSteps.indexOf(phase);

  return (
    <SectionCard title="项目推进总览" icon={Radar}>
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs text-zinc-500">当前阶段</span>
          <span className="text-sm font-medium text-zinc-200">{PHASE_LABELS[phase] ?? phase}</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-xs text-zinc-500">项目状态</span>
          <span className={`text-sm font-medium ${STATUS_COLOR[project.status]}`}>
            {project.status === 'draft' ? '草稿' :
             project.status === 'in_progress' ? '进行中' :
             project.status === 'review_pending' ? '待复核' :
             project.status === 'blocked' ? '已阻断' :
             project.status === 'ready_for_export' ? '可导出' :
             project.status === 'archived' ? '已归档' : project.status}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-xs text-zinc-500">连续性状态</span>
          <span className="text-xs text-zinc-400">
            {project.continuityState === 'normal' ? '正常' :
             project.continuityState === 'minor_deviation' ? '轻微偏差' :
             project.continuityState === 'major_deviation' ? '重大偏差' :
             project.continuityState === 'conflict' ? '冲突' :
             project.continuityState === 'processed_pending_confirm' ? '待确认' : project.continuityState}
          </span>
        </div>
        {/* 阶段进度条 */}
        <div className="flex gap-1 mt-2">
          {phaseSteps.map((step, i) => (
            <div key={step} className={`h-1.5 flex-1 rounded-full ${
              i < currentIndex ? 'bg-blue-500' :
              i === currentIndex ? 'bg-blue-400' :
              'bg-zinc-800'
            }`} />
          ))}
        </div>
      </div>
    </SectionCard>
  );
}

// ── 风险阻塞卡 ─────────────────────────────────────────────────

function RiskCard({ riskLevel, lastCheckAt }: { riskLevel: string; lastCheckAt?: string }) {
  const blockCount = riskLevel === 'block' ? 1 : 0;
  const warningCount = riskLevel === 'warning' ? 1 : 0;

  return (
    <SectionCard title="风险阻塞" icon={AlertTriangle}>
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs text-zinc-500">阻断数量</span>
          <span className={`text-sm font-medium ${blockCount > 0 ? 'text-red-400' : 'text-zinc-400'}`}>
            {blockCount}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-xs text-zinc-500">警告数量</span>
          <span className={`text-sm font-medium ${warningCount > 0 ? 'text-yellow-400' : 'text-zinc-400'}`}>
            {warningCount}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-xs text-zinc-500">最近检查</span>
          <span className="text-xs text-zinc-500">
            {lastCheckAt ? new Date(lastCheckAt).toLocaleDateString() : '尚未检查'}
          </span>
        </div>
        <div className={`text-xs px-2.5 py-1.5 rounded border mt-1 ${
          riskLevel === 'block' ? 'bg-red-950/20 border-red-900/30 text-red-400' :
          riskLevel === 'warning' ? 'bg-yellow-950/20 border-yellow-900/30 text-yellow-400' :
          'bg-green-950/20 border-green-900/30 text-green-400'
        }`}>
          {riskLevel === 'block' ? '正式导出被阻断' :
           riskLevel === 'warning' ? '存在风险，建议处理' :
           '连续性检查通过'}
        </div>
      </div>
    </SectionCard>
  );
}

// ── 待导演确认卡 ───────────────────────────────────────────────

function PendingConfirmCard({ chars, scenes, shots }: { chars: number; scenes: number; shots: number }) {
  return (
    <SectionCard title="待导演确认" icon={CheckCircle2}>
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs text-zinc-500 flex items-center gap-1.5"><Users className="w-3 h-3" /> 角色</span>
          <span className={`text-sm font-medium ${chars > 0 ? 'text-yellow-400' : 'text-green-400'}`}>
            {chars > 0 ? chars + ' 个待确认' : '已全部确认'}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-xs text-zinc-500 flex items-center gap-1.5"><BookOpen className="w-3 h-3" /> 分场</span>
          <span className={`text-sm font-medium ${scenes > 0 ? 'text-yellow-400' : 'text-green-400'}`}>
            {scenes > 0 ? scenes + ' 个待确认' : '已全部确认'}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-xs text-zinc-500 flex items-center gap-1.5"><Video className="w-3 h-3" /> 镜头</span>
          <span className={`text-sm font-medium ${shots > 0 ? 'text-yellow-400' : 'text-green-400'}`}>
            {shots > 0 ? shots + ' 个待确认' : '已全部确认'}
          </span>
        </div>
      </div>
    </SectionCard>
  );
}

// ── 高影响变更卡 ───────────────────────────────────────────────

function HighImpactCard({ project }: { project: { name: string; directorConfirmed: boolean } }) {
  return (
    <SectionCard title="高影响变更" icon={AlertTriangle}>
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs text-zinc-500">项目级确认</span>
          <span className={`text-xs px-2 py-0.5 rounded border ${
            project.directorConfirmed ? 'bg-green-950/20 border-green-900/30 text-green-400' : 'bg-yellow-950/20 border-yellow-900/30 text-yellow-400'
          }`}>
            {project.directorConfirmed ? '已确认' : '待确认'}
          </span>
        </div>
        <p className="text-xs text-zinc-600 leading-relaxed">
          高影响变更包括主参考图替换、已确认内容被修改、导出阻断修复等。
        </p>
      </div>
    </SectionCard>
  );
}

// ── 最近关键事件卡 ─────────────────────────────────────────────

function RecentEventsCard({ events }: { events: { eventId: string; eventType: string; actor: string; triggeredAt: string }[] }) {
  const highValueTypes = [
    'generate_startup_result', 'save_startup_result', 'replace_main_reference_image',
    'save_story_version', 'save_shot_version', 'run_continuity_check',
    'export_draft_package', 'export_final_package', 'project_imported',
  ];

  const filtered = events
    .filter(e => highValueTypes.includes(e.eventType))
    .slice(0, 5);

  const eventLabel: Record<string, string> = {
    generate_startup_result: '生成启动结果',
    save_startup_result: '保存启动结果',
    replace_main_reference_image: '替换主参考图',
    save_story_version: '保存分场版本',
    save_shot_version: '保存镜头版本',
    run_continuity_check: '运行连续性检查',
    export_draft_package: '导出草案包',
    export_final_package: '导出正式包',
    project_imported: '导入工程文件',
  };

  return (
    <SectionCard title="最近关键事件" icon={Clock}>
      {filtered.length === 0 ? (
        <p className="text-xs text-zinc-600">暂无关键事件</p>
      ) : (
        <div className="space-y-2">
          {filtered.map(event => (
            <div key={event.eventId} className="flex items-start gap-2">
              <div className="w-1.5 h-1.5 rounded-full bg-zinc-600 mt-1.5 shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="text-xs text-zinc-300">{eventLabel[event.eventType] ?? event.eventType}</div>
                <div className="text-[10px] text-zinc-600 mt-0.5">
                  {event.actor === 'user' ? '用户' : 'Agent'} · {new Date(event.triggeredAt).toLocaleDateString()}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </SectionCard>
  );
}

// ── 本机保存状态 (V6) ────────────────────────────────────────

// V6: 使用新组件，旧版保留占位
function SaveStatusCard() {
  return <V6SaveStatusCard />;
}

// ── 主页面 ────────────────────────────────────────────────────

export function DirectorCockpit() {
  const navigate = useNavigate();
  const {
    currentProject,
    currentProjectId,
    getCockpitViewState,
    getNextBestAction,
    latestContinuityCheck,
    getCurrentCharacters,
    getCurrentScenes,
    getCurrentShots,
    getCurrentEvents,
    exportProjectFile,
  } = useAppStore();

  const [exporting, setExporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const viewState = getCockpitViewState();
  const nextAction = getNextBestAction();
  const riskLevel = latestContinuityCheck()?.riskLevel ?? 'pass';
  const lastCheckAt = latestContinuityCheck()?.checkedAt;
  const characters = getCurrentCharacters();
  const scenes = getCurrentScenes();
  const shots = getCurrentShots();
  const events = getCurrentEvents();

  const unconfirmedChars = characters.filter(c => !c.directorConfirmed).length;
  const unconfirmedScenes = scenes.filter(s => !s.directorConfirmed).length;
  const unconfirmedShots = shots.filter(s => !s.directorConfirmed).length;

  const handleExport = async () => {
    try {
      setExporting(true);
      const { blob, fileName } = exportProjectFile();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      console.error('Export failed', e);
    } finally {
      setExporting(false);
    }
  };

  const handleImport = () => {
    fileInputRef.current?.click();
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    // Import handled via ProjectList
    navigate('/');
  };

  if (viewState === 'no_project') {
    return (
      <div className="p-5 max-w-[1200px] mx-auto h-[calc(100vh-3.5rem)] flex items-center justify-center">
        <div className="text-center space-y-4">
          <Radar className="w-16 h-16 text-zinc-600 mx-auto" />
          <h2 className="text-xl font-semibold text-zinc-300">无项目上下文</h2>
          <p className="text-sm text-zinc-500">请先选择一个项目，或在项目列表中创建新项目。</p>
          <button onClick={() => navigate('/')} className="px-6 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-sm font-medium transition-colors">
            返回项目列表
          </button>
        </div>
      </div>
    );
  }

  const project = currentProject!;

  return (
    <div className="p-5 max-w-[1400px] mx-auto h-[calc(100vh-3.5rem)] flex flex-col">
      {/* Header */}
      <div className="border-b border-zinc-800 pb-3 shrink-0">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-semibold text-zinc-100 flex items-center gap-2.5">
              <Radar className="w-5 h-5 text-blue-500" />
              导演驾驶舱
            </h1>
            <div className="flex items-center gap-3 mt-1 text-xs text-zinc-500">
              {currentProjectId && (
                <span className="text-purple-400">{project.name}</span>
              )}
              <span>·</span>
              <span className="text-zinc-400">{PHASE_LABELS[project.phase] ?? project.phase}</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleImport}
              className="px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded border border-zinc-700 text-xs transition-colors flex items-center gap-1.5"
            >
              <Upload className="w-3.5 h-3.5" />
              导入工程文件
            </button>
            <button
              onClick={handleExport}
              disabled={exporting}
              className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded text-xs font-medium transition-colors flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              {exporting ? '导出中...' : '导出工程文件'}
            </button>
            <input ref={fileInputRef} type="file" accept=".vdproj" className="hidden" onChange={handleFileSelect} />
          </div>
        </div>
      </div>

      {/* 内容区 */}
      <div className="flex-1 min-h-0 mt-4 flex gap-5 overflow-hidden">
        {/* ── 左栏：项目总览 (20%) ─────────────────── */}
        <div className="w-56 shrink-0 space-y-3 overflow-y-auto custom-scrollbar pr-1">
          <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-3 space-y-2">
            <div className="text-[10px] text-zinc-600 uppercase tracking-wider">项目信息</div>
            <div className="space-y-2">
              <div>
                <div className="text-[10px] text-zinc-600">项目名称</div>
                <div className="text-sm text-zinc-200 font-medium truncate">{project.name}</div>
              </div>
              <div>
                <div className="text-[10px] text-zinc-600">当前阶段</div>
                <div className="text-sm text-zinc-300">{PHASE_LABELS[project.phase] ?? project.phase}</div>
              </div>
              <div>
                <div className="text-[10px] text-zinc-600">状态</div>
                <div className={`text-sm font-medium ${STATUS_COLOR[project.status]}`}>
                  {project.status === 'draft' ? '草稿' : project.status}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-zinc-600">角色 / 分场 / 镜头</div>
                <div className="text-sm text-zinc-300">
                  {characters.length} / {scenes.length} / {shots.length}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-zinc-600">工程文件状态</div>
                <div className="text-xs text-zinc-500">
                  {project.importedAs ? '导入副本' : '原始项目'}
                </div>
              </div>
            </div>
          </div>

          <SaveStatusCard />

          {/* 快速数据 */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-3 space-y-2">
            <div className="text-[10px] text-zinc-600 uppercase tracking-wider">快捷统计</div>
            <div className="grid grid-cols-2 gap-2">
              {[
                { label: '角色', count: characters.length, icon: Users },
                { label: '分场', count: scenes.length, icon: BookOpen },
                { label: '镜头', count: shots.length, icon: Video },
                { label: '事件', count: events.length, icon: History },
              ].map(({ label, count, icon: Icon }) => (
                <div key={label} className="bg-zinc-950 rounded p-2 text-center">
                  <Icon className="w-3.5 h-3.5 text-zinc-600 mx-auto mb-1" />
                  <div className="text-lg font-semibold text-zinc-200">{count}</div>
                  <div className="text-[10px] text-zinc-600">{label}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* ── 中栏：风险与待办主区 ──────────────────── */}
        <div className="flex-1 min-w-0 overflow-y-auto custom-scrollbar space-y-3">

          {/* V6: 导入副本 Hero */}
          {project.importedAs === 'new_working_project' && (
            <ImportCopyHero
              sourceProjectId={project.sourceProjectId}
              importedFromPackageId={project.importedFromPackageId}
              projectName={project.name}
            />
          )}

          {/* V6: 备份提醒 */}
          {project.persistenceMode === 'local_only' && !project.hasShownBackupReminder && (
            <BackupReminderCard
              projectName={project.name}
              hasShownReminder={!!project.hasShownBackupReminder}
              onDismiss={() => useAppStore.getState().markBackupReminderShown()}
              onExport={handleExport}
            />
          )}

          {/* Hero */}
          <CockpitHero viewState={viewState} riskLevel={riskLevel} />

          {/* 下一步建议 */}
          <NextBestActionCard
            action={nextAction.action}
            target={nextAction.target}
            reason={nextAction.reason}
          />

          {/* 阶段总览 */}
          <PhaseOverviewCard project={project} phase={project.phase} />

          {/* 风险阻塞 */}
          <RiskCard riskLevel={riskLevel} lastCheckAt={lastCheckAt} />

          {/* 待确认 */}
          <PendingConfirmCard chars={unconfirmedChars} scenes={unconfirmedScenes} shots={unconfirmedShots} />

          {/* 高影响变更 */}
          <HighImpactCard project={project} />

          {/* 最近事件 */}
          <RecentEventsCard events={events} />
        </div>

        {/* ── 右栏：动作区 (25%) ─────────────────────── */}
        <div className="w-56 shrink-0 space-y-2 overflow-y-auto custom-scrollbar pr-1">
          <div className="text-[10px] text-zinc-600 uppercase tracking-wider mb-2">快捷动作</div>

          {[
            { label: '进入角色设定', icon: Users, path: '/characters', color: 'text-zinc-300' },
            { label: '进入故事开发', icon: BookOpen, path: '/story', color: 'text-zinc-300' },
            { label: '进入镜头计划', icon: Video, path: '/shots', color: 'text-zinc-300' },
            { label: '进入连续性页', icon: History, path: '/continuity', color: 'text-zinc-300' },
          ].map(({ label, icon: Icon, path, color }) => (
            <button
              key={path}
              onClick={() => navigate(path)}
              className="w-full flex items-center gap-2.5 px-3 py-2 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 hover:border-zinc-700 rounded-lg text-xs transition-colors group"
            >
              <Icon className={`w-3.5 h-3.5 ${color} shrink-0`} />
              <span className="text-zinc-300 group-hover:text-zinc-100 flex-1 text-left">{label}</span>
              <ChevronRight className="w-3 h-3 text-zinc-600 shrink-0" />
            </button>
          ))}

          <div className="border-t border-zinc-800 pt-2 mt-1">
            <div className="text-[10px] text-zinc-600 uppercase tracking-wider mb-2">争议处理</div>
            <button
              onClick={() => navigate('/roundtable')}
              className="w-full flex items-center gap-2.5 px-3 py-2 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 hover:border-zinc-700 rounded-lg text-xs transition-colors group"
            >
              <MessageCircle className="w-3.5 h-3.5 text-zinc-300 shrink-0" />
              <span className="text-zinc-300 group-hover:text-zinc-100 flex-1 text-left">发起圆桌讨论</span>
              <ChevronRight className="w-3 h-3 text-zinc-600 shrink-0" />
            </button>
          </div>

          <div className="border-t border-zinc-800 pt-2 mt-1">
            <div className="text-[10px] text-zinc-600 uppercase tracking-wider mb-2">导出</div>
            {[
              { label: '导出草案包', icon: Package, action: () => navigate('/delivery') },
              { label: '导出正式包', icon: Package, action: () => navigate('/delivery') },
              { label: '导出工程文件', icon: Download, action: handleExport },
              { label: '重新检查连续性', icon: RefreshCw, action: () => navigate('/continuity') },
            ].map(({ label, icon: Icon, action }) => (
              <button
                key={label}
                onClick={action}
                className="w-full flex items-center gap-2.5 px-3 py-2 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 hover:border-zinc-700 rounded-lg text-xs transition-colors group"
              >
                <Icon className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                <span className="text-zinc-400 group-hover:text-zinc-300 flex-1 text-left">{label}</span>
                <ChevronRight className="w-3 h-3 text-zinc-600 shrink-0" />
              </button>
            ))}
          </div>

          {/* 本机提醒 */}
          <div className="mt-3 px-3 py-2 bg-blue-950/20 border border-blue-900/30 rounded-lg">
            <p className="text-[10px] text-blue-400/70 leading-relaxed">
              当前数据保存在本机浏览器中，请定期导出工程文件备份。
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
