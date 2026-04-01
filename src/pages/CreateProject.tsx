/**
 * CreateProject 页面 — spec 10.2
 *
 * 核心变化：
 * - 读取 store.createProject（spec 10.2 规则）
 * - 完整字段：name, summary, entryType, brief, duration, style, outputGoal
 * - brief 允许为空（Startup 进入待补充状态）
 * - 创建成功后自动 switchProject + 跳转 /startup
 */
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Sparkles, FileText, Film, Clock, Target, Palette, BookOpen, Rocket } from 'lucide-react';
import { useAppStore } from '../store';
import { ProjectEntryType, ProjectDuration, ProjectOutputGoal } from '../types';

export function CreateProject() {
  const navigate = useNavigate();
  const { createProject } = useAppStore();

  const [formData, setFormData] = useState({
    name: '',
    summary: '',
    entryType: 'idea' as ProjectEntryType,
    brief: '',
    duration: 'short' as ProjectDuration,
    style: '',
    outputGoal: 'shot_plan' as ProjectOutputGoal,
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const project = createProject({
      name: formData.name || '未命名项目',
      summary: formData.summary,
      entryType: formData.entryType,
      brief: formData.brief,
      duration: formData.duration,
      style: formData.style,
      outputGoal: formData.outputGoal,
    });
    // store.createProject 已自动 switchProject
    navigate('/startup');
  };

  const entryTypes: { id: ProjectEntryType; label: string; desc: string; icon: React.ElementType }[] = [
    { id: 'idea',      label: '一句话创意',    desc: '从模糊想法开始',    icon: Sparkles },
    { id: 'script',    label: '已有剧本',      desc: '导入完整剧本结构',   icon: FileText },
    { id: 'novel',     label: '小说改编',      desc: '从文学作品中提炼',  icon: BookOpen },
  ];

  const durations: { id: ProjectDuration; label: string }[] = [
    { id: 'short',      label: '短片 (1-15分钟)' },
    { id: 'feature',    label: '长片 (90-120分钟)' },
    { id: 'series',     label: '剧集' },
    { id: 'commercial', label: '广告/宣传片' },
  ];

  const outputGoals: { id: ProjectOutputGoal; label: string }[] = [
    { id: 'outline',     label: '故事大纲' },
    { id: 'script',      label: '完整剧本' },
    { id: 'shot_plan',   label: '镜头计划表' },
    { id: 'storyboard',  label: '分镜草图' },
  ];

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-200 p-8 flex items-center justify-center">
      <div className="max-w-2xl w-full bg-zinc-900 border border-zinc-800 rounded-2xl p-8 shadow-2xl">
        <div className="flex items-center gap-4 mb-8">
          <button
            onClick={() => navigate('/')}
            className="p-2 hover:bg-zinc-800 rounded-full text-zinc-400 hover:text-white transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-2xl font-bold text-white">建立项目基线</h1>
            <p className="text-sm text-zinc-500 mt-1">填写基本信息，AI 将基于此生成启动骨架</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* 项目名称 */}
          <div className="space-y-2">
            <label className="block text-sm font-medium text-zinc-400">项目名称</label>
            <input
              type="text"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              placeholder="例如：赛博朋克：霓虹余烬"
              className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-4 py-3 text-white focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all"
              required
            />
          </div>

          {/* 入口类型 */}
          <div className="space-y-2">
            <label className="block text-sm font-medium text-zinc-400">入口类型</label>
            <div className="grid grid-cols-3 gap-4">
              {entryTypes.map((type) => (
                <button
                  key={type.id}
                  type="button"
                  onClick={() => setFormData({ ...formData, entryType: type.id })}
                  className={`flex flex-col items-center gap-2 p-4 rounded-xl border transition-all ${
                    formData.entryType === type.id
                      ? 'bg-blue-900/20 border-blue-500 text-blue-400'
                      : 'bg-zinc-950 border-zinc-800 text-zinc-500 hover:border-zinc-700 hover:text-zinc-300'
                  }`}
                >
                  <type.icon className="w-6 h-6" />
                  <span className="text-sm font-medium">{type.label}</span>
                  <span className="text-[10px] text-zinc-600">{type.desc}</span>
                </button>
              ))}
            </div>
          </div>

          {/* 核心 Brief */}
          <div className="space-y-2">
            <label className="block text-sm font-medium text-zinc-400">
              创意简述（Brief）
              <span className="ml-2 text-xs text-zinc-600 font-normal">必填 · AI 生成启动骨架的核心输入</span>
            </label>
            <textarea
              value={formData.brief}
              onChange={(e) => setFormData({ ...formData, brief: e.target.value })}
              placeholder="描述你的核心创意、主要角色、题材背景..."
              className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-4 py-3 text-white focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all h-32 resize-none"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-6">
            {/* 目标时长 */}
            <div className="space-y-2">
              <label className="block text-sm font-medium text-zinc-400 flex items-center gap-2">
                <Clock className="w-4 h-4" /> 目标时长
              </label>
              <select
                value={formData.duration}
                onChange={(e) => setFormData({ ...formData, duration: e.target.value as ProjectDuration })}
                className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-4 py-3 text-white focus:outline-none focus:border-blue-500 transition-all appearance-none"
              >
                {durations.map(d => (
                  <option key={d.id} value={d.id}>{d.label}</option>
                ))}
              </select>
            </div>

            {/* 输出目标 */}
            <div className="space-y-2">
              <label className="block text-sm font-medium text-zinc-400 flex items-center gap-2">
                <Target className="w-4 h-4" /> 输出目标
              </label>
              <select
                value={formData.outputGoal}
                onChange={(e) => setFormData({ ...formData, outputGoal: e.target.value as ProjectOutputGoal })}
                className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-4 py-3 text-white focus:outline-none focus:border-blue-500 transition-all appearance-none"
              >
                {outputGoals.map(g => (
                  <option key={g.id} value={g.id}>{g.label}</option>
                ))}
              </select>
            </div>
          </div>

          {/* 风格倾向 */}
          <div className="space-y-2">
            <label className="block text-sm font-medium text-zinc-400 flex items-center gap-2">
              <Palette className="w-4 h-4" /> 风格倾向
              <span className="ml-2 text-xs text-zinc-600 font-normal">可选 · 影响后续镜头和视觉生成</span>
            </label>
            <input
              type="text"
              value={formData.style}
              onChange={(e) => setFormData({ ...formData, style: e.target.value })}
              placeholder="例如：赛博朋克、黑色电影、手绘动画风..."
              className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-4 py-3 text-white focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all"
            />
          </div>

          {/* Submit */}
          <div className="pt-6 flex justify-end gap-4 border-t border-zinc-800">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="px-6 py-2.5 bg-zinc-800 hover:bg-zinc-700 text-white rounded-lg transition-colors font-medium"
            >
              取消
            </button>
            <button
              type="submit"
              className="px-6 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg transition-colors font-medium shadow-lg shadow-blue-900/20 flex items-center gap-2"
            >
              <Rocket className="w-4 h-4" />
              创建并进入工作室
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
