/**
 * AgentBar 组件 — 适配 V0.2 Store
 *
 * 核心变化：
 * - getEffectiveAgentConfig 来自新 store
 * - 读取真实 currentProject
 * - 推进模式主责 Agent 动态判断
 */
import { useAppStore } from '../../store';
import { Settings, Check, ChevronDown, MessageSquare, AlertTriangle, ArrowRight } from 'lucide-react';
import { cn } from '../../lib/utils';
import { useNavigate, useLocation } from 'react-router-dom';
import { AgentId, AgentOutput } from '../../types';

export function AgentBar() {
  const { currentProject, currentProjectId, getEffectiveAgentConfig } = useAppStore();
  const navigate = useNavigate();
  const location = useLocation();

  const agentOrder: AgentId[] = ['producer', 'director', 'writer_a', 'writer_b', 'cinematographer', 'continuity'];

  // 动态判断当前主责 Agent
  const getPrimaryAgent = (): AgentId => {
    const path = location.pathname;
    if (path === '/' || path === '/startup') return 'producer';
    if (path.startsWith('/characters')) return 'writer_a';
    if (path.startsWith('/story')) return 'writer_b';
    if (path.startsWith('/shots')) return 'cinematographer';
    if (path.startsWith('/continuity')) return 'continuity';
    if (path.startsWith('/delivery')) return 'producer';
    return 'producer';
  };

  const primaryAgent = getPrimaryAgent();

  // 推进模式：只显示 导演 + 当前主责 + 连续性监督
  const visibleAgents = currentProject?.mode === 'advance'
    ? agentOrder.filter(id => id === 'director' || id === 'continuity' || id === primaryAgent)
    : agentOrder;

  // 默认输出
  const getDefaultOutput = (id: AgentId, isPrimary: boolean): AgentOutput | null => {
    const effective = getEffectiveAgentConfig(id);
    if (id === 'director') {
      return {
        agentId: 'director',
        agentName: '导演',
        projectId: currentProjectId ?? '',
        projectName: currentProject?.name ?? '',
        pageContext: 'ai_boot_result',
        mode: currentProject?.mode ?? 'advance',
        targetId: 'global',
        status: '待确认',
        currentJudgment: currentProject
          ? '当前项目处于初期设定阶段，核心概念已确立。'
          : '暂无当前项目',
        mainSuggestion: currentProject
          ? '建议优先完成主角的视觉设定，以锚定后续分场和镜头的基调。'
          : '请先创建或切换到项目',
        riskAlert: currentProject && !currentProject.style ? ['项目风格未设定，可能影响镜头语言统一'] : [],
        recommendedActions: currentProject ? [
          { actionId: '1', label: '进入角色设定', actionType: 'jump_to_page', targetPage: '/characters', priority: 'high' }
        ] : [],
        payload: {},
        meta: {},
      };
    }
    if (id === 'continuity') {
      return {
        agentId: 'continuity',
        agentName: '连续性监督',
        projectId: currentProjectId ?? '',
        projectName: currentProject?.name ?? '',
        pageContext: 'global',
        mode: currentProject?.mode ?? 'advance',
        targetId: 'global',
        status: currentProject ? '监控中' : '未启动',
        currentJudgment: currentProject
          ? '各模块状态正常，未检测到重大连续性偏离。'
          : '无当前项目，无法分析',
        mainSuggestion: currentProject
          ? '继续推进当前主责任务，将在后台持续监控一致性。'
          : '请先创建或切换到项目',
        riskAlert: [],
        recommendedActions: currentProject ? [] : [],
        payload: {},
        meta: {},
      };
    }
    if (isPrimary && currentProject) {
      return {
        agentId: id,
        agentName: effective.name,
        projectId: currentProjectId ?? '',
        projectName: currentProject.name,
        pageContext: 'current_page',
        mode: currentProject.mode,
        targetId: 'current_focus',
        status: '待命',
        currentJudgment: '已接收当前页面上下文，准备执行专属任务。',
        mainSuggestion: '请点击下方推荐动作或直接输入您的具体要求。',
        riskAlert: [],
        recommendedActions: [],
        payload: {},
        meta: {},
      };
    }
    return null;
  };

  return (
    <div className="w-80 border-l border-zinc-800 bg-zinc-950 h-[calc(100vh-3.5rem)] overflow-y-auto flex flex-col">
      <div className="p-4 border-b border-zinc-800 bg-zinc-900/90 backdrop-blur-sm sticky top-0 z-10 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-zinc-200">Agent 协作栏</h2>
        <span className={cn(
          "text-xs px-2 py-1 rounded border",
          currentProject?.mode === 'advance' ? "bg-blue-900/20 text-blue-400 border-blue-900/50" : "bg-purple-900/20 text-purple-400 border-purple-900/50"
        )}>
          {currentProject?.mode === 'advance' ? '推进模式' : '讨论模式'}
        </span>
      </div>

      <div className="flex-1 p-4 space-y-5">
        {visibleAgents.map((id) => {
          const agent = getEffectiveAgentConfig(id);
          const isPrimary = id === primaryAgent;
          const displayOutput = getDefaultOutput(id, isPrimary);

          return (
            <div key={id} className={cn(
              "bg-zinc-900 border rounded-lg overflow-hidden flex flex-col transition-all duration-300",
              isPrimary ? "border-blue-500/40 shadow-[0_0_15px_rgba(59,130,246,0.05)]" : "border-zinc-800"
            )}>
              <div className="flex items-center justify-between p-3 border-b border-zinc-800 bg-zinc-800/20">
                <div className="flex items-center gap-2">
                  <span className={cn("font-medium text-sm", isPrimary ? "text-blue-400" : "text-zinc-200")}>
                    {agent.name}
                  </span>
                  {isPrimary && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-900/30 text-blue-400 border border-blue-900/50">
                      主责
                    </span>
                  )}
                </div>
                <button
                  onClick={() => navigate(`/agent-settings/${id}`)}
                  className="text-zinc-500 hover:text-zinc-300 transition-colors"
                  title="Agent 设置"
                >
                  <Settings className="w-4 h-4" />
                </button>
              </div>

              <div className="p-3 text-sm space-y-4">
                {displayOutput ? (
                  <>
                    {/* 当前判断 */}
                    <div>
                      <div className="text-[11px] text-zinc-500 mb-1.5 font-medium uppercase tracking-wider">当前判断</div>
                      <div className="text-zinc-300 leading-relaxed text-[13px] bg-zinc-950/50 p-2.5 rounded border border-zinc-800/50">
                        {displayOutput.currentJudgment}
                      </div>
                    </div>

                    {/* 主建议 */}
                    <div>
                      <div className="text-[11px] text-zinc-500 mb-1.5 font-medium uppercase tracking-wider">主建议</div>
                      <div className="text-zinc-200 font-medium text-[13px] leading-relaxed">
                        {displayOutput.mainSuggestion}
                      </div>
                    </div>

                    {/* 风险提示 */}
                    {displayOutput.riskAlert && displayOutput.riskAlert.length > 0 && (
                      <div>
                        <div className="text-[11px] text-orange-500/80 mb-1.5 font-medium uppercase tracking-wider flex items-center gap-1">
                          <AlertTriangle className="w-3 h-3" /> 风险提示
                        </div>
                        <ul className="list-disc list-inside text-orange-400/90 text-[13px] space-y-1 bg-orange-950/20 p-2.5 rounded border border-orange-900/30">
                          {displayOutput.riskAlert.map((tip, i) => (
                            <li key={i}>{tip}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* 推荐动作 */}
                    {displayOutput.recommendedActions && displayOutput.recommendedActions.length > 0 && (
                      <div>
                        <div className="text-[11px] text-zinc-500 mb-1.5 font-medium uppercase tracking-wider">推荐动作</div>
                        <div className="space-y-1.5">
                          {displayOutput.recommendedActions.map((action, i) => (
                            <button
                              key={i}
                              onClick={() => action.targetPage && navigate(action.targetPage)}
                              className="w-full flex items-center justify-between text-left text-[13px] bg-blue-900/10 hover:bg-blue-900/20 text-blue-300 px-3 py-2 rounded transition-colors border border-blue-900/30 group"
                            >
                              <span className="truncate pr-2">{action.label}</span>
                              <ArrowRight className="w-3 h-3 shrink-0 text-blue-500/50 group-hover:text-blue-400 transition-colors" />
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* 状态标签 & 按钮 */}
                    <div className="flex items-center justify-between pt-3 border-t border-zinc-800/80">
                      <span className="text-[11px] px-2 py-1 rounded bg-zinc-800 text-zinc-400 border border-zinc-700/50">
                        {displayOutput.status}
                      </span>
                      <div className="flex gap-1.5">
                        <button className="flex items-center gap-1 text-[11px] bg-zinc-800 hover:bg-zinc-700 text-zinc-300 px-2 py-1.5 rounded transition-colors">
                          <Check className="w-3 h-3" /> 采纳
                        </button>
                        <button className="flex items-center gap-1 text-[11px] bg-zinc-800 hover:bg-zinc-700 text-zinc-300 px-2 py-1.5 rounded transition-colors">
                          <MessageSquare className="w-3 h-3" /> 讨论
                        </button>
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="text-zinc-500 text-center py-6 text-xs italic bg-zinc-950/30 rounded border border-zinc-800/30 dashed text-center">
                    {id === 'continuity' ? '监控中...' : '等待输入...'}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
