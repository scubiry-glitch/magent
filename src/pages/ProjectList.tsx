/**
 * ProjectList 页面 — Phase 2 规范重构
 *
 * - continue latest = resolve latest -> switchProject -> navigate
 * - 项目卡常驻显示操作按钮
 * - 显示 phase / status / continuityState / updatedAt
 */
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Play, Clock, Archive, FolderOpen, ChevronRight, AlertTriangle } from 'lucide-react';
import { useAppStore } from '../store';
import { PersistenceStatusBanner } from '../components/v6/PersistenceStatusBanner';
import { ProjectFileActions } from '../components/v6/ProjectFileActions';
import { safeSwitchProject } from '../actions/projectActions';
import { ProjectStatus, ContinuityState } from '../types';

const statusConfig: Record<ProjectStatus, { label: string; color: string }> = {
  draft:           { label: '草案中', color: 'bg-zinc-800 text-zinc-400 border-zinc-700' },
  in_progress:     { label: '推进中', color: 'bg-blue-900/30 text-blue-400 border-blue-900/50' },
  review_pending:  { label: '待复核', color: 'bg-orange-900/30 text-orange-400 border-orange-900/50' },
  blocked:         { label: '已阻断', color: 'bg-red-900/30 text-red-400 border-red-900/50' },
  ready_for_export:{ label: '可导出', color: 'bg-green-900/30 text-green-400 border-green-900/50' },
  archived:        { label: '已归档', color: 'bg-zinc-900 text-zinc-600 border-zinc-800' },
};

const continuityConfig: Record<ContinuityState, { label: string; color: string }> = {
  normal:                  { label: '正常', color: 'text-green-400' },
  minor_deviation:          { label: '轻微偏离', color: 'text-yellow-400' },
  major_deviation:          { label: '明显偏离', color: 'text-orange-400' },
  conflict:                { label: '存在冲突', color: 'text-red-400' },
  processed_pending_confirm:{ label: '已处理待确认', color: 'text-blue-400' },
};

export function ProjectList() {
  const navigate = useNavigate();
  const { projects, archiveProject, currentProjectId, currentProject } = useAppStore();

  const handleEnterProject = (id: string) => {
    const result = safeSwitchProject(id);
    if (result.success) {
      navigate('/startup');
    }
  };

  const handleContinueLatest = () => {
    const sorted = [...projects]
      .filter(p => p.status !== 'archived')
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
    const latest = sorted[0];
    if (latest) {
      handleEnterProject(latest.id);
    } else {
      navigate('/create');
    }
  };

  const handleArchive = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    archiveProject(id);
  };

  const activeProjects = projects.filter(p => p.status !== 'archived');

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-200 p-8">
      <div className="max-w-6xl mx-auto space-y-8">

        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-white tracking-tight">虚拟导演工作室</h1>
            <p className="text-zinc-400 mt-2">
              {activeProjects.length === 0 ? '开始您的第一个影视创作项目' : `共 ${activeProjects.length} 个项目`}
            </p>
          </div>
          <div className="flex items-center gap-4">
            {activeProjects.length > 0 && (
              <button onClick={handleContinueLatest}
                className="flex items-center gap-2 px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-white rounded-lg transition-colors text-sm font-medium">
                <Play className="w-4 h-4" />
                继续最近项目
              </button>
            )}
            <button onClick={() => navigate('/create')}
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg transition-colors text-sm font-medium shadow-lg shadow-blue-900/20">
              <Plus className="w-4 h-4" />
              新建项目
            </button>
          </div>
        </div>

        {/* V6: 持久化状态 — 仅当有当前项目时显示 */}
        {currentProjectId && currentProject && (
          <div className="space-y-3">
            <PersistenceStatusBanner />
            <ProjectFileActions />
          </div>
        )}

        {/* 风险提示 */}
        {projects.some(p => p.continuityState === 'conflict' || p.continuityState === 'major_deviation') && (
          <div className="bg-orange-950/20 border border-orange-900/50 rounded-lg px-4 py-3 flex items-center gap-3 text-sm text-orange-400">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            部分项目存在未处理的连续性问题，请前往处理后再进行正式导出。
          </div>
        )}

        {/* 空态 */}
        {activeProjects.length === 0 && (
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-12 text-center space-y-4">
            <div className="w-16 h-16 rounded-full bg-zinc-800 flex items-center justify-center mx-auto">
              <FolderOpen className="w-8 h-8 text-zinc-600" />
            </div>
            <div>
              <h3 className="text-lg font-medium text-zinc-300">还没有项目</h3>
              <p className="text-sm text-zinc-500 mt-1">创建您的第一个项目，开始使用 AI 导演工作室。</p>
            </div>
            <button onClick={() => navigate('/create')}
              className="px-6 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-sm font-medium transition-colors shadow-lg shadow-blue-900/20 inline-flex items-center gap-2">
              <Plus className="w-4 h-4" />
              创建第一个项目
            </button>
          </div>
        )}

        {/* 项目网格 */}
        {activeProjects.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {activeProjects.map((project) => {
              const sc = statusConfig[project.status] ?? statusConfig.draft;
              const cc = continuityConfig[project.continuityState] ?? continuityConfig.normal;
              const isActive = project.id === currentProjectId;

              return (
                <div key={project.id}
                  className={`bg-zinc-900 border rounded-xl p-6 flex flex-col transition-all group relative overflow-hidden cursor-pointer ${
                    isActive ? 'border-blue-500/50 shadow-[0_0_20px_rgba(59,130,246,0.1)]' : 'border-zinc-800 hover:border-zinc-700'
                  }`}
                  onClick={() => handleEnterProject(project.id)}
                >
                  {/* 左侧状态条 */}
                  <div className="absolute left-0 top-0 bottom-0 w-1 rounded-l-xl" style={{
                    background: isActive ? '#3b82f6' :
                      project.status === 'blocked' ? '#ef4444' :
                      project.status === 'ready_for_export' ? '#22c55e' :
                      project.status === 'archived' ? '#52525b' : '#3f3f46'
                  }} />

                  <div className="flex justify-between items-start mb-4 pl-2">
                    <div className="flex-1 min-w-0">
                      {isActive && (
                        <div className="text-[10px] text-blue-400 font-medium mb-1 uppercase tracking-wider">当前项目</div>
                      )}
                      <h3 className="text-lg font-semibold text-zinc-100 group-hover:text-blue-400 transition-colors line-clamp-1">
                        {project.name}
                      </h3>
                    </div>
                    <button onClick={(e) => handleArchive(e, project.id)}
                      className="p-1.5 text-zinc-500 hover:text-orange-400 hover:bg-orange-400/10 rounded-md transition-colors shrink-0"
                      title="归档项目">
                      <Archive className="w-4 h-4" />
                    </button>
                  </div>

                  <p className="text-sm text-zinc-400 mb-5 line-clamp-2 flex-1 pl-2">
                    {project.summary || '暂无简介'}
                  </p>

                  {/* 标签 */}
                  <div className="flex flex-wrap gap-1.5 mb-4 pl-2">
                    <span className={`text-[10px] px-2 py-0.5 rounded-full border font-medium ${sc.color}`}>{sc.label}</span>
                    <span className={`text-[10px] px-2 py-0.5 rounded-full ${cc.color}`}>
                      连续性: {cc.label}
                    </span>
                    {project.exportFinalCount && project.exportFinalCount > 0 && (
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-green-900/30 text-green-400">
                        已导出 {project.exportFinalCount} 次
                      </span>
                    )}
                  </div>

                  {/* 底部 */}
                  <div className="flex items-center justify-between pt-4 border-t border-zinc-800/50 pl-2">
                    <div className="flex items-center gap-1.5 text-xs text-zinc-500">
                      <FolderOpen className="w-3.5 h-3.5" />
                      <span>{project.phase}</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-xs text-zinc-500">
                      <Clock className="w-3.5 h-3.5" />
                      <span>{new Date(project.updatedAt).toLocaleString('zh-CN', { hour12: false })}</span>
                    </div>
                  </div>

                  {/* 操作按钮（常驻） */}
                  <div className="mt-3 pt-3 border-t border-zinc-800/50 pl-2 flex items-center justify-between">
                    <div className="text-xs text-zinc-600">{project.entryType} · {project.duration}</div>
                    <button
                      className={`flex items-center gap-1 text-xs font-medium px-3 py-1.5 rounded-md transition-colors ${
                        isActive
                          ? 'bg-blue-900/30 text-blue-400'
                          : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-300'
                      }`}
                    >
                      进入项目
                      <ChevronRight className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
