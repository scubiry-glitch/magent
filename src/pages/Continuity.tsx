/**
 * Continuity 页面 — V3 规范完整重构
 *
 * 布局：左栏问题列表 (56%) | 右栏上下文 (26%)
 * 功能：
 * - Hero 状态区（riskLevel + summary + rebuildScope/priority + primaryRecommendedAction）
 * - 问题分组展示（角色一致性 / 分场版本偏差 / 镜头计划偏差 / 导出阻断项）
 * - 修复建议优先级（now / next / later）
 * - 右栏：检查元信息 + 动作卡 + 阻断提示卡
 */
import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppStore } from '../store';
import {
  History,
  AlertTriangle,
  CheckCircle2,
  ArrowRight,
  ShieldAlert,
  ListChecks,
  RefreshCw,
  Lock,
  Info,
  Zap,
  Users,
  Video,
  Rocket,
  BookText,
  Layers,
  FileArchive,
  FileText,
} from 'lucide-react';
import { RiskLevel } from '../types';

const riskConfig: Record<RiskLevel, { text: string; subtext: string; color: string; bgColor: string; borderColor: string; icon: typeof CheckCircle2 }> = {
  pass:    { text: '连续性通过',    subtext: '各模块状态正常，未检测到连续性问题',  color: 'text-green-400', bgColor: 'bg-green-950/20', borderColor: 'border-green-900/30', icon: CheckCircle2 },
  watch:   { text: '轻微偏离',     subtext: '存在未确认内容，建议推进确认',      color: 'text-yellow-400', bgColor: 'bg-yellow-950/20', borderColor: 'border-yellow-900/30', icon: AlertTriangle },
  warning: { text: '明显偏离',     subtext: '检测到需要关注的连续性偏离',       color: 'text-orange-400', bgColor: 'bg-orange-950/20', borderColor: 'border-orange-900/30', icon: ShieldAlert },
  block:   { text: '存在阻断',     subtext: '检测到阻断性连续性问题',            color: 'text-red-400',    bgColor: 'bg-red-950/20',    borderColor: 'border-red-900/30',    icon: ShieldAlert },
};

const issueTypeLabel: Record<string, string> = {
  character_consistency: '角色一致性',
  scene_version_deviation: '分场版本偏差',
  shot_plan_deviation: '镜头计划偏差',
  export_block: '导出阻断项',
};

const priorityLabel: Record<string, { text: string; color: string }> = {
  now:   { text: '立即处理', color: 'text-red-400 bg-red-950/20 border-red-900/30' },
  next:  { text: '下一步',   color: 'text-orange-400 bg-orange-950/20 border-orange-900/30' },
  later: { text: '后续处理', color: 'text-yellow-400 bg-yellow-950/20 border-yellow-900/30' },
};

export function Continuity() {
  const navigate = useNavigate();
  const {
    currentProject,
    currentProjectId,
    getCurrentContinuityChecks,
    getCurrentCharacters,
    getCurrentScenes,
    getCurrentShots,
    getCurrentEvents,
    runContinuityCheck,
    markIssueAcknowledged,
    latestContinuityRiskLevel,
  } = useAppStore();

  const latestCheck = getCurrentContinuityChecks()[0] ?? null;
  const riskLevel = latestContinuityRiskLevel() ?? 'pass';
  const events = getCurrentEvents().filter(e => e.impactLevel === 'high' || e.impactLevel === 'medium').slice(0, 10);
  const characters = getCurrentCharacters();
  const scenes = getCurrentScenes();
  const shots = getCurrentShots();

  const risk = riskConfig[riskLevel];
  const RiskIcon = risk.icon;

  const handleRunCheck = useCallback(() => {
    runContinuityCheck();
  }, [runContinuityCheck]);

  // 按 type 分组 issues
  const groupedIssues = latestCheck ? [
    { type: 'character_consistency', label: '角色一致性', icon: Users, issues: latestCheck.issues.filter(i => i.type === 'character_consistency') },
    { type: 'scene_version_deviation', label: '分场版本偏差', icon: FileText, issues: latestCheck.issues.filter(i => i.type === 'scene_version_deviation') },
    { type: 'shot_plan_deviation', label: '镜头计划偏差', icon: Video, issues: latestCheck.issues.filter(i => i.type === 'shot_plan_deviation') },
    { type: 'export_block', label: '导出阻断项', icon: ShieldAlert, issues: latestCheck.issues.filter(i => i.type === 'export_block') },
  ].filter(g => g.issues.length > 0) : [];

  // 修复建议优先级分组
  const repairActions = latestCheck?.minimalRepairActions ?? [];
  const nowActions = repairActions.filter(a => a.actionType === 'mark_review_pending');
  const nextActions = repairActions.filter(a => a.actionType === 'refresh_scene_shots');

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
            <History className="w-5 h-5 text-blue-500" />
            连续性与版本
          </h1>
          <p className="text-xs text-zinc-500 mt-1">这里不是提醒区，是冲突处理台。</p>
        </div>
        <div className="flex items-center gap-3">
          <div className={`px-3 py-1.5 rounded-full border flex items-center gap-2 text-sm font-medium ${risk.color} ${risk.bgColor} ${risk.borderColor}`}>
            <RiskIcon className="w-4 h-4" />
            {risk.text}
          </div>
          <button
            onClick={handleRunCheck}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-md text-sm font-medium transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
            重新检查
          </button>
        </div>
      </div>

      {/* Hero 状态区 */}
      <div className={`mt-4 rounded-lg border p-4 shrink-0 ${risk.bgColor} ${risk.borderColor}`}>
        <div className="flex items-start justify-between">
          <div className="flex items-start gap-3">
            <RiskIcon className={`w-6 h-6 ${risk.color} shrink-0 mt-0.5`} />
            <div>
              <h2 className={`text-base font-semibold ${risk.color}`}>{risk.text}</h2>
              <p className="text-xs text-zinc-400 mt-1">{latestCheck?.summary ?? risk.subtext}</p>
              {/* 受影响范围 */}
              {latestCheck && (
                <div className="flex flex-wrap gap-2 mt-2">
                  {latestCheck.affectedCharacterIds.length > 0 && (
                    <span className="text-[11px] px-2 py-0.5 bg-zinc-900/50 rounded border border-zinc-800 text-zinc-400">
                      {latestCheck.affectedCharacterIds.length} 角色受影响
                    </span>
                  )}
                  {latestCheck.affectedSceneIds.length > 0 && (
                    <span className="text-[11px] px-2 py-0.5 bg-zinc-900/50 rounded border border-zinc-800 text-zinc-400">
                      {latestCheck.affectedSceneIds.length} 分场受影响
                    </span>
                  )}
                  {latestCheck.affectedShotIds.length > 0 && (
                    <span className="text-[11px] px-2 py-0.5 bg-zinc-900/50 rounded border border-zinc-800 text-zinc-400">
                      {latestCheck.affectedShotIds.length} 镜头受影响
                    </span>
                  )}
                  {latestCheck.rebuildScope && latestCheck.rebuildScope.length > 0 && (
                    <span className="text-[11px] px-2 py-0.5 bg-zinc-900/50 rounded border border-zinc-800 text-zinc-400">
                      需重建：{latestCheck.rebuildScope.length} 项
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
          {latestCheck && (
            <div className="text-right shrink-0 ml-4 text-xs text-zinc-500">
              <div className="font-mono">{new Date(latestCheck.checkedAt).toLocaleString('zh-CN', { hour12: false })}</div>
              {latestCheck.triggerEventType && (
                <div className="mt-0.5 text-zinc-600">{latestCheck.triggerEventType.replace(/_/g, ' ')}</div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* V6: 修复策略 Hero（rebuildScope + rebuildPriority） */}
      {latestCheck && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-4 shrink-0">
          <div className="flex items-center gap-2 mb-3">
            <Zap className="w-4 h-4 text-blue-400" />
            <h3 className="text-xs font-medium text-zinc-300 uppercase tracking-wider">修复策略</h3>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="bg-zinc-950 rounded p-3">
              <div className="text-[10px] text-zinc-600 mb-1">重建范围</div>
              <div className="flex flex-wrap gap-1">
                {latestCheck.rebuildScope?.map(scope => (
                  <span key={scope} className="text-xs text-yellow-400 bg-yellow-950/20 px-1.5 py-0.5 rounded border border-yellow-900/30">
                    {scope}
                  </span>
                )) ?? <span className="text-xs text-zinc-500">无需重建</span>}
              </div>
            </div>
            <div className="bg-zinc-950 rounded p-3">
              <div className="text-[10px] text-zinc-600 mb-1">重建优先级</div>
              <div className="space-y-1">
                {latestCheck.rebuildPriority?.slice(0, 3).map((p, i) => (
                  <div key={i} className="text-[11px] text-zinc-300">{i + 1}. {p}</div>
                )) ?? <span className="text-xs text-zinc-500">—</span>}
              </div>
            </div>
            <div className="bg-zinc-950 rounded p-3">
              <div className="text-[10px] text-zinc-600 mb-1">当前规则版本</div>
              <div className="text-xs text-zinc-400">
                {latestCheck.comparedVersionRefs ? (
                  <span className="text-green-400">V6 规则（带比对依据）</span>
                ) : (
                  <span className="text-yellow-400">旧规则检查，建议重新检查</span>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* V6: 比对依据面板 */}
      {latestCheck && latestCheck.comparedVersionRefs && latestCheck.comparedVersionRefs.length > 0 && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-4 shrink-0">
          <div className="flex items-center gap-2 mb-3">
            <FileArchive className="w-4 h-4 text-zinc-500" />
            <h3 className="text-xs font-medium text-zinc-300 uppercase tracking-wider">比对依据</h3>
            <span className="text-[10px] text-zinc-600 ml-auto">系统不是凭空给结论</span>
          </div>
          <div className="space-y-1.5">
            {latestCheck.comparedVersionRefs.map((ref, i) => {
              const icons: Record<string, typeof Rocket> = {
                startup: Rocket,
                character: Users,
                scene: FileText,
                shot: Video,
              };
              const Icon = icons[ref.entityType] ?? FileArchive;
              return (
                <div key={i} className="flex items-center gap-2 px-3 py-2 bg-zinc-950 rounded border border-zinc-800/50">
                  <Icon className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                  <span className="text-[11px] text-zinc-400 w-16 shrink-0">{ref.entityType}</span>
                  <span className="text-[11px] text-zinc-300 flex-1">{ref.label}</span>
                  <span className="text-[10px] text-zinc-600 font-mono">{ref.versionId}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 旧规则兼容性提示 */}
      {latestCheck && !latestCheck.comparedVersionRefs && (
        <div className="bg-yellow-950/20 border border-yellow-900/30 rounded-lg p-3 flex items-start gap-2 shrink-0">
          <AlertTriangle className="w-4 h-4 text-yellow-400 shrink-0 mt-0.5" />
          <div>
            <div className="text-xs font-medium text-yellow-300">当前记录来自旧规则检查</div>
            <div className="text-[11px] text-yellow-400/70 mt-0.5">
              请重新运行连续性检查以获取 V6 规则下的修复建议、比对依据与最小修复路径。
            </div>
          </div>
        </div>
      )}

      {/* Block 阻断提示 */}
      {riskLevel === 'block' && (
        <div className="mt-3 bg-red-950/30 border border-red-900/50 rounded-lg p-4 flex items-start gap-3 shrink-0">
          <Lock className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
          <div>
            <h3 className="text-sm font-medium text-red-400">正式包导出已锁定</h3>
            <p className="text-xs text-red-400/80 mt-1">
              当前存在阻断级问题，正式包导出已锁定。先处理冲突，再谈交付。
            </p>
            <button
              onClick={() => navigate('/shots')}
              className="mt-2 px-3 py-1.5 bg-red-900/30 hover:bg-red-900/50 text-red-400 border border-red-900/50 rounded-md text-xs font-medium transition-colors flex items-center gap-1.5"
            >
              去处理问题 <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* 空态 */}
      {!latestCheck && (
        <div className="flex-1 flex flex-col items-center justify-center text-zinc-500 space-y-3 mt-8">
          <History className="w-12 h-12 opacity-20" />
          <div className="text-center">
            <p className="text-sm font-medium text-zinc-400">还没有连续性检查记录</p>
            <p className="text-xs text-zinc-600 mt-1">关键变更后会自动触发，你也可以手动重新检查。</p>
          </div>
          <button
            onClick={handleRunCheck}
            className="px-5 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-sm font-medium transition-colors"
          >
            立即检查
          </button>
        </div>
      )}

      {/* 有检查结果时的内容 */}
      {latestCheck && (
        <div className="flex-1 min-h-0 flex gap-5 mt-4 overflow-hidden">
          {/* 左栏：问题分组区 (56%) */}
          <div className="flex-1 flex flex-col gap-4 overflow-y-auto custom-scrollbar space-y-4">
            {/* 推荐动作优先路径 */}
            {latestCheck.primaryRecommendedAction && (
              <div className="bg-blue-950/20 border border-blue-900/40 rounded-lg p-4 shrink-0">
                <div className="flex items-start gap-2 mb-2">
                  <Zap className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-xs font-medium text-blue-300">最优先推荐动作</h3>
                    <p className="text-[11px] text-blue-300/70 mt-0.5">{latestCheck.primaryRecommendedAction.reason}</p>
                  </div>
                </div>
                <div className="flex items-center justify-between ml-6">
                  <span className="text-xs text-blue-400/70">目标：{latestCheck.primaryRecommendedAction.targetType} · {latestCheck.primaryRecommendedAction.estimatedImpact}</span>
                  <button
                    onClick={() => navigate(latestCheck.primaryRecommendedAction!.targetType === 'shot' ? '/shots' : '/characters')}
                    className="px-3 py-1 bg-blue-600 hover:bg-blue-500 text-white rounded text-xs font-medium transition-colors"
                  >
                    去处理
                  </button>
                </div>
              </div>
            )}

            {/* 分组问题列表 */}
            {groupedIssues.map(group => {
              const GroupIcon = group.icon;
              return (
                <div key={group.type} className="bg-zinc-900 border border-zinc-800 rounded-lg p-4 shrink-0">
                  <div className="flex items-center gap-2 mb-3">
                    <GroupIcon className="w-4 h-4 text-zinc-400" />
                    <h3 className="text-sm font-medium text-zinc-200">{group.label} ({group.issues.length})</h3>
                  </div>
                  <div className="space-y-2">
                    {group.issues.map(issue => {
                      const issueRisk = riskConfig[issue.riskLevel];
                      const IssueIcon = issueRisk.icon;
                      const priority = issue.repairPriority ? priorityLabel[issue.repairPriority] : null;
                      return (
                        <div key={issue.issueId} className="border border-zinc-800/50 rounded-md p-3 bg-zinc-950">
                          <div className="flex items-start gap-2.5">
                            <IssueIcon className={`w-4 h-4 shrink-0 mt-0.5 ${issueRisk.color}`} />
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between flex-wrap gap-1">
                                <span className={`text-sm font-medium ${issueRisk.color}`}>
                                  [{issue.riskLevel.toUpperCase()}]
                                </span>
                                {priority && (
                                  <span className={`text-[10px] px-1.5 py-0.5 rounded border ${priority.color}`}>
                                    {priority.text}
                                  </span>
                                )}
                                {issue.requiresDirectorReconfirm && (
                                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-orange-950/30 text-orange-400 border border-orange-900/50">
                                    需重新确认
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-zinc-400 mt-1 leading-relaxed">{issue.summary}</p>

                              {/* 受影响内容 */}
                              {(issue.affectedCharacterIds.length > 0 || issue.affectedSceneIds.length > 0 || issue.affectedShotIds.length > 0) && (
                                <div className="flex flex-wrap gap-1.5 mt-2">
                                  {issue.affectedCharacterIds.slice(0, 3).map(id => (
                                    <span key={id} className="text-[10px] px-1.5 py-0.5 bg-zinc-800 rounded text-zinc-500">
                                      角色 {characters.find(c => c.id === id)?.name ?? id.slice(0, 6)}
                                    </span>
                                  ))}
                                  {issue.affectedSceneIds.slice(0, 3).map(id => (
                                    <span key={id} className="text-[10px] px-1.5 py-0.5 bg-zinc-800 rounded text-zinc-500">
                                      分场 {scenes.find(s => s.id === id)?.sceneNo ?? id.slice(0, 6)}
                                    </span>
                                  ))}
                                  {issue.affectedShotIds.slice(0, 3).map(id => (
                                    <span key={id} className="text-[10px] px-1.5 py-0.5 bg-zinc-800 rounded text-zinc-500">
                                      镜头 {shots.find(s => s.id === id)?.shotNo ?? id.slice(0, 6)}
                                    </span>
                                  ))}
                                </div>
                              )}

                              {/* 推荐动作 */}
                              {issue.recommendedActions.length > 0 && (
                                <div className="flex flex-wrap gap-1.5 mt-2">
                                  {issue.recommendedActions.map((action, i) => (
                                    <span key={i} className="text-[11px] px-2 py-0.5 bg-blue-950/20 border border-blue-900/30 text-blue-400 rounded">
                                      → {action}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {/* 右栏 (26%) */}
          <div className="w-64 shrink-0 space-y-3 overflow-y-auto custom-scrollbar">
            {/* 检查元信息卡 */}
            {latestCheck && (
              <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-3 space-y-2">
                <h3 className="text-xs font-medium text-zinc-300">检查元信息</h3>
                <div className="space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-[11px] text-zinc-500">检查时间</span>
                    <span className="text-[11px] text-zinc-400 font-mono">{new Date(latestCheck.checkedAt).toLocaleString('zh-CN', { hour12: false }).slice(-8)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[11px] text-zinc-500">触发来源</span>
                    <span className="text-[11px] text-zinc-400">{latestCheck.triggerEventType?.replace(/_/g, ' ') ?? '—'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[11px] text-zinc-500">问题数量</span>
                    <span className="text-[11px] text-zinc-400">{latestCheck.issues.length}</span>
                  </div>
                  {latestCheck.whitelistSyncFields.length > 0 && (
                    <div className="pt-1.5 border-t border-zinc-800/50">
                      <div className="text-[10px] text-zinc-600 mb-1">白名单同步字段</div>
                      <div className="flex flex-wrap gap-1">
                        {latestCheck.whitelistSyncFields.slice(0, 8).map(f => (
                          <span key={f} className="text-[10px] px-1 py-0.5 bg-zinc-800 rounded text-zinc-500">{f}</span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* 动作卡 */}
            <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-3 space-y-2">
              <h3 className="text-xs font-medium text-zinc-300">操作</h3>
              <div className="space-y-1.5">
                <button
                  onClick={handleRunCheck}
                  className="w-full px-3 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-md text-xs transition-colors flex items-center justify-between"
                >
                  <span>重新检查</span>
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => navigate('/shots')}
                  className="w-full px-3 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-md text-xs transition-colors flex items-center justify-between"
                >
                  <span>去镜头页</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => navigate('/characters')}
                  className="w-full px-3 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-md text-xs transition-colors flex items-center justify-between"
                >
                  <span>去角色页</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* 阻断提示卡 */}
            {riskLevel === 'block' && (
              <div className="bg-red-950/20 border border-red-900/50 rounded-lg p-3 space-y-2">
                <div className="flex items-center gap-2 text-xs font-medium text-red-400">
                  <Lock className="w-3.5 h-3.5" />
                  阻断提示
                </div>
                <p className="text-[11px] text-red-400/70 leading-relaxed">
                  当前存在阻断级问题，正式包导出已锁定。先处理冲突，再谈交付。
                </p>
                <button
                  onClick={() => navigate('/shots')}
                  className="w-full px-3 py-2 bg-red-900/30 hover:bg-red-900/50 text-red-400 border border-red-900/50 rounded-md text-xs font-medium transition-colors"
                >
                  去处理问题
                </button>
              </div>
            )}

            {/* 修复建议（优先级） */}
            {repairActions.length > 0 && (
              <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-3 space-y-2">
                <h3 className="text-xs font-medium text-zinc-300">修复建议</h3>
                <div className="space-y-1.5">
                  {repairActions.slice(0, 4).map((action, i) => (
                    <button
                      key={i}
                      onClick={() => navigate(action.targetType === 'shot' ? '/shots' : '/characters')}
                      className="w-full text-left px-2.5 py-2 bg-blue-950/20 hover:bg-blue-950/30 text-blue-400 border border-blue-900/30 rounded-md text-[11px] transition-colors flex items-center justify-between"
                    >
                      <span className="truncate flex-1">{action.reason}</span>
                      <ArrowRight className="w-3 h-3 shrink-0 ml-1" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* 高影响事件 */}
            {events.length > 0 && (
              <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-3 space-y-2">
                <h3 className="text-xs font-medium text-zinc-300">最近事件 ({events.length})</h3>
                <div className="space-y-1.5">
                  {events.slice(0, 5).map(event => (
                    <div key={event.eventId} className="p-2 bg-zinc-950 rounded border border-zinc-800/50">
                      <div className="flex items-start justify-between">
                        <span className={`text-[11px] font-medium ${event.impactLevel === 'high' ? 'text-orange-400' : 'text-zinc-400'}`}>
                          {event.eventType.replace(/_/g, ' ')}
                        </span>
                        <span className="text-[10px] text-zinc-600 shrink-0 ml-1">
                          {new Date(event.triggeredAt).toLocaleDateString()}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
