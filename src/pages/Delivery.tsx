/**
 * Delivery 页面 — V3+V6 规范完整重构
 *
 * 布局：中间双轨导出卡片区 | 右栏阻断/完整度/下一步
 * 功能：
 * - V6: ExportProfileSelector（standard / director_brief / production_review）
 * - V6: FinalPackageSectionsPreview（section 级 readiness）
 * - V6: PackageReadinessSummary（confirmedSectionCount / unresolvedRiskCount）
 * - V3: 草案包 / 正式包双轨卡片
 * - V3: 正式包 checklist 真实数据
 * - 右栏：交付完整度 + 阻断原因 + 下一步动作
 * - 导出记录列表
 */
import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppStore } from '../store';
import {
  Package,
  Download,
  CheckCircle2,
  AlertTriangle,
  FileText,
  Image as ImageIcon,
  Video,
  BookOpen,
  Clock,
  Tag,
  ShieldAlert,
  XCircle,
  ArrowRight,
  Folder,
  Lock,
  RefreshCw,
  History,
} from 'lucide-react';
import { ExportType } from '../types';
import {
  ProjectFileExportCard,
  ProjectFileImportCard,
} from '../components/v6/ProjectFileCards';

type ExportProfile = 'standard' | 'director_brief' | 'production_review';

interface SectionPreview {
  key: string;
  label: string;
  icon: typeof FileText;
  status: 'ready' | 'review_pending' | 'blocked' | 'missing';
  count?: string;
}

export function Delivery() {
  const navigate = useNavigate();
  const {
    currentProject,
    currentProjectId,
    getCurrentCharacters,
    getCurrentScenes,
    getCurrentShots,
    getCurrentExportRecords,
    exportPackage,
    latestContinuityRiskLevel,
    getCurrentContinuityChecks,
    getPackageSections,
    exportProjectFile,
  } = useAppStore();

  const characters = getCurrentCharacters();
  const scenes = getCurrentScenes();
  const shots = getCurrentShots();
  const exports = getCurrentExportRecords();
  const riskLevel = latestContinuityRiskLevel();
  const latestCheck = getCurrentContinuityChecks()[0];

  const [selectedType, setSelectedType] = useState<ExportType>('draft');
  const [exportProfile, setExportProfile] = useState<'standard' | 'director_brief' | 'production_review'>('standard');
  const [exporting, setExporting] = useState(false);
  const [lastExport, setLastExport] = useState<{ type: ExportType; ok: boolean; msg: string } | null>(null);

  // V6: Package sections from store
  const packageSections = getPackageSections();
  const confirmedSectionCount = packageSections.filter(s => s.status === 'ready').length;
  const unresolvedRiskCount = packageSections.filter(s => s.status === 'blocked' || s.status === 'pending').length;

  // V3: 统计
  const confirmedChars = characters.filter(c => c.directorConfirmed).length;
  const confirmedScenes = scenes.filter(s => s.directorConfirmed).length;
  const confirmedShots = shots.filter(s => s.directorConfirmed).length;
  const reviewPendingChars = characters.filter(c => c.status === 'review_pending' || c.requiresReconfirm).length;
  const reviewPendingScenes = scenes.filter(s => s.status === 'review_pending').length;
  const reviewPendingShots = shots.filter(s => s.status === 'review_pending').length;
  const unresolvedRisks = latestCheck?.issues.length ?? 0;

  // V3: 正式包 checklist
  const checklist = [
    { label: '角色已确认', ok: confirmedChars === characters.length && characters.length > 0, detail: `${confirmedChars}/${characters.length}` },
    { label: '分场已确认', ok: confirmedScenes === scenes.length && scenes.length > 0, detail: `${confirmedScenes}/${scenes.length}` },
    { label: '镜头已确认', ok: confirmedShots === shots.length && shots.length > 0, detail: `${confirmedShots}/${shots.length}` },
    { label: '连续性已通过', ok: riskLevel === 'pass', detail: riskLevel },
    { label: '导演确认已完成', ok: !!currentProject?.directorConfirmed, detail: currentProject?.directorConfirmed ? '是' : '否' },
  ];
  const canExportFinal = checklist.every(c => c.ok) && riskLevel === 'pass';

  // V3: 正式包阻断原因
  const blockReasons: string[] = [];
  if (riskLevel === 'block') {
    blockReasons.push(`连续性存在阻断项（${riskLevel}），正式包导出已锁定`);
  }
  if (riskLevel !== 'pass') {
    blockReasons.push(`连续性检查未通过（${riskLevel}），需处理后方可导出正式包`);
  }
  if (confirmedChars < characters.length) blockReasons.push(`${characters.length - confirmedChars} 个角色尚未完成导演确认`);
  if (confirmedScenes < scenes.length) blockReasons.push(`${scenes.length - confirmedScenes} 个分场尚未完成导演确认`);
  if (confirmedShots < shots.length) blockReasons.push(`${shots.length - confirmedShots} 个镜头尚未完成导演确认`);
  if (!currentProject?.directorConfirmed) blockReasons.push('项目导演确认尚未完成');

  // V3: Section preview
  const sections: SectionPreview[] = [
    {
      key: 'executive_summary',
      label: '执行摘要',
      icon: FileText,
      status: currentProject?.brief ? 'ready' : 'blocked',
      count: currentProject?.brief?.slice(0, 30) + '...',
    },
    {
      key: 'confirmed_character_bible',
      label: '已确认角色资产',
      icon: ImageIcon,
      status: confirmedChars > 0 ? 'ready' : 'blocked',
      count: `${confirmedChars} 个已确认`,
    },
    {
      key: 'confirmed_scene_outline',
      label: '已确认分场版本',
      icon: BookOpen,
      status: confirmedScenes > 0 ? 'ready' : 'blocked',
      count: `${confirmedScenes} 个已确认`,
    },
    {
      key: 'confirmed_shot_sheet',
      label: '已确认镜头表',
      icon: Video,
      status: confirmedShots > 0 ? 'ready' : 'blocked',
      count: `${confirmedShots} 个已确认`,
    },
    {
      key: 'continuity_pass_report',
      label: '连续性通过报告',
      icon: ShieldAlert,
      status: riskLevel === 'pass' ? 'ready' : riskLevel === 'block' ? 'blocked' : 'review_pending',
      count: riskLevel === 'pass' ? '通过' : riskLevel,
    },
    {
      key: 'export_manifest',
      label: '导出清单',
      icon: Folder,
      status: 'ready',
      count: `v${new Date().toISOString().slice(0, 10)}`,
    },
  ];

  const sectionStatusColor: Record<string, string> = {
    ready: 'text-green-400 bg-green-950/20 border-green-900/30',
    review_pending: 'text-orange-400 bg-orange-950/20 border-orange-900/30',
    blocked: 'text-red-400 bg-red-950/20 border-red-900/30',
  };
  const sectionStatusLabel: Record<string, string> = {
    ready: '就绪',
    review_pending: '待复核',
    blocked: '阻断',
  };

  const handleExport = useCallback(async (type: ExportType) => {
    setExporting(true);
    setLastExport(null);
    try {
      const record = exportPackage(type);
      if (record.status === 'blocked') {
        setLastExport({ type, ok: false, msg: record.blockReason ?? '导出被阻断' });
      } else {
        setLastExport({ type, ok: true, msg: `导出成功，快照版本：${record.exportVersion}` });
      }
    } catch (err: unknown) {
      setLastExport({ type, ok: false, msg: err instanceof Error ? err.message : '导出失败' });
    } finally {
      setExporting(false);
    }
  }, [exportPackage]);

  const draftExports = exports.filter(e => e.type === 'draft');
  const finalExports = exports.filter(e => e.type === 'final');

  // 无项目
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
            <Package className="w-5 h-5 text-blue-500" />
            交付包
          </h1>
          <p className="text-xs text-zinc-500 mt-1">草案包和正式包不是一个东西，别混。</p>
        </div>
        <button
          onClick={() => navigate('/continuity')}
          className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 rounded-md text-xs font-medium transition-colors flex items-center gap-2"
        >
          <ShieldAlert className="w-4 h-4" />
          连续性检查
        </button>
      </div>

      {/* V6 Operations: 工程文件导入/导出入口 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mt-3 shrink-0">
        <ProjectFileExportCard />
        <ProjectFileImportCard />
      </div>

      {/* V6: Export Profile Selector */}
      <div className="border-b border-zinc-800 pb-3 pt-3 shrink-0">
        <div className="flex items-center gap-3 flex-wrap">
          <span className="text-xs text-zinc-500 uppercase tracking-wider shrink-0">导出规格</span>
          {[
            { key: 'standard', label: '标准', desc: '常规交付' },
            { key: 'director_brief', label: '导演简报', desc: '面向导演决策' },
            { key: 'production_review', label: '制作审查', desc: '面向制片审核' },
          ].map(p => (
            <button
              key={p.key}
              onClick={() => setExportProfile(p.key as typeof exportProfile)}
              className={`px-3 py-1.5 rounded border text-xs transition-colors ${
                exportProfile === p.key
                  ? 'bg-blue-900/20 border-blue-500/50 text-blue-400'
                  : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:border-zinc-700'
              }`}
            >
              <div className="font-medium">{p.label}</div>
              <div className="text-[10px] text-zinc-600">{p.desc}</div>
            </button>
          ))}
          <div className="ml-auto text-[10px] text-zinc-600">
            切换规格仅影响导出结构，不影响项目事实
          </div>
        </div>
      </div>

      {/* V6: Package Readiness Summary */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-lg px-4 py-3 shrink-0">
        <div className="flex items-center gap-3 flex-wrap">
          <span className="text-xs text-zinc-500 uppercase tracking-wider shrink-0">交付完整度</span>
          <div className="flex items-center gap-2 text-xs">
            <span className="text-green-400">{confirmedSectionCount} 个 section 就绪</span>
            <span className="text-zinc-700">/</span>
            <span className="text-zinc-400">{packageSections.length} 个 total</span>
          </div>
          {unresolvedRiskCount > 0 && (
            <span className="text-xs px-2 py-0.5 bg-yellow-950/20 border border-yellow-900/30 text-yellow-400 rounded">
              {unresolvedRiskCount} 个 section 待处理
            </span>
          )}
          {riskLevel === 'block' && (
            <span className="text-xs px-2 py-0.5 bg-red-950/20 border border-red-900/30 text-red-400 rounded">
              连续性阻断中
            </span>
          )}
        </div>
      </div>

      {/* 三栏主体 */}
      <div className="flex-1 min-h-0 flex gap-5 mt-4 overflow-hidden">
        {/* ── 中间主工作区 ──────────────────────────────── */}
        <div className="flex-1 flex flex-col gap-5 overflow-y-auto custom-scrollbar">
          {/* 双轨导出卡片区 */}
          <div className="grid grid-cols-2 gap-4 shrink-0">
            {/* 草案包 */}
            <button
              onClick={() => setSelectedType('draft')}
              className={`p-5 rounded-lg border text-left transition-all ${
                selectedType === 'draft'
                  ? 'bg-blue-900/20 border-blue-500/50 ring-1 ring-blue-500/50'
                  : 'bg-zinc-900 border-zinc-800 hover:border-zinc-700'
              }`}
            >
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <Download className="w-5 h-5 text-blue-400" />
                  <span className={`font-semibold text-base ${selectedType === 'draft' ? 'text-blue-400' : 'text-zinc-200'}`}>
                    草案包
                  </span>
                  <span className="text-[10px] px-1.5 py-0.5 bg-zinc-800 text-zinc-500 rounded">Draft</span>
                </div>
                {selectedType === 'draft' && <CheckCircle2 className="w-4 h-4 text-blue-500" />}
              </div>
              <div className="space-y-1.5 text-xs text-zinc-500 leading-relaxed">
                <p>允许带未确认内容，允许带待复核项。</p>
                <p>用于内部讨论、预览和继续修改。</p>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <span className="text-[10px] px-2 py-0.5 bg-green-950/20 border border-green-900/30 text-green-400 rounded">✓ 不拦截未确认</span>
                <span className="text-[10px] px-2 py-0.5 bg-green-950/20 border border-green-900/30 text-green-400 rounded">✓ 不硬拦截 block</span>
                <span className="text-[10px] px-2 py-0.5 bg-blue-950/20 border border-blue-900/30 text-blue-400 rounded">✓ 显示风险说明</span>
              </div>
            </button>

            {/* 正式包 */}
            <button
              onClick={() => setSelectedType('final')}
              className={`p-5 rounded-lg border text-left transition-all ${
                selectedType === 'final'
                  ? 'bg-blue-900/20 border-green-500/50 ring-1 ring-green-500/50'
                  : 'bg-zinc-900 border-zinc-800 hover:border-zinc-700'
              }`}
            >
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <Package className="w-5 h-5 text-green-400" />
                  <span className={`font-semibold text-base ${selectedType === 'final' ? 'text-green-400' : 'text-zinc-200'}`}>
                    正式包
                  </span>
                  <span className="text-[10px] px-1.5 py-0.5 bg-green-950/20 border border-green-900/30 text-green-400 rounded">Final</span>
                </div>
                {selectedType === 'final' && <CheckCircle2 className="w-4 h-4 text-green-500" />}
              </div>
              <div className="space-y-1.5 text-xs text-zinc-500 leading-relaxed">
                <p>只允许通过确认链路和连续性检查的内容进入。</p>
                <p>有阻断项就不能导，是硬规则。</p>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <span className="text-[10px] px-2 py-0.5 bg-red-950/20 border border-red-900/30 text-red-400 rounded">✗ 要求连续性 pass</span>
                <span className="text-[10px] px-2 py-0.5 bg-red-950/20 border border-red-900/30 text-red-400 rounded">✗ 要求全链路确认</span>
                <span className="text-[10px] px-2 py-0.5 bg-orange-950/20 border border-orange-900/30 text-orange-400 rounded">⚠ block 阻断导出</span>
              </div>
            </button>
          </div>

          {/* 正式包 Checklist */}
          {selectedType === 'final' && (
            <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-5 shrink-0 space-y-3">
              <h2 className="text-sm font-medium text-zinc-200">正式包 Checklist</h2>
              <div className="grid grid-cols-2 gap-2">
                {checklist.map(item => (
                  <div key={item.label} className={`flex items-center gap-3 text-sm p-3 rounded border ${
                    item.ok ? 'bg-green-950/20 border-green-900/30' : 'bg-zinc-950 border-zinc-800/50'
                  }`}>
                    {item.ok ? (
                      <CheckCircle2 className="w-4 h-4 text-green-500 shrink-0" />
                    ) : (
                      <XCircle className="w-4 h-4 text-red-500 shrink-0" />
                    )}
                    <span className={`text-xs flex-1 ${item.ok ? 'text-green-400' : 'text-zinc-400'}`}>{item.label}</span>
                    <span className="text-[10px] text-zinc-600 shrink-0">{item.detail}</span>
                  </div>
                ))}
              </div>

              {/* 阻断原因 */}
              {blockReasons.length > 0 && (
                <div className="bg-red-950/20 border border-red-900/50 rounded-md p-4 space-y-2">
                  <div className="flex items-center gap-2 text-sm font-medium text-red-400">
                    <XCircle className="w-4 h-4" />
                    当前阻断原因
                  </div>
                  <ul className="space-y-1">
                    {blockReasons.map((reason, i) => (
                      <li key={i} className="text-xs text-red-400/80 flex items-start gap-1.5">
                        <span className="text-red-500 mt-0.5">•</span> {reason}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* Section Preview */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-5 shrink-0 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-medium text-zinc-200">正式包内容预览</h2>
              <span className="text-[10px] px-2 py-0.5 bg-zinc-800 text-zinc-500 rounded">profile: {exportProfile}</span>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
              {sections.map(sec => {
                const SecIcon = sec.icon;
                return (
                  <div key={sec.key} className={`p-3 rounded border flex items-start gap-2.5 ${sectionStatusColor[sec.status]}`}>
                    <SecIcon className="w-4 h-4 shrink-0 mt-0.5" />
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-medium">{sec.label}</div>
                      <div className={`text-[10px] mt-0.5 ${sec.status === 'ready' ? 'text-green-400' : sec.status === 'review_pending' ? 'text-orange-400' : 'text-red-400'}`}>
                        {sectionStatusLabel[sec.status]}
                      </div>
                      {sec.count && (
                        <div className="text-[10px] text-zinc-500 mt-0.5 truncate">{sec.count}</div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 导出结果反馈 */}
          {lastExport && (
            <div className={`rounded-lg p-4 border shrink-0 ${
              lastExport.ok ? 'bg-green-950/20 border-green-900/30' : 'bg-red-950/20 border-red-900/30'
            }`}>
              <div className="flex items-center gap-2 text-sm font-medium">
                {lastExport.ok ? <CheckCircle2 className="w-4 h-4 text-green-400" /> : <XCircle className="w-4 h-4 text-red-400" />}
                <span className={lastExport.ok ? 'text-green-400' : 'text-red-400'}>
                  {lastExport.type === 'draft' ? '草案包' : '正式包'} {lastExport.ok ? '导出成功' : '导出失败'}
                </span>
              </div>
              <p className="text-xs text-zinc-400 mt-1">{lastExport.msg}</p>
            </div>
          )}

          {/* 当前资产总览 */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-5 shrink-0">
            <h2 className="text-sm font-medium text-zinc-200 mb-3">当前项目资产</h2>
            <div className="grid grid-cols-3 md:grid-cols-6 gap-2">
              {[
                { label: '角色总数', value: characters.length, sub: `${confirmedChars} 已确认` },
                { label: '分场总数', value: scenes.length, sub: `${confirmedScenes} 已确认` },
                { label: '镜头总数', value: shots.length, sub: `${confirmedShots} 已确认` },
                { label: '待复核角色', value: reviewPendingChars, sub: '' },
                { label: '待复核分场', value: reviewPendingScenes, sub: '' },
                { label: '待复核镜头', value: reviewPendingShots, sub: '' },
              ].map(item => (
                <div key={item.label} className="p-2.5 bg-zinc-950 rounded border border-zinc-800/50 text-center">
                  <div className="text-xl font-bold text-blue-400">{item.value}</div>
                  <div className="text-[10px] text-zinc-500 mt-0.5">{item.label}</div>
                  {item.sub && <div className="text-[10px] text-green-500">{item.sub}</div>}
                </div>
              ))}
            </div>
          </div>

          {/* 导出记录 */}
          {exports.length > 0 && (
            <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-5 shrink-0">
              <div className="flex items-center gap-2 mb-3">
                <History className="w-4 h-4 text-zinc-400" />
                <h2 className="text-sm font-medium text-zinc-200">最近导出记录</h2>
              </div>
              <div className="space-y-2">
                {exports.slice(0, 8).map(exp => (
                  <div key={exp.id} className={`flex items-center justify-between p-3 rounded border ${
                    exp.status === 'success' ? 'bg-green-950/10 border-green-900/20' :
                    exp.status === 'blocked' ? 'bg-red-950/10 border-red-900/20' :
                    'bg-zinc-950 border-zinc-800/50'
                  }`}>
                    <div className="flex items-center gap-3">
                      <span className={`text-xs font-medium ${
                        exp.type === 'final' ? 'text-green-400' : 'text-zinc-400'
                      }`}>
                        {exp.type === 'draft' ? '草案包' : '正式包'}
                      </span>
                      <span className={`text-[10px] ${
                        exp.status === 'success' ? 'text-green-500' :
                        exp.status === 'blocked' ? 'text-red-500' : 'text-zinc-500'
                      }`}>
                        {exp.status === 'success' ? '成功' : exp.status === 'blocked' ? '阻断' : exp.status}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 text-[10px] text-zinc-600">
                      <span className="font-mono">{exp.exportVersion}</span>
                      <span>{new Date(exp.exportedAt).toLocaleString()}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* ── 右栏：交付完整度/阻断/下一步 (26%) ─────────── */}
        <div className="w-64 shrink-0 space-y-3 overflow-y-auto custom-scrollbar">
          {/* 交付完整度卡 */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-3 space-y-2.5">
            <h3 className="text-xs font-medium text-zinc-300">交付完整度</h3>
            <div className="space-y-1.5">
              {[
                { label: '已确认章节', value: `${confirmedChars + confirmedScenes + confirmedShots} / ${characters.length + scenes.length + shots.length}`, color: confirmedChars + confirmedScenes + confirmedShots === characters.length + scenes.length + shots.length ? 'text-green-400' : 'text-orange-400' },
                { label: '未解决风险', value: String(unresolvedRisks), color: unresolvedRisks === 0 ? 'text-green-400' : 'text-red-400' },
                { label: '导出 Profile', value: exportProfile, color: 'text-zinc-400' },
                { label: '连续性状态', value: riskLevel, color: riskLevel === 'pass' ? 'text-green-400' : riskLevel === 'block' ? 'text-red-400' : 'text-orange-400' },
              ].map(({ label, value, color }) => (
                <div key={label} className="flex items-center justify-between">
                  <span className="text-[11px] text-zinc-500">{label}</span>
                  <span className={`text-xs font-medium ${color}`}>{value}</span>
                </div>
              ))}
            </div>
          </div>

          {/* 阻断原因卡（V3） */}
          {blockReasons.length > 0 && selectedType === 'final' && (
            <div className="bg-red-950/20 border border-red-900/50 rounded-lg p-3 space-y-2">
              <div className="flex items-center gap-2 text-xs font-medium text-red-400">
                <Lock className="w-3.5 h-3.5" />
                正式包阻断原因
              </div>
              <div className="space-y-1">
                {blockReasons.map((reason, i) => (
                  <div key={i} className="text-[11px] text-red-400/80 flex items-start gap-1">
                    <span className="text-red-500 shrink-0 mt-0.5">•</span>
                    <span>{reason}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 导出按钮 */}
          <div className="flex flex-col gap-2">
            <button
              onClick={() => handleExport('draft')}
              disabled={exporting}
              className="w-full px-4 py-3 rounded-lg text-sm font-medium transition-colors flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-500 text-white shadow-lg shadow-blue-900/20 disabled:opacity-40"
            >
              {exporting && selectedType === 'draft' ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              {exporting && selectedType === 'draft' ? '导出中...' : '导出草案包'}
            </button>
            <button
              onClick={() => handleExport('final')}
              disabled={exporting || !canExportFinal}
              className={`w-full px-4 py-3 rounded-lg text-sm font-medium transition-colors flex items-center justify-center gap-2 ${
                canExportFinal
                  ? 'bg-green-600 hover:bg-green-500 text-white shadow-lg shadow-green-900/20'
                  : 'bg-zinc-800 text-zinc-500 cursor-not-allowed'
              }`}
            >
              {exporting && selectedType === 'final' ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <Package className="w-4 h-4" />
              )}
              {exporting && selectedType === 'final' ? '导出中...' : '导出正式包'}
            </button>
          </div>

          {/* 下一步动作卡 */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-3 space-y-2">
            <h3 className="text-xs font-medium text-zinc-300">下一步动作</h3>
            <div className="space-y-1.5">
              <button
                onClick={() => navigate('/continuity')}
                className="w-full px-3 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 border border-zinc-700 rounded-md text-xs transition-colors flex items-center justify-between"
              >
                <span>去连续性处理台</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => navigate('/shots')}
                className="w-full px-3 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 border border-zinc-700 rounded-md text-xs transition-colors flex items-center justify-between"
              >
                <span>去镜头页处理待复核</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => navigate('/story')}
                className="w-full px-3 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 border border-zinc-700 rounded-md text-xs transition-colors flex items-center justify-between"
              >
                <span>去故事页处理未确认</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => navigate('/characters')}
                className="w-full px-3 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 border border-zinc-700 rounded-md text-xs transition-colors flex items-center justify-between"
              >
                <span>去角色页</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* 连续性状态卡 */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-3 space-y-2">
            <h3 className="text-xs font-medium text-zinc-300">连续性状态</h3>
            <div className={`text-xs px-2 py-1.5 rounded border ${
              riskLevel === 'pass' ? 'bg-green-950/20 border-green-900/40 text-green-400' :
              riskLevel === 'watch' ? 'bg-yellow-950/20 border-yellow-900/40 text-yellow-400' :
              riskLevel === 'warning' ? 'bg-orange-950/20 border-orange-900/40 text-orange-400' :
              'bg-red-950/20 border-red-900/40 text-red-400'
            }`}>
              {riskLevel === 'pass' ? '✓ 各模块正常' :
               riskLevel === 'watch' ? '⚠ 轻微偏离' :
               riskLevel === 'warning' ? '⚠ 明显偏离' : '✗ 阻断性冲突'}
            </div>
            <button
              onClick={() => navigate('/continuity')}
              className="w-full px-3 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-md text-xs transition-colors"
            >
              前往连续性处理台
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
