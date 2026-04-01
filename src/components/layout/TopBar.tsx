/**
 * TopBar 组件 — 适配 V0.2 Store
 */
import React, { useState, useRef, useEffect } from 'react';
import { useAppStore } from '../../store';
import { Download, LayoutDashboard, MessageSquare, ArrowLeft, ChevronDown, FolderOpen, Clock } from 'lucide-react';
import { cn } from '../../lib/utils';
import { useNavigate } from 'react-router-dom';

export function TopBar() {
  const { currentProject, currentProjectId, projects, switchProject, setProjectMode } = useAppStore();
  const navigate = useNavigate();
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSwitchProject = (id: string) => {
    if (id === currentProjectId) {
      setIsDropdownOpen(false);
      return;
    }
    switchProject(id);
    setIsDropdownOpen(false);
  };

  const phaseLabels: Record<string, string> = {
    startup: 'AI启动',
    characters: '角色设定',
    story: '故事开发',
    shots: '镜头计划',
    continuity: '连续性与版本',
    delivery: '交付包',
  };

  const statusLabels: Record<string, string> = {
    draft: '草案中',
    in_progress: '推进中',
    review_pending: '待复核',
    blocked: '已阻断',
    ready_for_export: '可导出',
    archived: '已归档',
  };

  const continuityLabels: Record<string, string> = {
    normal: '正常',
    minor_deviation: '轻微偏离',
    major_deviation: '明显偏离',
    conflict: '存在冲突',
    processed_pending_confirm: '已处理待确认',
  };

  return (
    <div className="h-14 border-b border-zinc-800 bg-zinc-950 flex items-center justify-between px-4 text-zinc-100 relative z-50">
      <div className="flex items-center gap-4">
        <button
          onClick={() => navigate('/')}
          className="flex items-center gap-1.5 p-1.5 hover:bg-zinc-800 rounded-md text-zinc-400 hover:text-white transition-colors text-sm"
          title="返回项目主页"
        >
          <ArrowLeft className="w-4 h-4" />
          <span className="hidden sm:inline">返回主页</span>
        </button>

        <div className="h-6 w-px bg-zinc-800 mx-1"></div>

        {/* Project Switcher */}
        {currentProject && (
          <div className="relative" ref={dropdownRef}>
            <button
              onClick={() => setIsDropdownOpen(!isDropdownOpen)}
              className="flex items-center gap-2 hover:bg-zinc-800 px-3 py-1.5 rounded-md transition-colors"
            >
              <span className="font-semibold text-lg text-white">{currentProject.name}</span>
              <ChevronDown className={cn("w-4 h-4 text-zinc-400 transition-transform", isDropdownOpen && "rotate-180")} />
            </button>

            {isDropdownOpen && (
              <div className="absolute top-full left-0 mt-2 w-80 bg-zinc-900 border border-zinc-800 rounded-xl shadow-2xl overflow-hidden z-50">
                <div className="p-3 border-b border-zinc-800 bg-zinc-950/50">
                  <div className="text-xs font-medium text-zinc-500 uppercase tracking-wider">切换项目</div>
                </div>
                <div className="max-h-[60vh] overflow-y-auto p-2 space-y-1">
                  {projects.map(p => (
                    <button
                      key={p.id}
                      onClick={() => handleSwitchProject(p.id)}
                      className={cn(
                        "w-full text-left p-3 rounded-lg transition-colors flex flex-col gap-2",
                        p.id === currentProjectId
                          ? "bg-blue-900/20 border border-blue-900/50 cursor-default"
                          : "hover:bg-zinc-800 border border-transparent"
                      )}
                    >
                      <div className="flex justify-between items-start">
                        <span className={cn("font-medium", p.id === currentProjectId ? "text-blue-400" : "text-zinc-200")}>
                          {p.name}
                        </span>
                        {p.id === currentProjectId && (
                          <span className="text-[10px] bg-blue-600/20 text-blue-400 px-2 py-0.5 rounded-full border border-blue-500/20">
                            当前项目
                          </span>
                        )}
                      </div>
                      <div className="flex items-center justify-between text-xs text-zinc-500">
                        <div className="flex items-center gap-1.5">
                          <FolderOpen className="w-3.5 h-3.5" />
                          <span>{phaseLabels[p.phase] ?? p.phase}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5" />
                          <span>{new Date(p.updatedAt).toLocaleString()}</span>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {currentProject && (
          <div className="flex items-center gap-2 text-sm text-zinc-400 ml-2">
            <span className="bg-zinc-800 px-2 py-1 rounded text-xs">{phaseLabels[currentProject.phase] ?? currentProject.phase}</span>
            <span className="bg-zinc-800 px-2 py-1 rounded text-xs">{statusLabels[currentProject.status] ?? currentProject.status}</span>
            <span className={cn(
              "px-2 py-1 rounded text-xs",
              currentProject.continuityState === 'normal' ? 'bg-green-900/50 text-green-400' :
              currentProject.continuityState === 'minor_deviation' ? 'bg-yellow-900/50 text-yellow-400' :
              currentProject.continuityState === 'major_deviation' ? 'bg-orange-900/50 text-orange-400' :
              currentProject.continuityState === 'conflict' ? 'bg-red-900/50 text-red-400' :
              'bg-blue-900/50 text-blue-400'
            )}>
              连续性: {continuityLabels[currentProject.continuityState] ?? currentProject.continuityState}
            </span>
          </div>
        )}
      </div>

      <div className="flex items-center gap-4">
        {currentProject && (
          <div className="flex bg-zinc-900 rounded-lg p-1">
            <button
              onClick={() => setProjectMode('advance')}
              className={cn(
                "flex items-center gap-2 px-3 py-1.5 rounded-md text-sm transition-colors",
                currentProject.mode === 'advance' ? "bg-zinc-800 text-white" : "text-zinc-400 hover:text-zinc-200"
              )}
            >
              <LayoutDashboard className="w-4 h-4" />
              推进模式
            </button>
            <button
              onClick={() => setProjectMode('discuss')}
              className={cn(
                "flex items-center gap-2 px-3 py-1.5 rounded-md text-sm transition-colors",
                currentProject.mode === 'discuss' ? "bg-zinc-800 text-white" : "text-zinc-400 hover:text-zinc-200"
              )}
            >
              <MessageSquare className="w-4 h-4" />
              讨论模式
            </button>
          </div>
        )}

        <button
          onClick={() => navigate('/delivery')}
          className="flex items-center gap-2 bg-zinc-100 text-zinc-900 px-4 py-1.5 rounded-md text-sm font-medium hover:bg-white transition-colors"
        >
          <Download className="w-4 h-4" />
          导出
        </button>
      </div>
    </div>
  );
}
