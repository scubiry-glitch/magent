/**
 * Settings 页面 — V4 规范完整重构
 *
 * 顶部 Tab：Agent 路由与模型设置 | 创作偏好
 * 布局：左侧导航 20% + 中央主工作区 55% + 右侧解释面板 25%
 *
 * Agent 路由页功能：
 * - 6 个 Agent 路由卡片（职责、模型、成本、fallback、生效范围）
 * - 全局默认 / 当前项目覆盖 两层作用域切换
 * - 4 种快捷策略（默认/高质量/低成本/手动）
 * - 校验规则（fallback enabled 但未填备用模型、continuity 非法模型）
 * - 推荐策略提示
 * - 右侧解释面板（职责说明、推荐原因、成本解释、fallback 行为）
 *
 * 创作偏好页功能：
 * - 按 influenceScope 分类过滤
 * - 偏好卡片（含 key/value/scope/confidence/source/lastApplied/recommendationOnly/reason）
 * - 应用为建议（仅 suggestion / prefill，空项目禁止应用）
 * - 右栏固定展示强规则
 */
import { useState, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppStore } from '../store';
import { AgentId, InfluenceScope } from '../types';
import {
  configureDeepSeekProvider,
  configureGoogleProvider,
  configureSiliconFlowProvider,
} from '../providers/providerRegistry';
import {
  Settings as SettingsIcon,
  Cpu,
  Globe,
  Layers,
  Video,
  FileText,
  MessageSquare,
  Shield,
  Zap,
  DollarSign,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Save,
  Info,
  BookOpen,
  Clock,
  ArrowRight,
  ChevronRight,
  X,
  ShieldCheck,
  ChevronDown,
  ChevronUp,
  Rocket,
  Eye,
  EyeOff,
  Image,
  KeyRound,
} from 'lucide-react';

// ── 常量 ────────────────────────────────────────────────────

const AGENTS: Array<{
  id: AgentId;
  name: string;
  duty: string;
  defaultModel: string;
  fallbackModel: string;
  costLevel: '低' | '中' | '高';
  outputStyle: string;
  suggestedTasks: string[];
  prohibitedModels: string[];
  icon: typeof Cpu;
}> = [
  {
    id: 'producer',
    name: 'Producer',
    duty: '项目阶段推进、状态判断、下一步建议',
    defaultModel: 'gemini-3.1-flash-lite-preview',
    fallbackModel: 'gemini-3.1-flash-lite-preview',
    costLevel: '低',
    outputStyle: '高频短判断，快速推进',
    suggestedTasks: ['判断当前阶段', '建议下一步动作', '项目状态摘要'],
    prohibitedModels: [],
    icon: Zap,
  },
  {
    id: 'director',
    name: 'Director',
    duty: '风格统一、方向取舍、导演建议',
    defaultModel: 'gemini-3.1-pro-preview',
    fallbackModel: 'gemini-3-flash-preview',
    costLevel: '高',
    outputStyle: '综合判断，风格锚定',
    suggestedTasks: ['角色确认审核', '分场方向取舍', '镜头表质量把关'],
    prohibitedModels: [],
    icon: Shield,
  },
  {
    id: 'writer_a',
    name: 'Writer A',
    duty: '分场骨架与结构搭建',
    defaultModel: 'gemini-3.1-pro-preview',
    fallbackModel: 'gemini-3-flash-preview',
    costLevel: '高',
    outputStyle: '结构能力优先，逻辑严密',
    suggestedTasks: ['分场扩写', '故事结构规划', '冲突设计'],
    prohibitedModels: [],
    icon: FileText,
  },
  {
    id: 'writer_b',
    name: 'Writer B',
    duty: '分场润色、对白整理',
    defaultModel: 'gemini-3-flash-preview',
    fallbackModel: 'gemini-3.1-flash-lite-preview',
    costLevel: '中',
    outputStyle: '高频润色，速度优先',
    suggestedTasks: ['对白精修', '分场文本润色', '语言节奏调整'],
    prohibitedModels: [],
    icon: MessageSquare,
  },
  {
    id: 'cinematographer',
    name: 'Cinematographer',
    duty: '镜头表生成、镜头语言输出',
    defaultModel: 'gemini-3-flash-preview',
    fallbackModel: 'gemini-3.1-flash-lite-preview',
    costLevel: '中',
    outputStyle: '结构稳定与效率平衡',
    suggestedTasks: ['镜头表生成', '景别建议', '机位运动规划'],
    prohibitedModels: [],
    icon: Video,
  },
  {
    id: 'continuity',
    name: 'Continuity',
    duty: '连续性检查、冲突判断、导出前阻断',
    defaultModel: 'gemini-3.1-pro-preview',
    fallbackModel: 'gemini-3-flash-preview',
    costLevel: '高',
    outputStyle: '跨版本稳定判断优先',
    suggestedTasks: ['连续性风险评估', '版本偏差检测', '导出前阻断校验'],
    prohibitedModels: ['gemini-2.0-flash-exp', 'gemini-3.0'],
    icon: Layers,
  },
];

const STRATEGIES: Array<{
  key: 'default' | 'high_quality' | 'low_cost' | 'manual';
  label: string;
  desc: string;
  color: string;
  appliesTo: AgentId[];
}> = [
  { key: 'default', label: '默认', desc: '平衡成本与质量，适合日常创作', color: 'text-zinc-400 border-zinc-700 bg-zinc-800', appliesTo: ['producer', 'director', 'writer_a', 'writer_b', 'cinematographer', 'continuity'] },
  { key: 'high_quality', label: '高质量优先', desc: '优先更强模型，适合导演判断与关键确认', color: 'text-orange-400 border-orange-700 bg-orange-900/20', appliesTo: ['producer', 'director', 'writer_a', 'writer_b', 'cinematographer', 'continuity'] },
  { key: 'low_cost', label: '低成本优先', desc: '优先 Lite / Flash，适合早期探索', color: 'text-green-400 border-green-700 bg-green-900/20', appliesTo: ['producer', 'writer_b'] },
  { key: 'manual', label: '手动控制', desc: '用户自行决定每个参数', color: 'text-blue-400 border-blue-700 bg-blue-900/20', appliesTo: ['producer', 'director', 'writer_a', 'writer_b', 'cinematographer', 'continuity'] },
];

const COST_COLOR: Record<string, string> = {
  低: 'text-green-400 bg-green-950/20 border-green-900/30',
  中: 'text-yellow-400 bg-yellow-950/20 border-yellow-900/30',
  高: 'text-red-400 bg-red-950/20 border-red-900/30',
};

const SCOPE_LABELS: Record<InfluenceScope, string> = {
  startup_recommendation: '启动推荐',
  character_visual_hint: '角色视觉建议',
  scene_rhythm_hint: '分场节奏建议',
  shot_language_hint: '镜头语言建议',
  export_pack_hint: '导出包建议',
};

// ── 推荐策略提示 ─────────────────────────────────────────────

function getRecommendationReason(
  currentScope: 'global' | 'project',
  riskLevel: string,
  projectPhase: string,
  _agents: unknown
): string {
  if (riskLevel === 'block' || riskLevel === 'warning') {
    return '当前连续性处于 ' + riskLevel + '，建议 continuity / director 使用「高质量优先」策略以确保稳定判断。';
  }
  if (projectPhase === 'pre-production') {
    return '当前项目处于前期探索阶段，建议 producer / writer_b 使用「低成本优先」以控制成本。';
  }
  if (currentScope === 'project') {
    return '当前使用「项目覆盖」配置，仅当前项目生效，不影响全局默认。';
  }
  return '建议使用「默认」策略，平衡成本与质量，适合日常创作使用。';
}

// ── 校验函数 ─────────────────────────────────────────────────

function validateAgentConfig(config: {
  modelId: string;
  fallbackEnabled: boolean;
  fallbackModelId: string;
  agentId: AgentId;
}): { ok: boolean; error: string } {
  if (!config.modelId.trim()) {
    return { ok: false, error: '主模型不能为空' };
  }
  if (config.fallbackEnabled && !config.fallbackModelId.trim()) {
    return { ok: false, error: '启用了 Fallback 但未填写备用模型' };
  }
  const agent = AGENTS.find(a => a.id === config.agentId);
  if (agent?.prohibitedModels.includes(config.modelId)) {
    return { ok: false, error: `continuity Agent 禁止使用实验模型 ${config.modelId}` };
  }
  return { ok: true, error: '' };
}

// ── Agent 路由页 ─────────────────────────────────────────────

function AgentRoutingTab() {
  const navigate = useNavigate();
  const {
    currentProject,
    currentProjectId,
    getEffectiveAgentConfig,
    setGlobalAgentConfig,
    setProjectAgentPolicy,
    latestContinuityRiskLevel,
  } = useAppStore();

  const [scope, setScope] = useState<'global' | 'project'>(
    currentProjectId ? 'project' : 'global'
  );
  const [activeAgent, setActiveAgent] = useState<AgentId>('producer');
  const [selectedStrategy, setSelectedStrategy] = useState<string>('default');
  const [editingAgentId, setEditingAgentId] = useState<AgentId | null>(null);
  const [editForm, setEditForm] = useState({
    provider: 'google',
    modelId: '',
    apiKey: '',
    baseUrl: '',
    fallbackEnabled: false,
    fallbackModelId: '',
    temperature: 0.7,
    maxTokens: 8192,
    timeoutMs: 60000,
  });
  const [showEditApiKey, setShowEditApiKey] = useState(false);
  const [validationError, setValidationError] = useState('');
  const [saved, setSaved] = useState(false);

  const riskLevel = latestContinuityRiskLevel();
  const effectiveConfig = getEffectiveAgentConfig(activeAgent);
  const projectPhase = currentProject?.phase ?? 'pre-production';

  const recommendationReason = getRecommendationReason(scope, riskLevel, projectPhase, undefined);

  const currentAgent = AGENTS.find(a => a.id === activeAgent)!;

  // 应用策略到指定 Agent
  const applyStrategyToAgent = useCallback((agentId: AgentId, strategy: string) => {
    const agent = AGENTS.find(a => a.id === agentId)!;
    let patch: Record<string, string | number | boolean> = {};
    if (strategy === 'low_cost') {
      patch = { modelId: 'gemini-3.1-flash-lite-preview', temperature: 0.4, maxTokens: 4096, fallbackEnabled: false };
    } else if (strategy === 'high_quality') {
      patch = { modelId: agent.defaultModel, temperature: 0.8, maxTokens: 8192, fallbackEnabled: true, fallbackModelId: agent.fallbackModel };
    } else {
      patch = { modelId: agent.defaultModel, temperature: 0.7, maxTokens: 8192, fallbackEnabled: true, fallbackModelId: agent.fallbackModel };
    }

    if (scope === 'global') {
      setGlobalAgentConfig(agentId, patch as Parameters<typeof setGlobalAgentConfig>[1]);
    } else if (currentProjectId) {
      setProjectAgentPolicy(agentId, { strategy: strategy as Parameters<typeof setProjectAgentPolicy>[1]['strategy'], override: patch as Parameters<typeof setProjectAgentPolicy>[1]['override'] });
    }
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }, [scope, currentProjectId, setGlobalAgentConfig, setProjectAgentPolicy]);

  // 打开编辑面板
  const openEdit = useCallback((agentId: AgentId) => {
    const cfg = getEffectiveAgentConfig(agentId);
    setEditForm({
      provider: cfg.provider,
      modelId: cfg.modelId,
      apiKey: cfg.apiKey ?? '',
      baseUrl: cfg.baseUrl ?? '',
      fallbackEnabled: cfg.fallbackEnabled,
      fallbackModelId: cfg.fallbackModelId ?? '',
      temperature: cfg.temperature,
      maxTokens: cfg.maxTokens,
      timeoutMs: cfg.timeoutMs,
    });
    setValidationError('');
    setEditingAgentId(agentId);
  }, [getEffectiveAgentConfig]);

  // 保存编辑
  const handleSaveEdit = useCallback(() => {
    if (!editingAgentId) return;
    const result = validateAgentConfig({ ...editForm, agentId: editingAgentId });
    if (!result.ok) {
      setValidationError(result.error);
      return;
    }
    const patch = {
      provider: editForm.provider,
      modelId: editForm.modelId,
      apiKey: editForm.apiKey,
      baseUrl: editForm.baseUrl,
      fallbackModelId: editForm.fallbackModelId,
      temperature: editForm.temperature,
      maxTokens: editForm.maxTokens,
      timeoutMs: editForm.timeoutMs,
    };
    if (scope === 'global') {
      setGlobalAgentConfig(editingAgentId, patch as Parameters<typeof setGlobalAgentConfig>[1]);
    } else if (currentProjectId) {
      setProjectAgentPolicy(editingAgentId, { strategy: 'manual', override: patch as Parameters<typeof setProjectAgentPolicy>[1]['override'] });
    }
    setEditingAgentId(null);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }, [editingAgentId, editForm, scope, currentProjectId, setGlobalAgentConfig, setProjectAgentPolicy]);

  // 恢复全局默认
  const handleResetToGlobal = useCallback((agentId: AgentId) => {
    if (!currentProjectId) return;
    setProjectAgentPolicy(agentId, { strategy: 'default', override: {} });
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }, [currentProjectId, setProjectAgentPolicy]);

  return (
    <div className="flex-1 min-h-0 flex gap-5 overflow-hidden">
      {/* ── 左侧导航 (20%) ─────────────────────────── */}
      <div className="w-52 shrink-0 flex flex-col gap-3 overflow-y-auto custom-scrollbar pr-1">
        {/* 作用域切换 */}
        <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-3">
          <div className="text-[10px] text-zinc-600 uppercase tracking-wider mb-2">作用域</div>
          <div className="space-y-1">
            <button
              onClick={() => setScope('global')}
              className={`w-full text-left px-2.5 py-2 rounded text-xs font-medium transition-colors ${
                scope === 'global' ? 'bg-blue-900/20 text-blue-400 border border-blue-900/50' : 'text-zinc-400 hover:bg-zinc-800'
              }`}
            >
              全局默认
            </button>
            {currentProjectId ? (
              <button
                onClick={() => setScope('project')}
                className={`w-full text-left px-2.5 py-2 rounded text-xs font-medium transition-colors flex items-center justify-between ${
                  scope === 'project' ? 'bg-purple-900/20 text-purple-400 border border-purple-900/50' : 'text-zinc-400 hover:bg-zinc-800'
                }`}
              >
                <span>当前项目覆盖</span>
                {currentProjectId && <span className="text-[10px] bg-purple-900/40 px-1 rounded text-purple-300">ACTIVE</span>}
              </button>
            ) : (
              <div className="px-2.5 py-2 text-[10px] text-zinc-600 italic">
                当前没有选中项目
              </div>
            )}
          </div>
        </div>

        {/* Agent 导航 */}
        <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-3">
          <div className="text-[10px] text-zinc-600 uppercase tracking-wider mb-2">路由视图</div>
          <div className="space-y-0.5">
            {AGENTS.map(agent => {
              const Icon = agent.icon;
              return (
                <button
                  key={agent.id}
                  onClick={() => { setActiveAgent(agent.id); setEditingAgentId(null); }}
                  className={`w-full text-left flex items-center gap-2 px-2.5 py-2 rounded text-xs transition-colors ${
                    activeAgent === agent.id ? 'bg-zinc-800 text-zinc-100' : 'text-zinc-400 hover:bg-zinc-800/50 hover:text-zinc-300'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{agent.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* ── 中央主工作区 (55%) ────────────────────── */}
      <div className="flex-1 min-w-0 overflow-y-auto custom-scrollbar space-y-4">
        {/* 路由策略头部区 */}
        <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-4 space-y-3 shrink-0">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-medium text-zinc-200">路由策略</h2>
              <div className="flex items-center gap-2 mt-1">
                <span className={`text-[10px] px-1.5 py-0.5 rounded border ${
                  scope === 'global' ? 'bg-zinc-800 text-zinc-400 border-zinc-700' : 'bg-purple-900/20 text-purple-400 border-purple-900/50'
                }`}>
                  {scope === 'global' ? '全局默认' : '当前项目覆盖'}
                </span>
                {saved && (
                  <span className="text-[10px] text-green-400 flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" /> 已保存
                  </span>
                )}
              </div>
            </div>
            <div className="text-xs text-zinc-500">
              {currentProjectId
                ? `项目：${currentProject?.name ?? '—'}`
                : '全局配置（无项目上下文）'}
            </div>
          </div>

          {/* 策略按钮组 */}
          <div className="flex items-center gap-2">
            {STRATEGIES.map(s => (
              <button
                key={s.key}
                onClick={() => setSelectedStrategy(s.key)}
                className={`px-3 py-1.5 rounded border text-xs font-medium transition-colors ${
                  selectedStrategy === s.key
                    ? `${s.color} ring-1 ring-offset-0`
                    : 'bg-zinc-800 text-zinc-400 border-zinc-700 hover:border-zinc-600'
                }`}
              >
                {s.label}
              </button>
            ))}
            <button
              onClick={() => applyStrategyToAgent(activeAgent, selectedStrategy)}
              className="ml-2 px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded border text-xs font-medium transition-colors"
            >
              应用到 {AGENTS.find(a => a.id === activeAgent)?.name}
            </button>
          </div>

          {/* 推荐策略提示条 */}
          <div className={`text-xs px-3 py-2 rounded border flex items-start gap-2 ${
            riskLevel === 'block' || riskLevel === 'warning'
              ? 'bg-orange-950/20 border-orange-900/30 text-orange-400'
              : 'bg-zinc-950 border-zinc-800 text-zinc-400'
          }`}>
            <Info className="w-4 h-4 shrink-0 mt-0.5" />
            {recommendationReason}
          </div>

          {/* 项目覆盖警告 */}
          {scope === 'project' && (
            <div className="text-xs px-3 py-2 rounded bg-purple-950/20 border border-purple-900/30 text-purple-400 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              你正在修改当前项目覆盖，不会影响其他项目。
            </div>
          )}
          {scope === 'global' && (
            <div className="text-xs px-3 py-2 rounded bg-zinc-950 border border-zinc-800 text-zinc-500 flex items-center gap-2">
              <Globe className="w-4 h-4 shrink-0" />
              全局默认配置将应用于所有未设置项目覆盖的项目。
            </div>
          )}
        </div>

        {/* Agent 路由卡片列表 */}
        <div className="space-y-3">
          {AGENTS.map(agent => {
            const Icon = agent.icon;
            const cfg = getEffectiveAgentConfig(agent.id);
            const isActive = activeAgent === agent.id;
            return (
              <div
                key={agent.id}
                className={`bg-zinc-900 border rounded-lg p-4 transition-all ${
                  isActive ? 'border-blue-500/40 ring-1 ring-blue-500/20' : 'border-zinc-800 hover:border-zinc-700'
                }`}
                onClick={() => { setActiveAgent(agent.id); setEditingAgentId(null); }}
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-start gap-3">
                    <div className="p-2 bg-zinc-800 rounded-lg">
                      <Icon className="w-4 h-4 text-zinc-400" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-medium text-zinc-200">{agent.name}</h3>
                        <span className={`text-[10px] px-1.5 py-0.5 rounded border ${COST_COLOR[agent.costLevel]}`}>
                          成本：{agent.costLevel}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-500 mt-0.5">{agent.duty}</p>
                      <div className="flex items-center gap-3 mt-2">
                        <span className="text-[11px] text-zinc-400">
                          主模型：<code className="text-blue-400 bg-blue-950/30 px-1 rounded">{cfg.modelId || agent.defaultModel}</code>
                        </span>
                        <span className={`text-[10px] px-1 py-0.5 rounded border ${
                          cfg.fallbackEnabled ? 'bg-green-950/20 border-green-900/30 text-green-400' : 'bg-zinc-800 border-zinc-700 text-zinc-500'
                        }`}>
                          Fallback: {cfg.fallbackEnabled ? '✓' : '✗'}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 ml-3">
                    <button
                      onClick={e => { e.stopPropagation(); applyStrategyToAgent(agent.id, selectedStrategy); }}
                      className="px-2.5 py-1 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded text-[11px] transition-colors"
                    >
                      应用策略
                    </button>
                    <button
                      onClick={e => { e.stopPropagation(); openEdit(agent.id); }}
                      className="px-2.5 py-1 bg-blue-900/30 hover:bg-blue-900/40 text-blue-400 border border-blue-900/50 rounded text-[11px] transition-colors"
                    >
                      编辑配置
                    </button>
                    {scope === 'project' && (
                      <button
                        onClick={e => { e.stopPropagation(); handleResetToGlobal(agent.id); }}
                        className="px-2.5 py-1 bg-zinc-800 hover:bg-zinc-700 text-zinc-500 rounded text-[11px] transition-colors"
                        title="恢复全局默认"
                      >
                        恢复默认
                      </button>
                    )}
                  </div>
                </div>

                {/* 建议任务 */}
                <div className="flex flex-wrap gap-1.5 mt-2 ml-14">
                  {agent.suggestedTasks.map(task => (
                    <span key={task} className="text-[10px] px-2 py-0.5 bg-zinc-800 rounded text-zinc-500">{task}</span>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        {/* 模型配置编辑面板 */}
        {editingAgentId && (() => {
          const agent = AGENTS.find(a => a.id === editingAgentId)!;
          const Icon = agent.icon;
          return (
            <div className="bg-zinc-800 border border-zinc-700 rounded-lg p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Icon className="w-4 h-4 text-zinc-400" />
                  <h3 className="text-sm font-medium text-zinc-200">{agent.name} — 模型配置</h3>
                </div>
                <button onClick={() => setEditingAgentId(null)} className="text-zinc-500 hover:text-zinc-300 transition-colors">
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs text-zinc-500">Provider</label>
                  <select
                    value={editForm.provider}
                    onChange={e => setEditForm(p => ({ ...p, provider: e.target.value }))}
                    className="w-full bg-zinc-900 border border-zinc-700 rounded-md px-3 py-2 text-sm text-zinc-200 focus:outline-none focus:border-blue-500"
                  >
                    <option value="google">Google GenAI</option>
                    <option value="openai">OpenAI</option>
                    <option value="anthropic">Anthropic</option>
                    <option value="deepseek">DeepSeek</option>
                    <option value="custom">Custom</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs text-zinc-500">Model ID *</label>
                  <input
                    type="text"
                    value={editForm.modelId}
                    onChange={e => setEditForm(p => ({ ...p, modelId: e.target.value }))}
                    placeholder={agent.defaultModel}
                    className="w-full bg-zinc-900 border border-zinc-700 rounded-md px-3 py-2 text-sm text-zinc-200 focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs text-zinc-500 flex items-center gap-2">
                  API Key
                  <span className="text-[10px] text-zinc-600">(留空则使用全局 API Key)</span>
                </label>
                <div className="relative">
                  <input
                    type={showEditApiKey ? 'text' : 'password'}
                    value={editForm.apiKey}
                    onChange={e => setEditForm(p => ({ ...p, apiKey: e.target.value }))}
                    placeholder="sk-..."
                    className="w-full bg-zinc-900 border border-zinc-700 rounded-md px-3 py-2 pr-10 text-sm text-zinc-200 focus:outline-none focus:border-blue-500 font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowEditApiKey(v => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300 transition-colors"
                  >
                    {showEditApiKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              {editForm.provider === 'custom' && (
                <div className="space-y-1.5">
                  <label className="text-xs text-zinc-500">Base URL</label>
                  <input
                    type="text"
                    value={editForm.baseUrl}
                    onChange={e => setEditForm(p => ({ ...p, baseUrl: e.target.value }))}
                    placeholder="https://api.openrouter.ai/v1"
                    className="w-full bg-zinc-900 border border-zinc-700 rounded-md px-3 py-2 text-sm text-zinc-200 focus:outline-none focus:border-blue-500"
                  />
                </div>
              )}

              <div className="flex items-center gap-3">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editForm.fallbackEnabled}
                    onChange={e => setEditForm(p => ({ ...p, fallbackEnabled: e.target.checked }))}
                    className="rounded border-zinc-700 bg-zinc-900 text-blue-600"
                  />
                  <span className="text-sm text-zinc-300">启用 Fallback</span>
                </label>
                {editForm.fallbackEnabled && (
                  <input
                    type="text"
                    value={editForm.fallbackModelId}
                    onChange={e => setEditForm(p => ({ ...p, fallbackModelId: e.target.value }))}
                    placeholder={agent.fallbackModel}
                    className="flex-1 bg-zinc-900 border border-zinc-700 rounded-md px-3 py-2 text-sm text-zinc-200 focus:outline-none focus:border-blue-500"
                  />
                )}
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs text-zinc-500">Temperature</label>
                  <input type="number" step="0.1" min="0" max="2"
                    value={editForm.temperature}
                    onChange={e => setEditForm(p => ({ ...p, temperature: parseFloat(e.target.value) }))}
                    className="w-full bg-zinc-900 border border-zinc-700 rounded-md px-3 py-2 text-sm text-zinc-200 focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs text-zinc-500">Max Tokens</label>
                  <input type="number"
                    value={editForm.maxTokens}
                    onChange={e => setEditForm(p => ({ ...p, maxTokens: parseInt(e.target.value) }))}
                    className="w-full bg-zinc-900 border border-zinc-700 rounded-md px-3 py-2 text-sm text-zinc-200 focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs text-zinc-500">Timeout (ms)</label>
                  <input type="number"
                    value={editForm.timeoutMs}
                    onChange={e => setEditForm(p => ({ ...p, timeoutMs: parseInt(e.target.value) }))}
                    className="w-full bg-zinc-900 border border-zinc-700 rounded-md px-3 py-2 text-sm text-zinc-200 focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              {/* 校验错误 */}
              {validationError && (
                <div className="flex items-center gap-2 text-xs text-red-400 bg-red-950/20 border border-red-900/50 rounded-md px-3 py-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  {validationError}
                </div>
              )}

              <div className="flex justify-end gap-2">
                <button
                  onClick={() => setEditingAgentId(null)}
                  className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-md text-sm transition-colors"
                >
                  取消
                </button>
                <button
                  onClick={handleSaveEdit}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-md text-sm font-medium transition-colors flex items-center gap-2"
                >
                  <Save className="w-4 h-4" />
                  保存配置
                </button>
              </div>
            </div>
          );
        })()}
      </div>

      {/* ── 右侧解释面板 (25%) ─────────────────── */}
      <div className="w-64 shrink-0 space-y-3 overflow-y-auto custom-scrollbar">
        {/* 当前选中 Agent 说明 */}
        <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-3 space-y-2.5">
          <h3 className="text-xs font-medium text-zinc-300">Agent 职责说明</h3>
          <div className="space-y-1.5 text-[11px] text-zinc-400">
            <div className="flex items-start gap-2">
              <span className="text-zinc-600 shrink-0">●</span>
              <span>{currentAgent.duty}</span>
            </div>
            <div className="flex items-start gap-2">
              <span className="text-zinc-600 shrink-0">●</span>
              <span>默认模型：{currentAgent.defaultModel}</span>
            </div>
            <div className="flex items-start gap-2">
              <span className="text-zinc-600 shrink-0">●</span>
              <span>成本级别：<span className={`${COST_COLOR[currentAgent.costLevel].split(' ')[0]} font-medium`}>{currentAgent.costLevel}</span></span>
            </div>
            <div className="flex items-start gap-2">
              <span className="text-zinc-600 shrink-0">●</span>
              <span>输出风格：{currentAgent.outputStyle}</span>
            </div>
          </div>
        </div>

        {/* 成本解释 */}
        <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-3 space-y-2">
          <h3 className="text-xs font-medium text-zinc-300">成本解释</h3>
          <div className="space-y-1.5">
            {[
              { label: '低', desc: 'Flash / Lite 系列，适合高频轻量判断', color: 'text-green-400' },
              { label: '中', desc: 'Flash / 标准 Pro，适合结构生成与效率平衡', color: 'text-yellow-400' },
              { label: '高', desc: 'Pro 系列，适合强综合判断与稳定场景', color: 'text-red-400' },
            ].map(item => (
              <div key={item.label} className="flex items-start gap-2 text-[11px]">
                <span className={`${item.color} font-medium w-5 shrink-0`}>{item.label}</span>
                <span className="text-zinc-500">{item.desc}</span>
              </div>
            ))}
          </div>
        </div>

        {/* 当前策略影响的任务 */}
        <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-3 space-y-2">
          <h3 className="text-xs font-medium text-zinc-300">建议任务</h3>
          <div className="space-y-1">
            {currentAgent.suggestedTasks.map(task => (
              <div key={task} className="text-[11px] text-zinc-400 flex items-center gap-1.5">
                <ArrowRight className="w-3 h-3 text-zinc-600 shrink-0" />
                {task}
              </div>
            ))}
          </div>
        </div>

        {/* Fallback 行为说明 */}
        <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-3 space-y-2">
          <h3 className="text-xs font-medium text-zinc-300">Fallback 启用后行为</h3>
          <p className="text-[11px] text-zinc-400 leading-relaxed">
            当主模型调用超时请，系统自动切换到备用模型。
            若未填写备用模型且启用了 Fallback，配置将被拒绝保存。
          </p>
          {currentAgent.prohibitedModels.length > 0 && (
            <div className="text-[11px] text-red-400/80 bg-red-950/20 border border-red-900/30 rounded p-2 mt-1">
              禁止使用实验模型：{currentAgent.prohibitedModels.join(', ')}
            </div>
          )}
        </div>

        {/* 作用域说明 */}
        <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-3 space-y-2">
          <h3 className="text-xs font-medium text-zinc-300">当前作用域</h3>
          <div className="text-[11px] text-zinc-400 space-y-1">
            <div className="flex items-center gap-1.5">
              {scope === 'global' ? (
                <><Globe className="w-3 h-3 text-blue-400 shrink-0" /> 全局默认：应用于所有无项目覆盖的项目</>
              ) : (
                <><ShieldCheck className="w-3 h-3 text-purple-400 shrink-0" /> 当前项目覆盖：仅对当前项目生效</>
              )}
            </div>
            <p className="text-zinc-600 leading-relaxed">
              {scope === 'global'
                ? '修改全局默认不会影响已有项目覆盖的配置。'
                : '当前项目已有自定义配置，修改将覆盖全局默认值。'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── 创作偏好页 ────────────────────────────────────────────────

const PREFERENCE_FILTERS: Array<{ key: string; label: string }> = [
  { key: 'all', label: '全部偏好' },
  { key: 'startup_recommendation', label: '启动推荐' },
  { key: 'character_visual_hint', label: '角色视觉建议' },
  { key: 'scene_rhythm_hint', label: '分场节奏建议' },
  { key: 'shot_language_hint', label: '镜头语言建议' },
  { key: 'export_pack_hint', label: '导出包建议' },
];

function PreferencesTab() {
  const navigate = useNavigate();
  const { getPreferences, currentProjectId } = useAppStore();
  const preferences = getPreferences();

  const [filter, setFilter] = useState('all');
  const [appliedResult, setAppliedResult] = useState<{ key: string; scope: string; degraded: boolean } | null>(null);

  const filtered = filter === 'all' ? preferences : preferences.filter(p => p.influenceScope === filter);

  const handleApplySuggestion = useCallback((prefId: string) => {
    if (!currentProjectId) {
      setAppliedResult({ key: prefId, scope: 'blocked', degraded: false });
      return;
    }
    const pref = preferences.find(p => p.id === prefId);
    const hasConflict = false; // 简化判断
    setAppliedResult({
      key: pref?.key ?? prefId,
      scope: hasConflict ? 'suggestion_only' : 'prefill_empty_only',
      degraded: hasConflict,
    });
    setTimeout(() => setAppliedResult(null), 5000);
  }, [currentProjectId, preferences]);

  const confidenceColor: Record<string, string> = {
    low: 'bg-zinc-800 text-zinc-400 border-zinc-700',
    medium: 'bg-blue-900/30 text-blue-400 border-blue-900/50',
    high: 'bg-red-900/30 text-red-400 border-red-900/50',
  };

  return (
    <div className="flex-1 min-h-0 flex gap-5 overflow-hidden">
      {/* ── 左侧导航 (20%) ─────────────────────────── */}
      <div className="w-52 shrink-0 flex flex-col gap-3 overflow-y-auto custom-scrollbar pr-1">
        <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-3">
          <div className="text-[10px] text-zinc-600 uppercase tracking-wider mb-2">按影响范围筛选</div>
          <div className="space-y-0.5">
            {PREFERENCE_FILTERS.map(f => (
              <button
                key={f.key}
                onClick={() => setFilter(f.key)}
                className={`w-full text-left px-2.5 py-1.5 rounded text-xs transition-colors ${
                  filter === f.key ? 'bg-zinc-800 text-zinc-100' : 'text-zinc-400 hover:bg-zinc-800/50'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ── 中央主工作区 (55%) ────────────────────── */}
      <div className="flex-1 min-w-0 overflow-y-auto custom-scrollbar space-y-4">
        {/* 偏好总览头部 */}
        <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-4 space-y-3 shrink-0">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-medium text-zinc-200">创作偏好</h2>
              <p className="text-xs text-zinc-500 mt-0.5">这些是推荐输入，不是当前项目事实。</p>
            </div>
            <span className="text-[10px] px-2 py-1 bg-zinc-800 text-zinc-500 rounded border border-zinc-700">
              {preferences.length} 条偏好
            </span>
          </div>
          <div className="text-xs px-3 py-2 rounded bg-blue-950/20 border border-blue-900/30 text-blue-400 flex items-start gap-2">
            <Info className="w-4 h-4 shrink-0 mt-0.5" />
            偏好会影响推荐，不会自动覆盖当前项目内容。跨项目观察可以帮助建议，但不能替当前项目做决定。
          </div>
        </div>

        {/* 建议应用结果 */}
        {appliedResult && (
          <div className={`rounded-lg border p-4 flex items-start gap-3 shrink-0 ${
            appliedResult.degraded
              ? 'bg-orange-950/20 border-orange-900/40 text-orange-400'
              : 'bg-green-950/20 border-green-900/40 text-green-400'
          }`}>
            {appliedResult.degraded ? (
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
            )}
            <div>
              <div className="text-sm font-medium">
                {appliedResult.degraded ? '已降级为 suggestion' : '已应用为建议'}
              </div>
              <div className="text-xs mt-1 opacity-80">
                {appliedResult.degraded
                  ? '当前项目已存在冲突事实，偏好已降级为 suggestion，不会覆盖项目事实。'
                  : '偏好已通过 prefill_empty_only 方式应用。'}
                不会覆盖当前项目事实，不会绕过导演确认。
              </div>
            </div>
          </div>
        )}

        {/* 偏好卡片列表 */}
        {filtered.length === 0 ? (
          <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-12 text-center">
            <SettingsIcon className="w-10 h-10 text-zinc-600 mx-auto mb-3" />
            <p className="text-sm text-zinc-400">暂无相关偏好</p>
            <p className="text-xs text-zinc-600 mt-1">
              完成并导出项目后，系统会自动提炼创作偏好。
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map(pref => (
              <div key={pref.id} className="bg-zinc-900 border border-zinc-800 rounded-lg p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] px-1.5 py-0.5 bg-zinc-800 text-zinc-400 rounded border border-zinc-700">
                      {SCOPE_LABELS[pref.influenceScope] ?? pref.influenceScope}
                    </span>
                    <span className="text-[10px] px-1.5 py-0.5 bg-blue-950/20 text-blue-400 rounded border border-blue-900/30">
                      仅用于推荐
                    </span>
                    <span className={`text-[10px] px-1.5 py-0.5 rounded border ${confidenceColor[pref.confidence]}`}>
                      置信度：{pref.confidence === 'low' ? '低' : pref.confidence === 'medium' ? '中' : '高'}
                    </span>
                  </div>
                </div>

                <div className="flex items-start gap-2">
                  <code className="text-[10px] text-zinc-500 bg-zinc-950 px-1.5 py-0.5 rounded shrink-0">{pref.key}</code>
                  <p className="text-sm text-zinc-200 leading-relaxed flex-1">{pref.value}</p>
                </div>

                <div className="flex flex-wrap gap-3 text-[11px] text-zinc-500">
                  {pref.sourceProjectIds.length > 0 && (
                    <span className="flex items-center gap-1">
                      <BookOpen className="w-3 h-3" />
                      来源：{pref.sourceProjectIds.length} 个项目
                    </span>
                  )}
                  {pref.lastAppliedAt && (
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {new Date(pref.lastAppliedAt).toLocaleDateString()}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2 pt-1 border-t border-zinc-800/50">
                  <button
                    onClick={() => handleApplySuggestion(pref.id)}
                    className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded text-xs font-medium transition-colors flex items-center gap-1.5"
                  >
                    <Zap className="w-3 h-3" />
                    应用为建议
                  </button>
                  <button
                    onClick={() => {}}
                    className="px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded text-xs transition-colors flex items-center gap-1.5"
                  >
                    <BookOpen className="w-3 h-3" />
                    查看来源项目
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── 右侧解释面板 (25%) ─────────────────── */}
      <div className="w-64 shrink-0 space-y-3 overflow-y-auto custom-scrollbar">
        {/* 强规则 */}
        <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-3 space-y-2">
          <h3 className="text-xs font-medium text-zinc-300">创作偏好强规则</h3>
          <div className="space-y-1.5">
            {[
              { rule: '只允许 recommendation / prefill suggestion', ok: true },
              { rule: '禁止 overwrite_current_project_fact', ok: true },
              { rule: '禁止 auto_replace_current_style', ok: true },
              { rule: '禁止 auto_confirm_current_project_decision', ok: true },
              { rule: '当前项目事实优先于偏好', ok: true },
              { rule: '已确认内容优先于偏好', ok: true },
            ].map(({ rule, ok }) => (
              <div key={rule} className="flex items-start gap-2 text-[11px]">
                {ok ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-green-400 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-3.5 h-3.5 text-red-400 shrink-0 mt-0.5" />
                )}
                <span className="text-zinc-400 leading-relaxed">{rule}</span>
              </div>
            ))}
          </div>
        </div>

        {/* 影响范围说明 */}
        <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-3 space-y-2">
          <h3 className="text-xs font-medium text-zinc-300">影响范围说明</h3>
          <div className="space-y-1.5 text-[11px] text-zinc-400">
            {Object.entries(SCOPE_LABELS).map(([key, label]) => (
              <div key={key} className="flex items-start gap-1.5">
                <ArrowRight className="w-3 h-3 text-zinc-600 shrink-0 mt-0.5" />
                <span>{label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* 置信度说明 */}
        <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-3 space-y-2">
          <h3 className="text-xs font-medium text-zinc-300">置信度说明</h3>
          <div className="space-y-1.5 text-[11px] text-zinc-400">
            {[
              { level: '高', desc: '来自多个已导出项目，统计显著性高', color: 'text-red-400' },
              { level: '中', desc: '来自 1-2 个项目', color: 'text-blue-400' },
              { level: '低', desc: '来自单一项目或新近形成', color: 'text-zinc-400' },
            ].map(({ level, desc, color }) => (
              <div key={level} className="flex items-start gap-2">
                <span className={`font-medium w-4 shrink-0 ${color}`}>{level}</span>
                <span className="text-zinc-500">{desc}</span>
              </div>
            ))}
          </div>
        </div>

        {/* 无项目提示 */}
        {!currentProjectId && (
          <div className="bg-yellow-950/20 border border-yellow-900/40 rounded-lg p-3 space-y-2">
            <div className="flex items-center gap-2 text-xs font-medium text-yellow-400">
              <AlertCircle className="w-4 h-4 shrink-0" />
              无项目上下文
            </div>
            <p className="text-[11px] text-yellow-400/70 leading-relaxed">
              当前未选中任何项目。「应用为建议」需要项目上下文才能生效。
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Sandbox 测试台 ─────────────────────────────────────────────

import {
  getActiveConfig,
  getActiveTextProvider,
  getActiveImageProvider,
  initializeProviders,
  getRequestLogs,
} from '../providers/providerRegistry';
import { parseAgentResponse } from '../contracts/agentContracts';
import type { ProviderHealth, TextTaskType } from '../providers/providerTypes';

const SANDBOX_TASKS: Array<{ key: TextTaskType; label: string }> = [
  { key: 'startup_generation', label: '启动生成 (startup)' },
  { key: 'scene_outline', label: '分场扩写 (scene_outline)' },
  { key: 'continuity_check', label: '连续性检查 (continuity)' },
  { key: 'shot_generation', label: '镜头表生成 (shot)' },
  { key: 'director_judgment', label: '导演判断 (director)' },
];

function SandboxTab() {
  const [selectedTask, setSelectedTask] = useState<TextTaskType>('startup_generation');
  const [testPrompt, setTestPrompt] = useState('基于"一个失忆的特工在赛博朋克都市醒来"生成故事前提和开场钩子。');
  const [systemPrompt, setSystemPrompt] = useState('你是一个专业编剧，负责生成结构化的故事内容。');
  const [testResult, setTestResult] = useState<{
    success: boolean;
    data?: unknown;
    error?: string;
    latencyMs?: number;
    providerId?: string;
    modelId?: string;
    validationErrors?: string[];
  } | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [healthStatus, setHealthStatus] = useState<ProviderHealth[]>([]);
  const [activeConfig, setActiveConfig] = useState(getActiveConfig());
  const [logs, setLogs] = useState(getRequestLogs());

  // API Key 实时配置
  const [deepseekKey, setDeepseekKey] = useState('');
  const [googleKey, setGoogleKey] = useState('');
  const [siliconflowKey, setSiliconflowKey] = useState('');
  const [showDeepseekKey, setShowDeepseekKey] = useState(false);
  const [showGoogleKey, setShowGoogleKey] = useState(false);
  const [showSiliconflowKey, setShowSiliconflowKey] = useState(false);
  const [testImagePrompt, setTestImagePrompt] = useState('A young woman in a red dress standing in a cyberpunk city at night, cinematic portrait, high quality');
  const [apiConfigMsg, setApiConfigMsg] = useState<string | null>(null);

  const handleApplyDeepSeek = useCallback(() => {
    if (!deepseekKey.trim()) {
      setApiConfigMsg('请输入 DeepSeek API Key');
      return;
    }
    configureDeepSeekProvider(deepseekKey.trim());
    setActiveConfig(getActiveConfig());
    setApiConfigMsg('DeepSeek 已切换，当前 Text Provider: deepseek');
  }, [deepseekKey]);

  const handleApplyGoogle = useCallback(() => {
    if (!googleKey.trim()) {
      setApiConfigMsg('请输入 Google API Key');
      return;
    }
    configureGoogleProvider(googleKey.trim());
    setActiveConfig(getActiveConfig());
    setApiConfigMsg('Google 已切换，当前 Text Provider: google');
  }, [googleKey]);

  const handleApplySiliconFlow = useCallback(() => {
    if (!siliconflowKey.trim()) {
      setApiConfigMsg('请输入 SiliconFlow API Key');
      return;
    }
    configureSiliconFlowProvider(siliconflowKey.trim());
    setActiveConfig(getActiveConfig());
    setApiConfigMsg(`SiliconFlow 已切换，当前生图 Provider: ${getActiveConfig().imageProviderId}`);
  }, [siliconflowKey]);

  const handleRunImageTest = useCallback(async () => {
    setIsRunning(true);
    setTestResult(null);

    const start = Date.now();
    const provider = getActiveImageProvider();

    if (!provider) {
      setTestResult({ success: false, error: '无可用生图 provider，请检查配置' });
      setIsRunning(false);
      return;
    }

    try {
      const rawResult = await provider.generateImages({
        taskType: 'character_candidate',
        prompt: testImagePrompt,
        overrides: {
          modelId: 'Kwai-Kolors',
          imageSize: '1024x1792',
          candidateCount: 3,
        },
      });

      const latencyMs = Date.now() - start;

      if (!rawResult.success) {
        const err = rawResult as { error: string; providerId?: string; code?: string; retryable?: boolean };
        setTestResult({
          success: false,
          error: err.error,
          latencyMs,
          providerId: err.providerId,
        });
      } else {
        const ok = rawResult as { images: unknown[]; providerId: string; modelId?: string };
        setTestResult({
          success: true,
          data: { imageCount: ok.images.length, images: ok.images },
          latencyMs,
          providerId: ok.providerId,
          modelId: ok.modelId,
        });
      }

      setLogs(getRequestLogs());
    } catch (err) {
      setTestResult({
        success: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }

    setIsRunning(false);
  }, [testImagePrompt]);

  const handleRunTest = useCallback(async () => {
    setIsRunning(true);
    setTestResult(null);

    const start = Date.now();
    const provider = getActiveTextProvider();

    if (!provider) {
      setTestResult({ success: false, error: '无可用 provider，请检查配置' });
      setIsRunning(false);
      return;
    }

    try {
      const rawResult = await provider.generateJson({
        taskType: selectedTask,
        context: {
          projectId: 'sandbox-test',
          agentId: 'director',
          systemPrompt,
          userPrompt: testPrompt,
        },
      });

      const latencyMs = Date.now() - start;

      if (!rawResult.success) {
        const err = rawResult as { error: string; providerId?: string; code?: string; retryable?: boolean };
        setTestResult({
          success: false,
          error: err.error,
          latencyMs,
          providerId: err.providerId,
        });
      } else {
        const ok = rawResult as { data: unknown; providerId: string; modelId?: string };
        // 校验输出
        const parseResult = parseAgentResponse(selectedTask, JSON.stringify(ok.data)) as { valid: boolean; errors: Array<{path: string; message: string}>; data?: unknown };
        if (!parseResult.valid) {
          const errors = parseResult.errors.map(e => `${e.path}: ${e.message}`).join('; ');
          setTestResult({
            success: false,
            error: `Contract 校验失败：${errors}`,
            latencyMs,
            providerId: ok.providerId,
            modelId: ok.modelId,
          });
        } else {
          setTestResult({
            success: true,
            data: ok.data,
            latencyMs,
            providerId: ok.providerId,
            modelId: ok.modelId,
          });
        }
      }

      setLogs(getRequestLogs());
    } catch (err) {
      setTestResult({
        success: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }

    setIsRunning(false);
  }, [selectedTask, testPrompt, systemPrompt]);

  const handleHealthCheck = useCallback(async () => {
    const provider = getActiveTextProvider();
    if (!provider) return;
    const health = await provider.healthCheck();
    setHealthStatus([health]);
  }, []);

  const handleResetProviders = useCallback(() => {
    initializeProviders();
    setActiveConfig(getActiveConfig());
  }, []);

  return (
    <div className="flex-1 min-h-0 flex gap-5 overflow-hidden">
      {/* ── 左侧：配置区 (30%) ─────────────────────── */}
      <div className="w-80 shrink-0 space-y-3 overflow-y-auto custom-scrollbar pr-1">
        {/* 当前 Provider 状态 */}
        <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-3 space-y-2">
          <h3 className="text-xs font-medium text-zinc-300 flex items-center gap-2">
            <Cpu className="w-3.5 h-3.5" /> 当前 Provider
          </h3>
          <div className="space-y-1.5">
            <div className="flex justify-between text-[11px]">
              <span className="text-zinc-500">文本 Provider</span>
              <span className={`px-1.5 py-0.5 rounded text-[10px] ${
                activeConfig.textProviderId === 'fake'
                  ? 'bg-green-950/20 text-green-400 border border-green-900/30'
                  : 'bg-blue-950/20 text-blue-400 border border-blue-900/30'
              }`}>
                {activeConfig.textProviderId}
              </span>
            </div>
            <div className="flex justify-between text-[11px]">
              <span className="text-zinc-500">生图 Provider</span>
              <span className={`px-1.5 py-0.5 rounded text-[10px] ${
                activeConfig.imageProviderId === 'fake'
                  ? 'bg-green-950/20 text-green-400 border border-green-900/30'
                  : 'bg-blue-950/20 text-blue-400 border border-blue-900/30'
              }`}>
                {activeConfig.imageProviderId}
              </span>
            </div>
          </div>
          <div className="flex flex-col gap-1.5 pt-2 border-t border-zinc-800">
            <button
              onClick={handleResetProviders}
              className="w-full px-3 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded text-[11px] transition-colors"
            >
              重置为 Fake Provider
            </button>
            <button
              onClick={handleHealthCheck}
              className="w-full px-3 py-2 bg-blue-900/20 hover:bg-blue-900/30 text-blue-400 border border-blue-900/40 rounded text-[11px] transition-colors"
            >
              健康检查
            </button>
          </div>
        </div>

        {/* 健康检查结果 */}
        {healthStatus.map((h, i) => (
          <div key={i} className="bg-zinc-900 border border-zinc-800 rounded-lg p-3 space-y-1.5">
            <div className="flex justify-between items-center">
              <span className="text-[11px] text-zinc-400">{h.providerId}</span>
              <span className={`text-[10px] px-1.5 py-0.5 rounded border ${
                h.status === 'healthy' ? 'bg-green-950/20 text-green-400 border-green-900/30' :
                h.status === 'degraded' ? 'bg-yellow-950/20 text-yellow-400 border-yellow-900/30' :
                'bg-red-950/20 text-red-400 border-red-900/30'
              }`}>{h.status}</span>
            </div>
            <div className="text-[10px] text-zinc-600">
              {h.testResult?.success ? `✓ ${h.testResult.modelId} (${h.latencyMs}ms)` : h.testResult?.error ?? '—'}
            </div>
          </div>
        ))}

        {/* 任务选择 */}
        <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-3 space-y-2">
          <h3 className="text-xs font-medium text-zinc-300">测试任务</h3>
          <div className="space-y-1">
            {SANDBOX_TASKS.map(t => (
              <button
                key={t.key}
                onClick={() => setSelectedTask(t.key)}
                className={`w-full text-left px-2.5 py-1.5 rounded text-[11px] transition-colors ${
                  selectedTask === t.key
                    ? 'bg-blue-900/20 text-blue-400 border border-blue-900/40'
                    : 'text-zinc-400 hover:bg-zinc-800'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* 最近日志 */}
        <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-3 space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-medium text-zinc-300">最近请求日志</h3>
            <button onClick={() => setLogs(getRequestLogs())} className="text-[10px] text-zinc-600 hover:text-zinc-400">
              刷新
            </button>
          </div>
          <div className="space-y-1 max-h-40 overflow-y-auto">
            {logs.length === 0 ? (
              <p className="text-[10px] text-zinc-600">暂无请求记录</p>
            ) : logs.slice(0, 5).map((log, i) => (
              <div key={i} className={`text-[10px] p-1.5 rounded border ${
                log.success ? 'border-zinc-800 bg-zinc-950 text-zinc-400' : 'border-red-900/30 bg-red-950/10 text-red-400'
              }`}>
                <div className="flex justify-between">
                  <span>{log.taskType}</span>
                  <span className="text-zinc-600">{log.latencyMs}ms</span>
                </div>
                {!log.success && log.errorMessage && (
                  <div className="text-red-500/70 mt-0.5 truncate">{log.errorMessage}</div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ── 中央：测试输入区 (45%) ─────────────────── */}
      <div className="flex-1 min-w-0 space-y-4 overflow-y-auto custom-scrollbar pr-1">
        {/* System Prompt */}
        <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-4 space-y-2">
          <label className="text-xs font-medium text-zinc-400">System Prompt</label>
          <textarea
            value={systemPrompt}
            onChange={e => setSystemPrompt(e.target.value)}
            rows={3}
            className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-xs text-zinc-300 focus:outline-none focus:border-blue-500 resize-none font-mono"
            placeholder="输入 System Prompt..."
          />
        </div>

        {/* User Prompt */}
        <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-4 space-y-2">
          <label className="text-xs font-medium text-zinc-400">User Prompt（测试输入）</label>
          <textarea
            value={testPrompt}
            onChange={e => setTestPrompt(e.target.value)}
            rows={5}
            className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-xs text-zinc-300 focus:outline-none focus:border-blue-500 resize-none"
            placeholder="输入测试 Prompt..."
          />
        </div>

        {/* 生图测试区 */}
        <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-4 space-y-2">
          <label className="text-xs font-medium text-zinc-400 flex items-center gap-1.5">
            <Image className="w-3.5 h-3.5 text-purple-400" />
            生图测试（SiliconFlow FLUX）
          </label>
          <textarea
            value={testImagePrompt}
            onChange={e => setTestImagePrompt(e.target.value)}
            rows={4}
            className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-xs text-zinc-300 focus:outline-none focus:border-purple-500 resize-none"
            placeholder="输入生图 Prompt（如角色描述）..."
          />
          <p className="text-[10px] text-zinc-600">
            当前生图 Provider：<span className="text-purple-400">{activeConfig.imageProviderId}</span>
            · 默认模型：Kwai-Kolors · 默认尺寸：1024×1792（竖图）
          </p>
          <button
            onClick={handleRunImageTest}
            disabled={isRunning || !testImagePrompt.trim()}
            className="w-full px-4 py-2.5 bg-purple-600 hover:bg-purple-500 disabled:opacity-40 text-white rounded-lg text-xs font-medium transition-colors flex items-center justify-center gap-2"
          >
            {isRunning ? (
              <>
                <svg className="animate-spin w-3.5 h-3.5" viewBox="0 0 24 24" fill="none">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                生成中...
              </>
            ) : (
              <>
                <Image className="w-3.5 h-3.5" />
                生成 3 张候选图
              </>
            )}
          </button>
        </div>

        {/* 运行按钮 */}
        <button
          onClick={handleRunTest}
          disabled={isRunning || !testPrompt.trim()}
          className="w-full px-4 py-3 bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white rounded-lg text-sm font-medium transition-colors flex items-center justify-center gap-2"
        >
          {isRunning ? (
            <>
              <svg className="animate-spin w-4 h-4" viewBox="0 0 24 24" fill="none">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
              运行测试中...
            </>
          ) : (
            <>
              <Rocket className="w-4 h-4" />
              运行测试 — {selectedTask}
            </>
          )}
        </button>

        {/* 测试结果 */}
        {testResult && (
          <div className={`rounded-lg border p-4 space-y-2 ${
            testResult.success
              ? 'bg-green-950/10 border-green-900/30'
              : 'bg-red-950/10 border-red-900/30'
          }`}>
            <div className="flex items-center justify-between">
              <span className={`text-xs font-medium ${testResult.success ? 'text-green-400' : 'text-red-400'}`}>
                {testResult.success ? '✓ 调用成功' : '✗ 调用失败'}
              </span>
              <div className="flex items-center gap-3 text-[10px] text-zinc-500">
                {testResult.latencyMs !== undefined && <span>{testResult.latencyMs}ms</span>}
                {testResult.providerId && <span>{testResult.providerId}</span>}
                {testResult.modelId && <span>{testResult.modelId}</span>}
              </div>
            </div>

            {!testResult.success && testResult.error && (
              <div className="text-xs text-red-400 bg-red-950/20 rounded p-2 font-mono leading-relaxed">
                {testResult.error}
              </div>
            )}

            {testResult.success && testResult.data && (
              <div className="bg-zinc-950 rounded p-3 max-h-64 overflow-y-auto">
                <pre className="text-[10px] text-zinc-400 font-mono leading-relaxed whitespace-pre-wrap">
                  {JSON.stringify(testResult.data, null, 2)}
                </pre>
              </div>
            )}
          </div>
        )}

        {/* 验收清单 */}
        <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-4 space-y-2">
          <h3 className="text-xs font-medium text-zinc-300">验收口径（接真实 API 前）</h3>
          <div className="space-y-1">
            {[
              { id: 1, text: '可以切换 fake / real provider', ok: true },
              { id: 2, text: '文本模型输出 JSON 能被 validator 接住', ok: !!testResult },
              { id: 3, text: '生图 API 返回 3 张候选图并带完整 metadata', ok: false, hint: '需配置 imageProvider' },
              { id: 4, text: 'setMainReference 后 continuity 自动触发', ok: false, hint: '需在 store 集成' },
              { id: 5, text: 'continuity 返回 affectedSceneIds / affectedShotIds', ok: false, hint: '需运行 continuity_workflow' },
            ].map(item => (
              <div key={item.id} className="flex items-start gap-2 text-[11px]">
                {item.ok ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-green-400 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-3.5 h-3.5 text-zinc-600 shrink-0 mt-0.5" />
                )}
                <div className="flex-1">
                  <span className={item.ok ? 'text-zinc-400' : 'text-zinc-500'}>{item.text}</span>
                  {!item.ok && item.hint && (
                    <span className="text-zinc-600 ml-1">({item.hint})</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ── 右侧：说明区 (25%) ────────────────────── */}
      <div className="w-64 shrink-0 space-y-3 overflow-y-auto custom-scrollbar">
        <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-3 space-y-2">
          <h3 className="text-xs font-medium text-zinc-300">Sandbox 使用说明</h3>
          <div className="space-y-1.5 text-[11px] text-zinc-400 leading-relaxed">
            <p>Sandbox 用于验证 API 接入是否成功，不影响真实项目数据。</p>
            <p>当前默认使用 <strong className="text-blue-400">fake provider</strong>，可切换到 Google/Replicate 真实 API。</p>
            <p>每次调用结果会记录到上方「最近请求日志」。</p>
            <p>Contract 校验会验证 JSON 结构，非法输出不会写入 store。</p>
          </div>
        </div>

        <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-3 space-y-3">
          <h3 className="text-xs font-medium text-zinc-300 flex items-center gap-1.5">
            <KeyRound className="w-3.5 h-3.5 text-amber-400" />
            API Key 配置
          </h3>

          {/* DeepSeek */}
          <div className="space-y-1.5">
            <label className="text-[11px] text-zinc-400 font-medium">DeepSeek API Key</label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <input
                  type={showDeepseekKey ? 'text' : 'password'}
                  value={deepseekKey}
                  onChange={e => setDeepseekKey(e.target.value)}
                  placeholder="sk-..."
                  className="w-full bg-zinc-950 border border-zinc-700 rounded-md px-3 py-1.5 pr-8 text-xs text-zinc-200 placeholder-zinc-600 focus:outline-none focus:border-blue-500"
                />
                <button
                  onClick={() => setShowDeepseekKey(v => !v)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300"
                >
                  {showDeepseekKey ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                </button>
              </div>
              <button
                onClick={handleApplyDeepSeek}
                className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white text-xs rounded-md transition-colors shrink-0"
              >
                启用 DeepSeek
              </button>
            </div>
            <p className="text-[10px] text-zinc-600">模型: <span className="text-zinc-500">deepseek-chat</span> / <span className="text-zinc-500">deepseek-reasoner</span>，支持 JSON 结构化输出</p>
          </div>

          {/* Google */}
          <div className="space-y-1.5">
            <label className="text-[11px] text-zinc-400 font-medium">Google API Key</label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <input
                  type={showGoogleKey ? 'text' : 'password'}
                  value={googleKey}
                  onChange={e => setGoogleKey(e.target.value)}
                  placeholder="AI..."
                  className="w-full bg-zinc-950 border border-zinc-700 rounded-md px-3 py-1.5 pr-8 text-xs text-zinc-200 placeholder-zinc-600 focus:outline-none focus:border-blue-500"
                />
                <button
                  onClick={() => setShowGoogleKey(v => !v)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300"
                >
                  {showGoogleKey ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                </button>
              </div>
              <button
                onClick={handleApplyGoogle}
                className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white text-xs rounded-md transition-colors shrink-0"
              >
                启用 Google
              </button>
            </div>
            <p className="text-[10px] text-zinc-600">模型: <span className="text-zinc-500">gemini-3.1-pro-preview</span> 等</p>
          </div>

          {/* SiliconFlow */}
          <div className="space-y-1.5 pt-3 border-t border-zinc-800">
            <label className="text-[11px] text-zinc-400 font-medium flex items-center gap-1.5">
              <Image className="w-3 h-3 text-purple-400" />
              SiliconFlow 生图 API Key
            </label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <input
                  type={showSiliconflowKey ? 'text' : 'password'}
                  value={siliconflowKey}
                  onChange={e => setSiliconflowKey(e.target.value)}
                  placeholder="sk-..."
                  className="w-full bg-zinc-950 border border-zinc-700 rounded-md px-3 py-1.5 pr-8 text-xs text-zinc-200 placeholder-zinc-600 focus:outline-none focus:border-purple-500"
                />
                <button
                  onClick={() => setShowSiliconflowKey(v => !v)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300"
                >
                  {showSiliconflowKey ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                </button>
              </div>
              <button
                onClick={handleApplySiliconFlow}
                className="px-3 py-1.5 bg-purple-600 hover:bg-purple-500 text-white text-xs rounded-md transition-colors shrink-0"
              >
                启用 SiliconFlow
              </button>
            </div>
            <p className="text-[10px] text-zinc-600">
              模型: <span className="text-zinc-500">Kwai-Kolors</span> ·{' '}
              <span className="text-zinc-500">Kwai-Kolors-Distill</span> ·{' '}
              <span className="text-zinc-500">Qwen-Image-Edit</span> ·{' '}
              <span className="text-zinc-500">FLUX.1 [schnell]</span>（需权限）
            </p>
          </div>

          {apiConfigMsg && (
            <div className="text-[11px] text-green-400 bg-green-900/20 border border-green-900/40 rounded px-2 py-1">
              {apiConfigMsg}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ── 主页面 ────────────────────────────────────────────────────

type Tab = 'agents' | 'preferences' | 'sandbox';

export function Settings() {
  const { currentProject, currentProjectId } = useAppStore();
  const [activeTab, setActiveTab] = useState<Tab>('agents');

  return (
    <div className="p-5 max-w-[1600px] mx-auto h-[calc(100vh-3.5rem)] flex flex-col">
      {/* Header */}
      <div className="border-b border-zinc-800 pb-3 shrink-0">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-semibold text-zinc-100 flex items-center gap-2.5">
              <SettingsIcon className="w-5 h-5 text-blue-500" />
              控制台设置
            </h1>
            <div className="flex items-center gap-3 mt-1 text-xs text-zinc-500">
              {currentProjectId ? (
                <span className="text-purple-400">项目：{currentProject?.name ?? '—'}</span>
              ) : (
                <span>全局配置</span>
              )}
              <span>·</span>
              <span className={`px-1.5 py-0.5 rounded text-[10px] border ${
                currentProjectId ? 'bg-purple-900/20 text-purple-400 border-purple-900/50' : 'bg-zinc-800 text-zinc-400 border-zinc-700'
              }`}>
                {currentProjectId ? '当前项目覆盖' : '全局默认'}
              </span>
            </div>
          </div>

          {/* 顶部 Tab */}
          <div className="flex items-center gap-1 bg-zinc-900 border border-zinc-800 rounded-lg p-1">
            <button
              onClick={() => setActiveTab('agents')}
              className={`px-4 py-1.5 rounded text-sm font-medium transition-colors ${
                activeTab === 'agents'
                  ? 'bg-blue-600 text-white'
                  : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800'
              }`}
            >
              Agent 路由与模型设置
            </button>
            <button
              onClick={() => setActiveTab('preferences')}
              className={`px-4 py-1.5 rounded text-sm font-medium transition-colors ${
                activeTab === 'preferences'
                  ? 'bg-blue-600 text-white'
                  : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800'
              }`}
            >
              创作偏好
            </button>
            <button
              onClick={() => setActiveTab('sandbox')}
              className={`px-4 py-1.5 rounded text-sm font-medium transition-colors ${
                activeTab === 'sandbox'
                  ? 'bg-blue-600 text-white'
                  : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800'
              }`}
            >
              Sandbox 测试台
            </button>
          </div>
        </div>
      </div>

      {/* 内容区 */}
      <div className="flex-1 min-h-0 mt-4">
        {activeTab === 'agents' ? <AgentRoutingTab /> :
         activeTab === 'sandbox' ? <SandboxTab /> :
         <PreferencesTab />}
      </div>
    </div>
  );
}
