/**
 * AI Team 页面 — V3 Package 5 规范
 *
 * 定位：新增辅助页，不进入默认主链路
 * 功能：
 * - 团队总览（员工数、技能总数、高影响权限数）
 * - 员工卡片网格（展示能力、强项、不足）
 * - 员工详情区（角色职责、已装 Skill、最近工作记录）
 * - Skill 上传、解析、预览、装配、测试
 *
 * V3 原则：
 * - Skill 不是 prompt 贴纸，是结构化能力模块
 * - Skill 不提高权限、不改 confirmed facts
 * - Skill 生效必须经过 orchestration
 */
import React, { useState, useCallback, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Users,
  Zap,
  Shield,
  Eye,
  AlertTriangle,
  CheckCircle2,
  Upload,
  FileText,
  Wrench,
  Star,
  Clock,
  ChevronRight,
  X,
  Loader2,
  Info,
  ArrowRight,
  Target,
  TrendingUp,
  Package,
  Settings,
  Lock,
  Sparkles,
  AlertCircle,
} from 'lucide-react';
import { agentsConfig } from '../config/agents.config';
import type { AgentId } from '../types';

// ── Agent 能力维度定义 ──────────────────────────────────────
interface AgentCapability {
  dimension: string;
  score: number;      // 1-5
  label: string;
}

interface AgentCardData {
  id: AgentId;
  name: string;
  chineseName: string;
  duty: string;
  authority: string;
  authorityLabel: string;
  responsibilities: string[];
  forbiddenActions: string[];
  capabilities: AgentCapability[];
  strongPoints: string[];
  weakPoints: string[];
  experienceLevel: '初级' | '熟练' | '资深' | '专家';
  mountedSkills: string[];
  recommendedSkills: string[];
  isHighImpact: boolean;
}

// ── Agent 能力与信息映射 ─────────────────────────────────────
const AGENT_INFO_MAP: Record<AgentId, Omit<AgentCardData, 'mountedSkills' | 'recommendedSkills'>> = {
  producer: {
    id: 'producer',
    name: 'Producer',
    chineseName: '制片人',
    duty: '推进判断 · 状态评估 · 项目节奏把控',
    authority: 'recommend',
    authorityLabel: '建议',
    responsibilities: [
      '项目阶段就绪判断',
      '状态摘要与推进建议',
      'Ready check 与 gate validation',
      'Skill 兼容性评估',
    ],
    forbiddenActions: [
      '直接改写 confirmed facts',
      '跳过确认闸门',
      '强制执行高影响动作',
      '替导演做决策',
    ],
    capabilities: [
      { dimension: '结构能力', score: 4, label: '结构化输出稳定' },
      { dimension: '风险敏感度', score: 4, label: '能识别阻断项' },
      { dimension: '效率', score: 5, label: '快速给出判断' },
      { dimension: '风格判断', score: 2, label: '不擅长风格决策' },
      { dimension: '稳定性', score: 4, label: 'JSON 解析成功率高' },
    ],
    strongPoints: [
      '擅长判断项目当前阶段是否满足推进条件',
      '能快速生成状态摘要和下一步建议',
      'Skill 兼容性评估准确',
    ],
    weakPoints: [
      '不擅长风格方向决策',
      '当项目信息不完整时判断质量下降',
      '不能替导演做高影响决策',
    ],
    experienceLevel: '熟练',
    isHighImpact: false,
  },
  director: {
    id: 'director',
    name: 'Director',
    chineseName: '导演',
    duty: '风格锚定 · 方向取舍 · 导演确认',
    authority: 'confirm_gate',
    authorityLabel: '确认闸门',
    responsibilities: [
      '风格方向锚定',
      '高影响决策最终确认',
      '多方案取舍判断',
      '导出前 gate validation',
    ],
    forbiddenActions: [
      '自行生成内容（只判断不创作）',
      '跳过用户确认直接放行',
      '覆盖其他 Agent 的建议',
    ],
    capabilities: [
      { dimension: '风格判断', score: 5, label: '强于风格方向决策' },
      { dimension: '风险敏感度', score: 5, label: '严格阻断高风险' },
      { dimension: '结构能力', score: 3, label: '决策输出较简洁' },
      { dimension: '效率', score: 3, label: '需要充分信息才能决策' },
      { dimension: '稳定性', score: 4, label: '决策一致性高' },
    ],
    strongPoints: [
      '擅长在多个方案中做最终取舍',
      '严格把控高影响动作的确认闸门',
      '能基于整体风格做方向性判断',
    ],
    weakPoints: [
      '不能直接生成故事内容',
      '决策依赖充分的上下文信息',
      '不做细粒度的执行性工作',
    ],
    experienceLevel: '资深',
    isHighImpact: true,
  },
  writer_a: {
    id: 'writer_a',
    name: 'Writer A',
    chineseName: '编剧 A',
    duty: '骨架搭建 · 冲突设计 · 故事结构规划',
    authority: 'propose',
    authorityLabel: '提案',
    responsibilities: [
      '分场骨架搭建',
      '冲突设计与节奏规划',
      '故事前提与开场钩子',
      '角色弧光规划',
    ],
    forbiddenActions: [
      '直接生成润色文本',
      '做镜头语言决策',
      '决定风格走向',
    ],
    capabilities: [
      { dimension: '结构能力', score: 5, label: '故事结构设计能力强' },
      { dimension: '风格判断', score: 2, label: '风格需导演把控' },
      { dimension: '稳定性', score: 3, label: '受角色资产完整性影响大' },
      { dimension: '效率', score: 3, label: '结构化输出耗时较长' },
      { dimension: '风险敏感度', score: 3, label: '能识别结构性问题' },
    ],
    strongPoints: [
      '擅长把已明确分场拆成结构稳定的镜头草案',
      '冲突设计与节奏规划能力强',
      '角色弧光设计有深度',
    ],
    weakPoints: [
      '当角色资产不完整或风格不明确时，输出质量明显下降',
      '不擅长精细化的润色工作',
      '对镜头语言缺乏专业知识',
    ],
    experienceLevel: '熟练',
    isHighImpact: false,
  },
  writer_b: {
    id: 'writer_b',
    name: 'Writer B',
    chineseName: '编剧 B',
    duty: '润色整理 · 对白精修 · 语言节奏',
    authority: 'propose',
    authorityLabel: '提案',
    responsibilities: [
      '分场润色与精修',
      '对白语言节奏调整',
      '场景细节丰富',
      '保持核心事实不变',
    ],
    forbiddenActions: [
      '修改故事结构',
      '改变角色核心设定',
      '做方向性决策',
    ],
    capabilities: [
      { dimension: '结构能力', score: 3, label: '保持结构稳定' },
      { dimension: '风格判断', score: 3, label: '跟随既定风格' },
      { dimension: '稳定性', score: 4, label: '不改变已确认内容' },
      { dimension: '效率', score: 4, label: '润色速度快' },
      { dimension: '风险敏感度', score: 4, label: '能识别事实偏差' },
    ],
    strongPoints: [
      '能在不改变核心事实的前提下精修文本',
      '对白节奏调整自然流畅',
      '严格遵守已有设定边界',
    ],
    weakPoints: [
      '不能独立做结构设计',
      '受原文质量影响大',
      '不做方向性创新',
    ],
    experienceLevel: '熟练',
    isHighImpact: false,
  },
  cinematographer: {
    id: 'cinematographer',
    name: 'Cinematographer',
    chineseName: '摄影指导',
    duty: '镜头语言 · 景别建议 · 机位运动规划',
    authority: 'propose',
    authorityLabel: '提案',
    responsibilities: [
      '分场转镜头表生成',
      '景别设计与机位运动',
      '视觉风格落地',
      '镜头语言连续性保障',
    ],
    forbiddenActions: [
      '改写故事内容',
      '替代角色设定',
      '做导演级别的方向决策',
    ],
    capabilities: [
      { dimension: '结构能力', score: 4, label: '镜头语言设计专业' },
      { dimension: '风格判断', score: 4, label: '视觉风格落地能力强' },
      { dimension: '稳定性', score: 3, label: '受参考图质量影响' },
      { dimension: '效率', score: 4, label: '批量生成镜头效率高' },
      { dimension: '风险敏感度', score: 3, label: '能识别视觉不连贯' },
    ],
    strongPoints: [
      '擅长把分场内容翻译成专业的镜头语言',
      '景别与机位设计有电影感',
      '镜头表生成效率高',
    ],
    weakPoints: [
      '依赖清晰的主参考图',
      '角色外观描述不完整时镜头质量下降',
      '不能替代故事骨架设计',
    ],
    experienceLevel: '熟练',
    isHighImpact: false,
  },
  continuity: {
    id: 'continuity',
    name: 'Continuity',
    chineseName: '连续性监督',
    duty: '一致性检测 · 冲突识别 · 导出前阻断',
    authority: 'block',
    authorityLabel: '阻断',
    responsibilities: [
      '跨版本一致性检测',
      '角色/场景/镜头冲突识别',
      '影响范围分析',
      '导出前 gate validation',
    ],
    forbiddenActions: [
      '直接修改任何内容',
      '绕过导演确认',
      '替用户做修复决策',
    ],
    capabilities: [
      { dimension: '结构能力', score: 4, label: '跨实体一致性分析专业' },
      { dimension: '风格判断', score: 2, label: '不判断风格' },
      { dimension: '稳定性', score: 5, label: '检测准确性高' },
      { dimension: '效率', score: 3, label: '全量检查耗时' },
      { dimension: '风险敏感度', score: 5, label: '能识别阻断级风险' },
    ],
    strongPoints: [
      '能准确识别跨分场、跨角色的连续性冲突',
      '影响范围分析精细到单个镜头',
      '阻断判断准确无误',
    ],
    weakPoints: [
      '不能生成内容',
      '检测结果依赖数据完整性',
      '只识别问题，不做修复决策',
    ],
    experienceLevel: '资深',
    isHighImpact: true,
  },
};

// ── Skill 类型定义 ──────────────────────────────────────────
interface UploadedSkill {
  id: string;
  name: string;
  type: 'Task Skill' | 'Style Skill' | 'Evaluation Skill' | 'Constraint Skill';
  description: string;
  fileName: string;
  compatibleAgents: string[];
  enhancementPoints: string[];
  risks: string[];
  isRecommendationOnly: boolean;
  affectsHighImpact: boolean;
  rawContent: string;
  testModeResult?: {
    status: 'passed' | 'failed' | 'pending';
    message?: string;
  };
}

// ── 能力雷达图组件（简化版）────────────────────────────────
function CapabilityRadar({ capabilities }: { capabilities: AgentCapability[] }) {
  const maxScore = 5;
  return (
    <div className="space-y-1.5">
      {capabilities.map(cap => (
        <div key={cap.dimension} className="flex items-center gap-2">
          <div className="w-16 text-[10px] text-zinc-500 shrink-0">{cap.dimension}</div>
          <div className="flex-1 h-1.5 bg-zinc-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-blue-500 rounded-full transition-all"
              style={{ width: `${(cap.score / maxScore) * 100}%` }}
            />
          </div>
          <div className="w-6 text-[10px] text-zinc-400 text-right shrink-0">{cap.score}</div>
        </div>
      ))}
    </div>
  );
}

// ── 经验等级徽章 ─────────────────────────────────────────────
function ExperienceBadge({ level }: { level: string }) {
  const config: Record<string, { color: string; stars: number }> = {
    '初级': { color: 'bg-zinc-800 text-zinc-400', stars: 1 },
    '熟练': { color: 'bg-blue-900/30 text-blue-400', stars: 2 },
    '资深': { color: 'bg-purple-900/30 text-purple-400', stars: 3 },
    '专家': { color: 'bg-amber-900/30 text-amber-400', stars: 4 },
  };
  const c = config[level] ?? config['初级'];
  return (
    <span className={`text-[10px] px-1.5 py-0.5 rounded border font-medium ${c.color}`}>
      {'★'.repeat(c.stars)}{'☆'.repeat(4 - c.stars)} {level}
    </span>
  );
}

// ── 技能槽组件 ──────────────────────────────────────────────
function SkillSlots({ skills, maxSlots = 4 }: { skills: string[]; maxSlots?: number }) {
  const slots = Array.from({ length: maxSlots }, (_, i) => skills[i] ?? null);
  return (
    <div className="flex flex-wrap gap-1">
      {slots.map((skill, i) => (
        <span
          key={i}
          className={`text-[10px] px-1.5 py-0.5 rounded border ${
            skill
              ? 'bg-blue-900/20 text-blue-400 border-blue-900/40'
              : 'bg-zinc-900 text-zinc-700 border-zinc-800'
          }`}
        >
          {skill ?? '空槽位'}
        </span>
      ))}
    </div>
  );
}

// ── 高影响权限指示器 ─────────────────────────────────────────
function HighImpactIndicator({ isHigh }: { isHigh: boolean }) {
  if (!isHigh) return null;
  return (
    <span className="flex items-center gap-1 text-[10px] text-red-400 bg-red-950/20 border border-red-900/30 px-1.5 py-0.5 rounded">
      <Shield className="w-3 h-3" />
      高影响权限
    </span>
  );
}

// ── Skill 上传解析组件 ────────────────────────────────────────
interface SkillUploadPanelProps {
  onSkillParsed: (skill: UploadedSkill) => void;
  uploadedSkills: UploadedSkill[];
}

function SkillUploadPanel({ onSkillParsed, uploadedSkills }: SkillUploadPanelProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const parseSkillFile = useCallback(async (file: File): Promise<UploadedSkill | null> => {
    setIsParsing(true);
    setParseError(null);

    try {
      const content = await file.text();
      const ext = file.name.split('.').pop()?.toLowerCase();
      let parsed: Partial<UploadedSkill> = {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        name: file.name.replace(/\.[^.]+$/, ''),
        fileName: file.name,
        rawContent: content,
      };

      if (ext === 'json') {
        const json = JSON.parse(content);
        parsed = { ...parsed, ...json };
      } else {
        // 解析 Markdown / TXT
        const lines = content.split('\n');
        const titleMatch = content.match(/^#\s+(.+)/m);
        const typeMatch = content.match(/type[:：]\s*(task|style|evaluation|constraint)/i);
        const descMatch = content.match(/(?:description|描述|说明)[:：]\s*([^\n]+)/i);
        parsed.name = titleMatch?.[1] ?? parsed.name;
        parsed.type = typeMatch?.[1] === 'style' ? 'Style Skill'
          : typeMatch?.[1] === 'evaluation' ? 'Evaluation Skill'
          : typeMatch?.[1] === 'constraint' ? 'Constraint Skill'
          : 'Task Skill';
        parsed.description = descMatch?.[1] ?? '未提供描述';
        parsed.compatibleAgents = [];
        parsed.enhancementPoints = ['增强输出质量'];
        parsed.risks = ['需测试验证'];
        parsed.isRecommendationOnly = false;
        parsed.affectsHighImpact = false;
      }

      const skill: UploadedSkill = {
        id: parsed.id ?? `${Date.now()}`,
        name: parsed.name ?? '未命名 Skill',
        type: parsed.type ?? 'Task Skill',
        description: parsed.description ?? '',
        fileName: parsed.fileName ?? file.name,
        compatibleAgents: parsed.compatibleAgents ?? [],
        enhancementPoints: parsed.enhancementPoints ?? [],
        risks: parsed.risks ?? [],
        isRecommendationOnly: parsed.isRecommendationOnly ?? false,
        affectsHighImpact: parsed.affectsHighImpact ?? false,
        rawContent: content,
      };

      return skill;
    } catch (err) {
      setParseError(err instanceof Error ? err.message : '解析失败');
      return null;
    } finally {
      setIsParsing(false);
    }
  }, []);

  const handleDrop = useCallback(async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files[0];
    if (!file) return;
    const skill = await parseSkillFile(file);
    if (skill) onSkillParsed(skill);
  }, [parseSkillFile, onSkillParsed]);

  const handleFileSelect = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const skill = await parseSkillFile(file);
    if (skill) onSkillParsed(skill);
    e.target.value = '';
  }, [parseSkillFile, onSkillParsed]);

  return (
    <div className="space-y-3">
      <div
        className={`border-2 border-dashed rounded-lg p-6 text-center transition-colors ${
          isDragging
            ? 'border-blue-500 bg-blue-950/20'
            : 'border-zinc-700 hover:border-zinc-600'
        }`}
        onDragOver={e => { e.preventDefault(); setIsDragging(true); }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
      >
        <Upload className={`w-8 h-8 mx-auto mb-2 ${isDragging ? 'text-blue-400' : 'text-zinc-600'}`} />
        <p className="text-sm text-zinc-300">拖拽 Skill 文件到这里，或</p>
        <button
          onClick={() => fileInputRef.current?.click()}
          disabled={isParsing}
          className="mt-2 px-4 py-1.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white rounded text-xs font-medium transition-colors"
        >
          {isParsing ? <Loader2 className="w-4 h-4 animate-spin inline" /> : '选择文件'}
        </button>
        <p className="text-[10px] text-zinc-600 mt-2">支持 .md / .json / .txt</p>
        <input ref={fileInputRef} type="file" accept=".md,.json,.txt" className="hidden" onChange={handleFileSelect} />
        {parseError && (
          <p className="text-xs text-red-400 mt-2">{parseError}</p>
        )}
      </div>

      {/* 已上传的 Skill 列表 */}
      {uploadedSkills.length > 0 && (
        <div className="space-y-2">
          <div className="text-[10px] text-zinc-600 uppercase tracking-wider">已上传 ({uploadedSkills.length})</div>
          {uploadedSkills.map(skill => (
            <div key={skill.id} className="flex items-center justify-between px-3 py-2 bg-zinc-950 rounded border border-zinc-800">
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                <span className="text-xs text-zinc-300 truncate">{skill.name}</span>
                <span className="text-[10px] text-zinc-600 shrink-0">{skill.type}</span>
              </div>
              <span className={`text-[10px] shrink-0 ${
                skill.isRecommendationOnly ? 'text-yellow-400' : 'text-green-400'
              }`}>
                {skill.isRecommendationOnly ? '建议型' : '有效'}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Agent 详情抽屉 ─────────────────────────────────────────────
interface AgentDetailDrawerProps {
  agent: AgentCardData;
  onClose: () => void;
  onEquipSkill: (skillId: string) => void;
  uploadedSkills: UploadedSkill[];
}

function AgentDetailDrawer({ agent, onClose, onEquipSkill, uploadedSkills }: AgentDetailDrawerProps) {
  const compatibleSkills = uploadedSkills.filter(s =>
    s.compatibleAgents.includes(agent.id) || s.compatibleAgents.length === 0
  );

  return (
    <div className="fixed inset-0 z-50 flex">
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div className="relative ml-auto w-[480px] h-full bg-zinc-900 border-l border-zinc-800 overflow-y-auto custom-scrollbar">
        {/* Header */}
        <div className="sticky top-0 bg-zinc-900 border-b border-zinc-800 p-4 flex items-center justify-between z-10">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-semibold text-zinc-100">{agent.chineseName}</h2>
              <ExperienceBadge level={agent.experienceLevel} />
              <HighImpactIndicator isHigh={agent.isHighImpact} />
            </div>
            <div className="text-xs text-zinc-500 mt-0.5">{agent.duty}</div>
          </div>
          <button onClick={onClose} className="p-1.5 hover:bg-zinc-800 rounded transition-colors">
            <X className="w-4 h-4 text-zinc-500" />
          </button>
        </div>

        <div className="p-4 space-y-5">
          {/* 权限等级 */}
          <div className="bg-zinc-950 rounded-lg border border-zinc-800 p-3">
            <div className="text-[10px] text-zinc-600 uppercase tracking-wider mb-2">权限等级</div>
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-blue-400" />
              <span className="text-sm text-zinc-200">{agent.authorityLabel}</span>
              <span className="text-xs text-zinc-500">— {agent.authority}</span>
            </div>
            <div className="text-[10px] text-zinc-600 mt-1.5 leading-relaxed">
              {agent.authority === 'recommend' && '只能生成建议，不能直接触发动作'}
              {agent.authority === 'propose' && '生成提案，需要其他 Agent 或用户确认'}
              {agent.authority === 'confirm_gate' && '高影响动作必须经过此 Agent 确认'}
              {agent.authority === 'block' && '能阻断导出，具备导出前验证权限'}
            </div>
          </div>

          {/* 能力雷达 */}
          <div className="bg-zinc-950 rounded-lg border border-zinc-800 p-3">
            <div className="text-[10px] text-zinc-600 uppercase tracking-wider mb-3">能力维度</div>
            <CapabilityRadar capabilities={agent.capabilities} />
          </div>

          {/* 强项 / 不足 */}
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-green-950/10 border border-green-900/20 rounded-lg p-3">
              <div className="text-[10px] text-green-400/70 uppercase tracking-wider mb-2 flex items-center gap-1">
                <TrendingUp className="w-3 h-3" />
                强项
              </div>
              <ul className="space-y-1">
                {agent.strongPoints.map((pt, i) => (
                  <li key={i} className="text-[11px] text-zinc-400 leading-relaxed">· {pt}</li>
                ))}
              </ul>
            </div>
            <div className="bg-orange-950/10 border border-orange-900/20 rounded-lg p-3">
              <div className="text-[10px] text-orange-400/70 uppercase tracking-wider mb-2 flex items-center gap-1">
                <AlertTriangle className="w-3 h-3" />
                不足
              </div>
              <ul className="space-y-1">
                {agent.weakPoints.map((pt, i) => (
                  <li key={i} className="text-[11px] text-zinc-400 leading-relaxed">· {pt}</li>
                ))}
              </ul>
            </div>
          </div>

          {/* 职责 */}
          <div className="bg-zinc-950 rounded-lg border border-zinc-800 p-3">
            <div className="text-[10px] text-zinc-600 uppercase tracking-wider mb-2">职责</div>
            <div className="space-y-1">
              {agent.responsibilities.map((r, i) => (
                <div key={i} className="flex items-start gap-1.5 text-[11px] text-zinc-400">
                  <CheckCircle2 className="w-3 h-3 text-blue-400 shrink-0 mt-0.5" />
                  {r}
                </div>
              ))}
            </div>
          </div>

          {/* 禁止做的事 */}
          <div className="bg-red-950/10 border border-red-900/20 rounded-lg p-3">
            <div className="text-[10px] text-red-400/70 uppercase tracking-wider mb-2 flex items-center gap-1">
              <Lock className="w-3 h-3" />
              禁止做的事
            </div>
            <div className="space-y-1">
              {agent.forbiddenActions.map((f, i) => (
                <div key={i} className="flex items-start gap-1.5 text-[11px] text-zinc-400">
                  <X className="w-3 h-3 text-red-400/60 shrink-0 mt-0.5" />
                  {f}
                </div>
              ))}
            </div>
          </div>

          {/* 当前已装技能 */}
          <div className="bg-zinc-950 rounded-lg border border-zinc-800 p-3">
            <div className="text-[10px] text-zinc-600 uppercase tracking-wider mb-2">已装技能</div>
            <SkillSlots skills={agent.mountedSkills} />
          </div>

          {/* 推荐补强 Skill */}
          <div className="bg-zinc-950 rounded-lg border border-zinc-800 p-3">
            <div className="text-[10px] text-zinc-600 uppercase tracking-wider mb-2 flex items-center gap-1">
              <Sparkles className="w-3 h-3" />
              推荐补强
            </div>
            <div className="flex flex-wrap gap-1">
              {agent.recommendedSkills.map(skill => (
                <span key={skill} className="text-[10px] px-1.5 py-0.5 bg-purple-900/20 text-purple-400 border border-purple-900/40 rounded">
                  {skill}
                </span>
              ))}
            </div>
          </div>

          {/* 装配 Skill */}
          {compatibleSkills.length > 0 && (
            <div className="bg-zinc-950 rounded-lg border border-zinc-800 p-3">
              <div className="text-[10px] text-zinc-600 uppercase tracking-wider mb-2 flex items-center gap-1">
                <Wrench className="w-3 h-3" />
                可装配到此员工
              </div>
              <div className="space-y-2">
                {compatibleSkills.map(skill => (
                  <div key={skill.id} className="flex items-center justify-between">
                    <div className="min-w-0">
                      <div className="text-xs text-zinc-300">{skill.name}</div>
                      <div className="text-[10px] text-zinc-500">{skill.type}</div>
                    </div>
                    <button
                      onClick={() => onEquipSkill(skill.id)}
                      className="px-2.5 py-1 bg-blue-600 hover:bg-blue-500 text-white rounded text-[10px] font-medium shrink-0 transition-colors"
                    >
                      装配
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ── 主页面 ────────────────────────────────────────────────────
export function AITeam() {
  const navigate = useNavigate();
  const [selectedAgentId, setSelectedAgentId] = useState<AgentId | null>(null);
  const [uploadedSkills, setUploadedSkills] = useState<UploadedSkill[]>([]);
  const [agentMountedSkills, setAgentMountedSkills] = useState<Record<AgentId, string[]>>({
    producer: ['readiness_check'],
    director: ['director_reconfirm_decision'],
    writer_a: ['scene_outline_generation'],
    writer_b: ['scene_text_polish'],
    cinematographer: ['shot_plan_generation'],
    continuity: ['impact_analysis', 'repair_scope_planning', 'export_gate_validation'],
  });

  const agentIds = Object.keys(agentsConfig) as AgentId[];

  // 构建完整 Agent 数据
  const agentCards: AgentCardData[] = useMemo(() => {
    return agentIds.map(id => ({
      ...AGENT_INFO_MAP[id],
      mountedSkills: agentMountedSkills[id] ?? [],
      recommendedSkills: id === 'writer_a' ? ['scene_outline_generation']
        : id === 'cinematographer' ? ['shot_plan_generation']
        : id === 'continuity' ? ['impact_analysis', 'repair_scope_planning']
        : [],
    }));
  }, [agentIds, agentMountedSkills]);

  const totalSkills = Object.values(agentMountedSkills).flat().length;
  const highImpactAgents = agentCards.filter(a => a.isHighImpact).length;
  const activeSkills = uploadedSkills.filter(s => !s.isRecommendationOnly).length;

  const selectedAgent = selectedAgentId
    ? agentCards.find(a => a.id === selectedAgentId) ?? null
    : null;

  const handleSkillParsed = useCallback((skill: UploadedSkill) => {
    setUploadedSkills(prev => {
      if (prev.find(s => s.id === skill.id)) return prev;
      return [...prev, skill];
    });
  }, []);

  const handleEquipSkill = useCallback((skillId: string) => {
    if (!selectedAgentId) return;
    const skill = uploadedSkills.find(s => s.id === skillId);
    if (!skill) return;

    setAgentMountedSkills(prev => ({
      ...prev,
      [selectedAgentId]: [...(prev[selectedAgentId] ?? []), skill.name],
    }));
  }, [selectedAgentId, uploadedSkills]);

  return (
    <div className="p-5 max-w-[1400px] mx-auto h-[calc(100vh-3.5rem)] flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-zinc-800 pb-3 shrink-0">
        <div>
          <h1 className="text-xl font-semibold text-zinc-100 flex items-center gap-2.5">
            <Users className="w-5 h-5 text-blue-500" />
            AI 员工中心
          </h1>
          <p className="text-xs text-zinc-500 mt-1">管理你的 AI 团队成员与技能装配</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => navigate('/roundtable')}
            className="px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded border border-zinc-700 text-xs transition-colors flex items-center gap-1.5"
          >
            <Target className="w-3.5 h-3.5" />
            发起讨论
          </button>
          <button
            onClick={() => navigate('/settings')}
            className="px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded border border-zinc-700 text-xs transition-colors flex items-center gap-1.5"
          >
            <Settings className="w-3.5 h-3.5" />
            全局配置
          </button>
        </div>
      </div>

      {/* 团队总览 */}
      <div className="grid grid-cols-4 gap-3 mt-4 shrink-0">
        {[
          { label: '当前员工', value: agentIds.length, icon: Users, color: 'text-blue-400' },
          { label: '已装配技能', value: totalSkills, icon: Wrench, color: 'text-purple-400' },
          { label: '上传的 Skill', value: uploadedSkills.length, icon: Upload, color: 'text-green-400' },
          { label: '高影响权限员工', value: highImpactAgents, icon: Shield, color: 'text-red-400' },
        ].map(({ label, value, icon: Icon, color }) => (
          <div key={label} className="bg-zinc-900 border border-zinc-800 rounded-lg p-3 flex items-center gap-3">
            <Icon className={`w-5 h-5 ${color} shrink-0`} />
            <div>
              <div className={`text-lg font-semibold ${color}`}>{value}</div>
              <div className="text-[10px] text-zinc-500">{label}</div>
            </div>
          </div>
        ))}
      </div>

      {/* 布局：左侧员工卡片 | 右侧 Skill 上传 */}
      <div className="flex-1 min-h-0 flex gap-5 mt-4 overflow-hidden">
        {/* 左：员工卡片网格 */}
        <div className="flex-1 min-w-0 overflow-y-auto custom-scrollbar">
          <div className="text-[10px] text-zinc-600 uppercase tracking-wider mb-3">员工卡片</div>
          <div className="grid grid-cols-3 gap-3">
            {agentCards.map(agent => (
              <button
                key={agent.id}
                onClick={() => setSelectedAgentId(agent.id)}
                className="bg-zinc-900 border border-zinc-800 hover:border-zinc-700 rounded-lg p-3 text-left transition-all group"
              >
                {/* 卡片头部 */}
                <div className="flex items-start justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-md bg-zinc-800 flex items-center justify-center shrink-0">
                      <span className="text-sm font-bold text-zinc-400">{agent.chineseName[0]}</span>
                    </div>
                    <div>
                      <div className="text-sm font-medium text-zinc-200">{agent.chineseName}</div>
                      <div className="text-[10px] text-zinc-500">{agent.name}</div>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-zinc-600 group-hover:text-zinc-400 transition-colors shrink-0" />
                </div>

                {/* 权限 */}
                <div className="flex items-center gap-1.5 mb-2">
                  <HighImpactIndicator isHigh={agent.isHighImpact} />
                  <span className={`text-[10px] px-1.5 py-0.5 rounded border ${
                    agent.authority === 'block' ? 'bg-red-950/20 text-red-400 border-red-900/30'
                    : agent.authority === 'confirm_gate' ? 'bg-orange-950/20 text-orange-400 border-orange-900/30'
                    : agent.authority === 'propose' ? 'bg-blue-950/20 text-blue-400 border-blue-900/30'
                    : 'bg-zinc-800 text-zinc-400 border-zinc-700'
                  }`}>
                    {agent.authorityLabel}
                  </span>
                </div>

                {/* 能力雷达 */}
                <div className="mb-2">
                  <CapabilityRadar capabilities={agent.capabilities.slice(0, 3)} />
                </div>

                {/* 技能槽 */}
                <div className="flex items-center justify-between">
                  <SkillSlots skills={agent.mountedSkills} maxSlots={3} />
                  <ExperienceBadge level={agent.experienceLevel} />
                </div>

                {/* 强项预览 */}
                <div className="mt-2 text-[10px] text-zinc-500 leading-relaxed line-clamp-1">
                  强项：{agent.strongPoints[0]}
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* 右：Skill 上传与装配 */}
        <div className="w-80 shrink-0 overflow-y-auto custom-scrollbar space-y-4">
          <div className="text-[10px] text-zinc-600 uppercase tracking-wider">Skill 上传</div>

          {/* Skill 上传区 */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-4">
            <div className="flex items-center gap-2 mb-3">
              <Upload className="w-4 h-4 text-blue-400" />
              <span className="text-sm font-medium text-zinc-200">上传 Skill</span>
            </div>
            <p className="text-[10px] text-zinc-500 leading-relaxed mb-3">
              Skill 不是 prompt 贴纸，是结构化能力模块。上传后经过解析、预览、测试，再装配到员工。
            </p>
            <SkillUploadPanel
              onSkillParsed={handleSkillParsed}
              uploadedSkills={uploadedSkills}
            />
          </div>

          {/* Skill 规范说明 */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-4 space-y-2">
            <div className="text-[10px] text-zinc-600 uppercase tracking-wider flex items-center gap-1">
              <Info className="w-3 h-3" />
              Skill 规范
            </div>
            {[
              'Skill 不提高权限，不改 confirmed facts',
              'Skill 只影响执行策略和评估质量',
              'Skill 生效必须经过 orchestration',
              '高影响 Skill 需走确认闸门',
              'Skill 分类：Task / Style / Evaluation / Constraint',
              '支持上传 .md / .json / .txt',
            ].map((rule, i) => (
              <div key={i} className="flex items-start gap-1.5 text-[10px] text-zinc-500 leading-relaxed">
                <CheckCircle2 className="w-3 h-3 text-green-500/60 shrink-0 mt-0.5" />
                {rule}
              </div>
            ))}
          </div>

          {/* V3 装配规则 */}
          <div className="bg-orange-950/10 border border-orange-900/20 rounded-lg p-4 space-y-2">
            <div className="text-[10px] text-orange-400/70 uppercase tracking-wider flex items-center gap-1">
              <AlertCircle className="w-3 h-3" />
              V3 装配规则
            </div>
            {[
              'Skill 装配走 skill_equip_review_flow',
              '装配后进入测试模式',
              '用户确认后才正式生效',
              'Skill 不能绕过确认闸门',
              'Skill 不能直接污染 confirmed facts',
            ].map((rule, i) => (
              <div key={i} className="flex items-start gap-1.5 text-[10px] text-zinc-500 leading-relaxed">
                <ArrowRight className="w-3 h-3 text-orange-500/60 shrink-0 mt-0.5" />
                {rule}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Agent 详情抽屉 */}
      {selectedAgent && (
        <AgentDetailDrawer
          agent={selectedAgent}
          onClose={() => setSelectedAgentId(null)}
          onEquipSkill={handleEquipSkill}
          uploadedSkills={uploadedSkills}
        />
      )}
    </div>
  );
}
