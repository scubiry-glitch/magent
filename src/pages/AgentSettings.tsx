/**
 * AgentSettings — Phase 5: Route-first layout
 */
import { useState } from 'react';
import { useAppStore } from '../store';
import type { AgentId, RoutingStrategy } from '../types';
import { setGlobalAgentConfigAction, setProjectAgentPolicyAction } from '../actions/agentRouteActions';

const AGENT_DESCRIPTIONS: Record<AgentId, { name: string; desc: string; icon: string }> = {
  producer:        { name: '制片人', desc: '阶段推进、状态判断、缺口识别', icon: '🎬' },
  director:        { name: '导演', desc: '风格统一、方案取舍、方向判断', icon: '🎥' },
  writer_a:        { name: '编剧A', desc: '生成和修订分场骨架', icon: '✍️' },
  writer_b:        { name: '编剧B', desc: '润色场次文本与对白', icon: '📝' },
  cinematographer:  { name: '摄影', desc: 'shot plan 生成', icon: '📷' },
  continuity:       { name: '连续性监督', desc: '检测一致性', icon: '🔍' },
};

const AGENT_IDS: AgentId[] = ['producer', 'director', 'writer_a', 'writer_b', 'cinematographer', 'continuity'];

const ROUTING_STRATEGIES = [
  { id: 'default', label: '默认（使用全局配置）' },
  { id: 'manual', label: '手动（自定义参数）' },
  { id: 'high_quality', label: '高质量（Pro 模型优先）' },
  { id: 'low_cost', label: '低成本（Flash 模型优先）' },
];

export function AgentSettings() {
  const { currentProjectId } = useAppStore();
  const [expandedAgent, setExpandedAgent] = useState<AgentId | null>(null);
  const [editingStrategy, setEditingStrategy] = useState<Record<AgentId, string>>({} as Record<AgentId, string>);

  const handleStrategyChange = (agentId: AgentId, strategy: string) => {
    setEditingStrategy(prev => ({ ...prev, [agentId]: strategy }));
    if (currentProjectId) {
      setProjectAgentPolicyAction(agentId, { strategy: strategy as RoutingStrategy });
    } else {
      if (strategy === 'high_quality') {
        setGlobalAgentConfigAction(agentId, {
          modelId: 'gemini-3.1-pro-preview',
          temperature: 0.8,
          maxTokens: 8192,
          budgetMode: 'quality',
        });
      } else if (strategy === 'low_cost') {
        setGlobalAgentConfigAction(agentId, {
          modelId: 'gemini-3.1-flash-lite-preview',
          temperature: 0.4,
          maxTokens: 4096,
          budgetMode: 'economy',
        });
      }
    }
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-200 p-8">
      <div className="max-w-5xl mx-auto space-y-8">
        <div>
          <h1 className="text-2xl font-bold text-white">Agent 路由配置</h1>
          <p className="text-sm text-zinc-500 mt-1">选择每个 Agent 的路由策略和生效范围</p>
        </div>

        {/* 6 Agent Route Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {AGENT_IDS.map(agentId => {
            const info = AGENT_DESCRIPTIONS[agentId];
            const currentStrategy = editingStrategy[agentId] ?? 'default';
            const isExpanded = expandedAgent === agentId;

            return (
              <div key={agentId}
                className={`bg-zinc-900 border rounded-xl p-5 transition-all cursor-pointer ${
                  isExpanded ? 'border-blue-500 shadow-lg shadow-blue-900/20' : 'border-zinc-800 hover:border-zinc-700'
                }`}
                onClick={() => setExpandedAgent(isExpanded ? null : agentId)}
              >
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-3">
                    <span className="text-2xl">{info.icon}</span>
                    <div>
                      <h3 className="font-semibold text-zinc-100">{info.name}</h3>
                      <p className="text-xs text-zinc-500 mt-0.5">{info.desc}</p>
                    </div>
                  </div>
                </div>
                <div className="space-y-2">
                  <div className="text-xs text-zinc-500">当前策略</div>
                  <select value={currentStrategy}
                    onChange={(e) => { e.stopPropagation(); handleStrategyChange(agentId, e.target.value); }}
                    onClick={(e) => e.stopPropagation()}
                    className="w-full bg-zinc-950 border border-zinc-700 rounded-md px-3 py-2 text-sm text-zinc-300 focus:outline-none focus:border-blue-500">
                    {ROUTING_STRATEGIES.map(s => (
                      <option key={s.id} value={s.id}>{s.label}</option>
                    ))}
                  </select>
                  <div className="flex items-center gap-2 text-xs text-zinc-600">
                    <span>全局配置</span>
                    <span className="text-zinc-700">·</span>
                    <span>当前项目可覆盖</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* 展开后的详细配置 */}
        {expandedAgent && (
          <div className="bg-zinc-900 border border-blue-500/50 rounded-xl p-6 space-y-5">
            <div className="flex items-center gap-3 border-b border-zinc-800 pb-4">
              <span className="text-2xl">{AGENT_DESCRIPTIONS[expandedAgent].icon}</span>
              <h2 className="text-lg font-semibold text-white">
                {AGENT_DESCRIPTIONS[expandedAgent].name} — 详细配置
              </h2>
            </div>
            <div className="grid grid-cols-2 gap-6">
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs text-zinc-500">模型</label>
                  <input type="text" placeholder="gemini-3.1-pro-preview"
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-zinc-300 focus:outline-none focus:border-blue-500" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs text-zinc-500">Temperature</label>
                  <input type="number" step="0.1" min="0" max="2" defaultValue="0.7"
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-zinc-300 focus:outline-none focus:border-blue-500" />
                </div>
              </div>
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs text-zinc-500">Max Tokens</label>
                  <input type="number" defaultValue="4096"
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-zinc-300 focus:outline-none focus:border-blue-500" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs text-zinc-500">Timeout (ms)</label>
                  <input type="number" defaultValue="60000"
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-md px-3 py-2 text-sm text-zinc-300 focus:outline-none focus:border-blue-500" />
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
