import { NavLink, useNavigate } from 'react-router-dom';
import { cn } from '../../lib/utils';
import {
  Rocket,
  Users,
  BookOpen,
  Video,
  History,
  Package,
  LayoutDashboard,
  MessageCircle,
  Clock,
  Settings,
  Sliders,
  Zap,
  ArrowLeft,
} from 'lucide-react';

// ── V3 导航层级 ─────────────────────────────────────────────────
// 主链路：用户主工作流程，唯一默认入口
const MAIN_CHAIN_ITEMS = [
  { path: '/startup', label: 'AI 启动结果', icon: Rocket },
  { path: '/characters', label: '角色设定', icon: Users },
  { path: '/story', label: '故事开发', icon: BookOpen },
  { path: '/shots', label: '镜头计划', icon: Video },
  { path: '/continuity', label: '连续性检查', icon: History },
  { path: '/delivery', label: '交付打包', icon: Package },
];

// 辅助系统页：不进入默认入口，辅助为主
const AUXILIARY_ITEMS = [
  { path: '/cockpit', label: '导演驾驶舱', icon: LayoutDashboard },
  { path: '/timeline', label: '版本时间线', icon: Clock },
  { path: '/roundtable', label: '圆桌讨论', icon: MessageCircle },
  { path: '/ai-team', label: 'AI 员工中心', icon: Users },
];

// 全局设置入口
const SETTINGS_ITEMS = [
  { path: '/settings', label: '控制台设置', icon: Sliders },
  { path: '/preferences', label: '创作偏好', icon: Settings },
];

function NavSection({
  title,
  items,
  showReturn = false,
}: {
  title: string;
  items: Array<{ path: string; label: string; icon: typeof Rocket }>;
  showReturn?: boolean;
}) {
  const navigate = useNavigate();

  return (
    <div className="space-y-1">
      <div className="px-3 py-2 text-[10px] font-medium text-zinc-600 uppercase tracking-wider flex items-center justify-between">
        <span>{title}</span>
        {showReturn && (
          <button
            onClick={() => navigate('/startup')}
            className="flex items-center gap-1 text-blue-500 hover:text-blue-400 transition-colors uppercase tracking-normal normal-case text-[10px] font-normal"
            title="返回主链路"
          >
            <ArrowLeft className="w-3 h-3" />
            主链路
          </button>
        )}
      </div>
      {items.map((item) => (
        <NavLink
          key={item.path}
          to={item.path}
          className={({ isActive }) =>
            cn(
              "flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-colors",
              isActive
                ? "bg-zinc-800 text-white"
                : "text-zinc-400 hover:bg-zinc-800/50 hover:text-zinc-200"
            )
          }
        >
          <item.icon className="w-5 h-5 shrink-0" />
          {item.label}
        </NavLink>
      ))}
    </div>
  );
}

export function Sidebar() {
  return (
    <div className="w-64 border-r border-zinc-800 bg-zinc-950 flex flex-col h-[calc(100vh-3.5rem)]">
      {/* V3 Logo / 品牌区 */}
      <div className="px-4 py-4 border-b border-zinc-800/50">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 bg-blue-600 rounded-md flex items-center justify-center shrink-0">
            <Zap className="w-4 h-4 text-white" />
          </div>
          <div>
            <div className="text-sm font-semibold text-zinc-200">AI Director</div>
            <div className="text-[10px] text-zinc-600">Studio V3</div>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto py-3 custom-scrollbar">
        {/* 主链路 — V3 核心工作流 */}
        <div className="px-2 mb-2">
          <NavSection title="主链路" items={MAIN_CHAIN_ITEMS} />
        </div>

        <div className="border-t border-zinc-800 mx-2 my-2" />

        {/* 辅助系统页 — V3 降级为辅助入口 */}
        <div className="px-2">
          <NavSection
            title="辅助系统"
            items={AUXILIARY_ITEMS}
            showReturn={true}
          />
        </div>

        <div className="border-t border-zinc-800 mx-2 my-2" />

        {/* 全局设置 */}
        <div className="px-2">
          <NavSection title="设置" items={SETTINGS_ITEMS} />
        </div>
      </div>

      {/* V3 底部说明 */}
      <div className="px-4 py-3 border-t border-zinc-800/50">
        <p className="text-[10px] text-zinc-600 leading-relaxed">
          主链路推进 · 辅助页按需调用
        </p>
      </div>
    </div>
  );
}
