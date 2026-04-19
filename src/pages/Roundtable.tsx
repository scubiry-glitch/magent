/**
 * Roundtable 页面 — V5 规范
 *
 * 定位：按需进入的争议处理页，围绕单一 target 展开结构化讨论
 *
 * 布局：左栏(议题与上下文) + 中栏(结构化发言流) + 右栏(结论与导演决策)
 *
 * 页面状态：draft / ready / running / awaiting_director_decision / resolved / deferred / failed
 */
import { useState, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAppStore } from '../store';
import { AgentId, RoundtableTargetType, RoundtableTriggerReason } from '../types';
import {
  MessageSquare,
  Play,
  CheckCircle2,
  AlertCircle,
  ChevronRight,
  X,
  Plus,
  Minus,
  Clock,
  Zap,
  ArrowRight,
  RefreshCw,
  Info,
  Users,
  BookOpen,
  Video,
  FileText,
  Package,
  Shield,
} from 'lucide-react';

// ── 常量 ─────────────────────────────────────────────────────

const AGENT_ITEMS: Array<{ id: AgentId; name: string; duty: string; icon: typeof Users }> = [
  { id: 'producer', name: 'Producer', duty: '制片人 — 推进判断', icon: Zap },
  { id: 'director', name: 'Director', duty: '导演 — 风格统一', icon: Shield },
  { id: 'writer_a', name: 'Writer A', duty: '编剧A — 骨架搭建', icon: FileText },
  { id: 'writer_b', name: 'Writer B', duty: '编剧B — 润色整理', icon: FileText },
  { id: 'cinematographer', name: 'Cinematographer', duty: '摄影 — 镜头语言', icon: Video },
  { id: 'continuity', name: 'Continuity', duty: '连续性 — 冲突检测', icon: BookOpen },
];

const TARGET_LABELS: Record<RoundtableTargetType, string> = {
  character: '角色',
  scene: '分场',
  shot_group: '镜头组',
  startup_version: '启动版本',
  project: '项目',
  export_decision: '导出决策',
};

const TRIGGER_LABELS: Record<RoundtableTriggerReason, string> = {
  continuity_block: '连续性阻断',
  direction_conflict: '方向争议',
  rewrite_decision: '重写决策',
  repair_decision: '修复决策',
  export_decision: '导出决策',
};

const STATUS_COLOR: Record<string, string> = {
  draft: 'bg-zinc-800 text-zinc-400',
  ready: 'bg-blue-900/30 text-blue-400',
  running: 'bg-yellow-900/30 text-yellow-400',
  awaiting_director_decision: 'bg-orange-900/30 text-orange-400',
  resolved: 'bg-green-900/30 text-green-400',
  deferred: 'bg-purple-900/30 text-purple-400',
  failed: 'bg-red-900/30 text-red-400',
};

const STATUS_LABEL: Record<string, string> = {
  draft: '草稿',
  ready: '就绪',
  running: '讨论中',
  awaiting_director_decision: '等待导演决策',
  resolved: '已解决',
  deferred: '已延期',
  failed: '失败',
};

const PRIORITY_COLOR: Record<string, string> = {
  high: 'text-red-400 bg-red-950/20 border-red-900/30',
  medium: 'text-yellow-400 bg-yellow-950/20 border-yellow-900/30',
  low: 'text-zinc-400 bg-zinc-800 border-zinc-700',
};

// ── 主页面 ────────────────────────────────────────────────────

export function Roundtable() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const {
    currentProject,
    currentProjectId,
    createDiscussion,
    runDiscussion,
    resolveDiscussion,
    roundtableDiscussions,
    roundtableMessages,
    roundtableConsensus,
    getCurrentCharacters,
    getCurrentScenes,
    getCurrentShots,
  } = useAppStore();

  const characters = getCurrentCharacters();
  const scenes = getCurrentScenes();
  const shots = getCurrentShots();

  // 从 URL 参数获取 context
  const initialTargetType = (searchParams.get('target') ?? 'project') as RoundtableTargetType;
  const initialTargetId = searchParams.get('targetId') ?? '';
  const initialTriggerReason = (searchParams.get('reason') ?? 'direction_conflict') as RoundtableTriggerReason;
  const initialSourcePage = searchParams.get('source') ?? '/cockpit';

  // 表单状态
  const [targetType, setTargetType] = useState<RoundtableTargetType>(initialTargetType);
  const [targetId, setTargetId] = useState(initialTargetId);
  const [triggerReason, setTriggerReason] = useState<RoundtableTriggerReason>(initialTriggerReason);
  const [customPromptNote, setCustomPromptNote] = useState('');
  const [selectedAgents, setSelectedAgents] = useState<AgentId[]>(['director', 'producer', 'continuity']);
  const [activeDiscussionId, setActiveDiscussionId] = useState<string | null>(null);

  const activeDiscussion = activeDiscussionId
    ? roundtableDiscussions.find(d => d.id === activeDiscussionId)
    : null;

  const activeMessages = activeDiscussionId
    ? roundtableMessages.filter(m => m.discussionId === activeDiscussionId)
    : [];

  const activeConsensus = activeDiscussionId
    ? roundtableConsensus.find(c => c.discussionId === activeDiscussionId)
    : null;

  // 上下文摘要
  const targetSummary = useMemo(() => {
    switch (targetType) {
      case 'character': {
        const char = characters.find(c => c.id === targetId);
        return char ? `角色：${char.name}` : '未选择角色';
      }
      case 'scene': {
        const scene = scenes.find(s => s.id === targetId);
        return scene ? `分场：${scene.title}` : '未选择分场';
      }
      case 'shot_group': {
        const shotCount = shots.filter(s => s.sceneId === targetId).length;
        return `镜头组：${shotCount} 个镜头`;
      }
      case 'project':
        return `项目：${currentProject?.name ?? '—'}`;
      case 'export_decision':
        return '导出决策';
      case 'startup_version':
        return '启动版本';
      default:
        return targetType;
    }
  }, [targetType, targetId, characters, scenes, shots, currentProject]);

  const toggleAgent = (agentId: AgentId) => {
    setSelectedAgents(prev =>
      prev.includes(agentId)
        ? prev.filter(a => a !== agentId)
        : [...prev, agentId]
    );
  };

  const handleCreateDiscussion = () => {
    if (!currentProjectId || selectedAgents.length === 0) return;
    const discussion = createDiscussion({
      topicType: '结构化讨论',
      targetType,
      targetId,
      triggerReason,
      sourcePage: initialSourcePage,
      selectedAgents,
      customPromptNote: customPromptNote || undefined,
    });
    setActiveDiscussionId(discussion.id);
  };

  const handleRunDiscussion = () => {
    if (!activeDiscussionId) return;
    runDiscussion(activeDiscussionId);
  };

  const handleResolve = (decision: 'accept_primary' | 'accept_alternative' | 'defer' | 'close') => {
    if (!activeDiscussionId) return;
    resolveDiscussion(activeDiscussionId, decision);
  };

  if (!currentProjectId) {
    return (
      <div className="p-5 max-w-[1200px] mx-auto h-[calc(100vh-3.5rem)] flex items-center justify-center">
        <div className="text-center space-y-4">
          <MessageSquare className="w-16 h-16 text-zinc-600 mx-auto" />
          <h2 className="text-xl font-semibold text-zinc-300">无项目上下文</h2>
          <p className="text-sm text-zinc-500">请先选择一个项目后再进入圆桌讨论。</p>
          <button onClick={() => navigate('/')} className="px-6 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-sm font-medium transition-colors">
            返回项目列表
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="p-5 max-w-[1400px] mx-auto h-[calc(100vh-3.5rem)] flex flex-col">
      {/* Header */}
      <div className="border-b border-zinc-800 pb-3 shrink-0">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-semibold text-zinc-100 flex items-center gap-2.5">
              <MessageSquare className="w-5 h-5 text-blue-500" />
              圆桌讨论
            </h1>
            <div className="flex items-center gap-3 mt-1 text-xs text-zinc-500">
              <span className="text-purple-400">{currentProject?.name ?? '—'}</span>
              <span>·</span>
              <span className="text-zinc-400">围绕单一目标展开结构化讨论</span>
            </div>
          </div>
          {activeDiscussion && (
            <div className="flex items-center gap-2">
              <span className={`text-xs px-2.5 py-1 rounded border font-medium ${STATUS_COLOR[activeDiscussion.status]}`}>
                {STATUS_LABEL[activeDiscussion.status] ?? activeDiscussion.status}
              </span>
              <button
                onClick={() => setActiveDiscussionId(null)}
                className="px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded border border-zinc-700 text-xs transition-colors"
              >
                新建讨论
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 内容区 */}
      <div className="flex-1 min-h-0 mt-4 flex gap-5 overflow-hidden">
        {/* ── 左栏：议题与上下文 ─────────────────── */}
        <div className="w-64 shrink-0 space-y-3 overflow-y-auto custom-scrollbar pr-1">
          {/* RoundtableTopicHeader */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-4 space-y-3">
            <div className="text-[10px] text-zinc-600 uppercase tracking-wider">讨论议题</div>
            {activeDiscussion ? (
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <span className={`text-xs px-2 py-0.5 rounded border font-medium ${STATUS_COLOR[activeDiscussion.status]}`}>
                    {STATUS_LABEL[activeDiscussion.status]}
                  </span>
                </div>
                <div className="text-xs text-zinc-500">
                  目标类型：{TARGET_LABELS[activeDiscussion.targetType] ?? activeDiscussion.targetType}
                </div>
                <div className="text-xs text-zinc-500">
                  触发原因：{TRIGGER_LABELS[activeDiscussion.triggerReason] ?? activeDiscussion.triggerReason}
                </div>
                <div className="text-xs text-zinc-500">
                  来源：{activeDiscussion.sourcePage}
                </div>
                <div className="text-xs text-zinc-600">
                  参与 Agent：{activeDiscussion.selectedAgents.map(a => AGENT_ITEMS.find(x => x.id === a)?.name).join(', ')}
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <label className="text-xs text-zinc-500">目标类型</label>
                  <select
                    value={targetType}
                    onChange={e => setTargetType(e.target.value as RoundtableTargetType)}
                    className="w-full bg-zinc-950 border border-zinc-700 rounded px-2 py-1.5 text-sm text-zinc-200 focus:outline-none focus:border-blue-500"
                  >
                    {Object.entries(TARGET_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>{v}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs text-zinc-500">触发原因</label>
                  <select
                    value={triggerReason}
                    onChange={e => setTriggerReason(e.target.value as RoundtableTriggerReason)}
                    className="w-full bg-zinc-950 border border-zinc-700 rounded px-2 py-1.5 text-sm text-zinc-200 focus:outline-none focus:border-blue-500"
                  >
                    {Object.entries(TRIGGER_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>{v}</option>
                    ))}
                  </select>
                </div>
              </div>
            )}
          </div>

          {/* 目标对象摘要 */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-4 space-y-2">
            <div className="text-[10px] text-zinc-600 uppercase tracking-wider">目标对象</div>
            {activeDiscussion ? (
              <div className="text-sm text-zinc-200">{targetSummary}</div>
            ) : (
              <div className="space-y-1.5">
                {targetType === 'character' && (
                  <select
                    value={targetId}
                    onChange={e => setTargetId(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-700 rounded px-2 py-1.5 text-sm text-zinc-200 focus:outline-none focus:border-blue-500"
                  >
                    <option value="">选择角色</option>
                    {characters.map(c => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                )}
                {targetType === 'scene' && (
                  <select
                    value={targetId}
                    onChange={e => setTargetId(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-700 rounded px-2 py-1.5 text-sm text-zinc-200 focus:outline-none focus:border-blue-500"
                  >
                    <option value="">选择分场</option>
                    {scenes.map(s => (
                      <option key={s.id} value={s.id}>{s.title}</option>
                    ))}
                  </select>
                )}
                {['shot_group', 'project', 'export_decision', 'startup_version'].includes(targetType) && (
                  <div className="text-xs text-zinc-500 py-1">{targetSummary}</div>
                )}
              </div>
            )}
          </div>

          {/* 上下文摘要卡 */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-4 space-y-2">
            <div className="text-[10px] text-zinc-600 uppercase tracking-wider">上下文摘要</div>
            <div className="space-y-1.5 text-xs text-zinc-400">
              <div>角色：{characters.length} 个</div>
              <div>分场：{scenes.length} 个</div>
              <div>镜头：{shots.length} 个</div>
            </div>
          </div>

          {/* 自定义讨论说明 */}
          {!activeDiscussion && (
            <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-4 space-y-2">
              <div className="text-[10px] text-zinc-600 uppercase tracking-wider">自定义讨论说明（可选）</div>
              <textarea
                value={customPromptNote}
                onChange={e => setCustomPromptNote(e.target.value.slice(0, 300))}
                placeholder="补充讨论背景或方向指引（200~300字）..."
                className="w-full bg-zinc-950 border border-zinc-700 rounded px-2 py-1.5 text-xs text-zinc-200 focus:outline-none focus:border-blue-500 resize-none h-20"
              />
              <div className="text-[10px] text-zinc-600 text-right">{customPromptNote.length}/300</div>
            </div>
          )}

          {/* 讨论记录列表 */}
          {roundtableDiscussions.length > 0 && (
            <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-4 space-y-2">
              <div className="text-[10px] text-zinc-600 uppercase tracking-wider">历史讨论</div>
              <div className="space-y-1">
                {roundtableDiscussions.slice(0, 5).map(d => (
                  <button
                    key={d.id}
                    onClick={() => setActiveDiscussionId(d.id)}
                    className={`w-full text-left px-2 py-1.5 rounded text-xs transition-colors ${
                      activeDiscussionId === d.id ? 'bg-zinc-800 text-zinc-100' : 'text-zinc-400 hover:bg-zinc-800/50'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span>{TARGET_LABELS[d.targetType] ?? d.targetType}</span>
                      <span className={`text-[10px] px-1 rounded ${STATUS_COLOR[d.status]}`}>
                        {STATUS_LABEL[d.status]}
                      </span>
                    </div>
                    <div className="text-[10px] text-zinc-600 mt-0.5">
                      {new Date(d.createdAt).toLocaleDateString()}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* ── 中栏：结构化发言流 ─────────────────── */}
        <div className="flex-1 min-w-0 overflow-y-auto custom-scrollbar space-y-3">
          {!activeDiscussion ? (
            // 新建讨论状态
            <div className="space-y-4">
              <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-5 space-y-4">
                <div className="flex items-center gap-2">
                  <Info className="w-4 h-4 text-blue-400" />
                  <h3 className="text-sm font-medium text-zinc-200">发起新讨论</h3>
                </div>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  选择参与的 Agent 后，系统将让各 Agent 针对当前目标给出结构化意见。
                  讨论结果不能直接改写项目事实，导演拍板后才能决定后续处理方式。
                </p>

                {/* Agent 选择 */}
                <div className="space-y-2">
                  <div className="text-xs text-zinc-500">选择参与 Agent（至少选择 1 个）</div>
                  <div className="grid grid-cols-2 gap-2">
                    {AGENT_ITEMS.map(({ id, name, duty, icon: Icon }) => {
                      const selected = selectedAgents.includes(id);
                      return (
                        <button
                          key={id}
                          onClick={() => toggleAgent(id)}
                          className={`flex items-center gap-2 px-3 py-2 rounded border text-xs transition-colors ${
                            selected
                              ? 'bg-blue-900/20 border-blue-500/50 text-blue-300'
                              : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:border-zinc-700'
                          }`}
                        >
                          {selected ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                          ) : (
                            <div className="w-3.5 h-3.5 border border-zinc-700 rounded shrink-0" />
                          )}
                          <div className="text-left">
                            <div className="font-medium">{name}</div>
                            <div className="text-[10px] text-zinc-500">{duty}</div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  onClick={handleCreateDiscussion}
                  disabled={selectedAgents.length === 0}
                  className="w-full px-4 py-2.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white rounded-lg text-sm font-medium transition-colors flex items-center justify-center gap-2"
                >
                  <Plus className="w-4 h-4" />
                  创建讨论
                </button>
              </div>
            </div>
          ) : activeDiscussion.status === 'draft' ? (
            // draft → 确认 Agent 后运行
            <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-yellow-400" />
                  <h3 className="text-sm font-medium text-zinc-200">准备运行讨论</h3>
                </div>
                <span className={`text-xs px-2 py-0.5 rounded border ${STATUS_COLOR.draft}`}>草稿</span>
              </div>
              <div className="text-xs text-zinc-400">
                参与 Agent：{activeDiscussion.selectedAgents.map(a => AGENT_ITEMS.find(x => x.id === a)?.name).join(', ')}
              </div>
              {activeDiscussion.customPromptNote && (
                <div className="text-xs text-zinc-500 bg-zinc-950 rounded p-2">
                  讨论说明：{activeDiscussion.customPromptNote}
                </div>
              )}
              <div className="flex items-center gap-2">
                <button
                  onClick={handleRunDiscussion}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-sm font-medium transition-colors flex items-center gap-2"
                >
                  <Play className="w-4 h-4" />
                  运行讨论
                </button>
                <button
                  onClick={() => setActiveDiscussionId(null)}
                  className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-lg text-sm transition-colors"
                >
                  取消
                </button>
              </div>
            </div>
          ) : activeDiscussion.status === 'running' ? (
            // running → 模拟中
            <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-5 text-center space-y-3">
              <div className="flex items-center justify-center gap-2">
                <div className="w-4 h-4 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
                <span className="text-sm text-zinc-300">Agent 正在生成意见...</span>
              </div>
              <p className="text-xs text-zinc-500">所选 Agent 正在对目标进行分析，请稍候。</p>
            </div>
          ) : (
            // 有消息 → 展示发言流
            <div className="space-y-3">
              <div className="text-xs text-zinc-500 px-1">
                {activeMessages.length} 条 Agent 意见
              </div>
              {activeMessages.map((msg, idx) => {
                const agent = AGENT_ITEMS.find(a => a.id === msg.agent);
                const Icon = agent?.icon ?? Users;
                return (
                  <div key={msg.id} className="bg-zinc-900 border border-zinc-800 rounded-lg p-4 space-y-2">
                    <div className="flex items-center gap-2 mb-1">
                      <div className="p-1.5 bg-zinc-800 rounded">
                        <Icon className="w-3.5 h-3.5 text-zinc-400" />
                      </div>
                      <div className="flex-1">
                        <div className="text-sm font-medium text-zinc-200">{agent?.name ?? msg.agent}</div>
                        <div className="text-[10px] text-zinc-500">{agent?.duty}</div>
                      </div>
                      <span className={`text-[10px] px-1.5 py-0.5 rounded border font-medium ${PRIORITY_COLOR[msg.priority]}`}>
                        {msg.priority === 'high' ? '高优先级' : msg.priority === 'medium' ? '中' : '低'}
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      <div className="flex items-start gap-2">
                        <span className="text-[10px] text-zinc-600 w-8 shrink-0">立场</span>
                        <span className="text-xs text-zinc-300">{msg.stance}</span>
                      </div>
                      <div className="flex items-start gap-2">
                        <span className="text-[10px] text-zinc-600 w-8 shrink-0">理由</span>
                        <span className="text-xs text-zinc-400">{msg.reason}</span>
                      </div>
                      <div className="flex items-start gap-2">
                        <span className="text-[10px] text-zinc-600 w-8 shrink-0">建议</span>
                        <span className="text-xs text-blue-300">{msg.recommendedAction}</span>
                      </div>
                      {msg.riskNote && (
                        <div className="flex items-start gap-2">
                          <span className="text-[10px] text-zinc-600 w-8 shrink-0">风险</span>
                          <span className={`text-xs ${
                            msg.riskNote === 'pass' ? 'text-green-400' :
                            msg.riskNote === 'warning' ? 'text-yellow-400' :
                            msg.riskNote === 'block' ? 'text-red-400' :
                            'text-zinc-400'
                          }`}>{msg.riskNote}</span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* ── 右栏：结论与导演决策 ───────────────── */}
        <div className="w-64 shrink-0 space-y-3 overflow-y-auto custom-scrollbar pr-1">
          {/* RoundtableConsensusCard */}
          {activeConsensus ? (
            <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-4 space-y-3">
              <div className="text-[10px] text-zinc-600 uppercase tracking-wider">讨论结论</div>
              <div className="space-y-2">
                <div className="text-xs text-zinc-500">primaryAction</div>
                <div className="text-sm text-green-300 bg-green-950/20 border border-green-900/30 rounded px-2.5 py-2">
                  {activeConsensus.primaryAction}
                </div>
                {activeConsensus.alternativeActions.length > 0 && (
                  <>
                    <div className="text-xs text-zinc-500 mt-2">备选方案</div>
                    {activeConsensus.alternativeActions.map((alt, i) => (
                      <div key={i} className="text-xs text-zinc-300 bg-zinc-950 border border-zinc-800 rounded px-2.5 py-1.5">
                        {alt}
                      </div>
                    ))}
                  </>
                )}
                {activeConsensus.directorAttentionRequired.length > 0 && (
                  <>
                    <div className="text-xs text-zinc-500 mt-2">需导演关注</div>
                    <div className="space-y-1">
                      {activeConsensus.directorAttentionRequired.map((item, i) => (
                        <div key={i} className="text-xs text-yellow-400 bg-yellow-950/20 border border-yellow-900/30 rounded px-2 py-1">
                          {item}
                        </div>
                      ))}
                    </div>
                  </>
                )}
                <div className="text-xs text-zinc-600 leading-relaxed mt-1">{activeConsensus.summary}</div>
              </div>
            </div>
          ) : activeDiscussion && activeDiscussion.status !== 'draft' && activeDiscussion.status !== 'running' ? (
            <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-4">
              <div className="text-xs text-zinc-500">结论生成中...</div>
            </div>
          ) : null}

          {/* DirectorDecisionPanel */}
          {activeDiscussion && ['awaiting_director_decision', 'draft', 'running'].includes(activeDiscussion.status) && (
            <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-4 space-y-2">
              <div className="text-[10px] text-zinc-600 uppercase tracking-wider">导演决策</div>
              {activeDiscussion.status === 'running' ? (
                <div className="text-xs text-zinc-500 py-2">等待讨论完成...</div>
              ) : (
                <div className="space-y-1.5">
                  <button
                    onClick={() => handleResolve('accept_primary')}
                    disabled={!activeConsensus}
                    className="w-full flex items-center gap-2 px-3 py-2 bg-green-900/20 hover:bg-green-900/30 disabled:opacity-40 border border-green-900/40 text-green-300 rounded text-xs transition-colors"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    采纳 primaryAction
                  </button>
                  <button
                    onClick={() => handleResolve('accept_alternative')}
                    disabled={!activeConsensus}
                    className="w-full flex items-center gap-2 px-3 py-2 bg-zinc-800 hover:bg-zinc-700 disabled:opacity-40 border border-zinc-700 text-zinc-300 rounded text-xs transition-colors"
                  >
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                    采纳备选方案
                  </button>
                  <button
                    onClick={() => handleResolve('defer')}
                    className="w-full flex items-center gap-2 px-3 py-2 bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-400 rounded text-xs transition-colors"
                  >
                    <Clock className="w-3.5 h-3.5 shrink-0" />
                    推迟讨论
                  </button>
                  <button
                    onClick={() => handleResolve('close')}
                    className="w-full flex items-center gap-2 px-3 py-2 bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-500 rounded text-xs transition-colors"
                  >
                    <X className="w-3.5 h-3.5 shrink-0" />
                    关闭讨论
                  </button>
                </div>
              )}
            </div>
          )}

          {/* V3 强规则提醒 */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-4 space-y-2">
            <div className="text-[10px] text-zinc-600 uppercase tracking-wider">V3 讨论规则</div>
            {[
              '讨论记录是 records，不是 confirmed facts',
              '讨论结果不能直接改写项目事实',
              '导演 resolve 只能写决定记录',
              'Roundtable 只生成建议/决策记录，不触发高影响动作',
              '高影响动作必须通过 orchestration + confirm gate',
              'Skill 装配走 skill_equip_review_flow，不在 Roundtable 决策',
              '全量重建必须用户确认，不在 Roundtable 自动触发',
            ].map((rule, i) => (
              <div key={i} className="flex items-start gap-1.5 text-[11px] text-zinc-500">
                <div className="w-1 h-1 rounded-full bg-zinc-700 mt-1.5 shrink-0" />
                {rule}
              </div>
            ))}
          </div>

          {/* 返回目标页面 */}
          {activeDiscussion && (
            <button
              onClick={() => navigate(activeDiscussion.sourcePage || '/cockpit')}
              className="w-full flex items-center gap-2 px-3 py-2 bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 rounded-lg text-xs text-zinc-400 transition-colors"
            >
              <ArrowRight className="w-3.5 h-3.5 rotate-180 shrink-0" />
              返回目标页面
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
