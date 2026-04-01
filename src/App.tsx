import { BrowserRouter, Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom';
import { Layout } from './components/layout/Layout';
import { ProjectList } from './pages/ProjectList';
import { CreateProject } from './pages/CreateProject';
import { Startup } from './pages/Startup';
import { Characters } from './pages/Characters';
import { Story } from './pages/Story';
import { Shots } from './pages/Shots';
import { Delivery } from './pages/Delivery';
import { Continuity } from './pages/Continuity';
import { Settings } from './pages/Settings';
import { Preferences } from './pages/Preferences';
import { DirectorCockpit } from './pages/DirectorCockpit';
import { Roundtable } from './pages/Roundtable';
import { Timeline } from './pages/Timeline';
import { ImportResult } from './pages/ImportResult';
import { AITeam } from './pages/AITeam';
import { useEffect, useState } from 'react';
import { useAppStore } from './store';

/**
 * 加载状态骨架屏 — 等待 Zustand hydrate 完成
 */
function AppLoader() {
  return (
    <div className="min-h-screen bg-zinc-950 flex flex-col items-center justify-center gap-4">
      <div className="w-10 h-10 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
      <p className="text-sm text-zinc-500">正在加载...</p>
    </div>
  );
}

/**
 * V3 默认入口路由守卫
 * 规则：
 * - 有当前项目 → 进入主工作页（Startup）
 * - 无当前项目 → 进入项目列表（ProjectList）
 * - Cockpit / Roundtable / Timeline 不作为默认入口
 */
function V3DefaultRoute() {
  const navigate = useNavigate();
  const location = useLocation();
  const currentProjectId = useAppStore(state => state.currentProjectId);

  useEffect(() => {
    // 如果在根路径
    if (location.pathname === '/') {
      if (currentProjectId) {
        // V3：有项目 → 默认进入 Startup（主工作页）
        navigate('/startup', { replace: true });
      }
      // 无项目时留在 ProjectList（默认行为）
    }
  }, [location.pathname, currentProjectId, navigate]);

  // 无项目时，重定向辅助页到 Startup
  if (!currentProjectId) {
    const auxiliaryRoutes = ['/cockpit', '/dashboard', '/roundtable', '/timeline', '/characters', '/story', '/shots', '/continuity', '/delivery'];
    if (auxiliaryRoutes.includes(location.pathname)) {
      return <Navigate to="/" replace />;
    }
  }

  return null;
}

/**
 * V3 路由配置
 * - 主链路页：Startup / Characters / Story / Shots / Continuity / Delivery
 * - 辅助系统页：Cockpit / Roundtable / Timeline（降级为辅助入口）
 */
export default function App() {
  const [hydrated, setHydrated] = useState(false);

  // 等待 Zustand hydrate 完成
  useEffect(() => {
    const checkHydrated = () => {
      // Zustand 使用 persist 时，通过检查 localStorage 是否已加载来判断 hydrate 是否完成
      try {
        const raw = localStorage.getItem('ai-director-studio-v02');
        if (raw !== undefined) {
          setHydrated(true);
        }
      } catch {
        // localStorage 不可用，强制显示
        setHydrated(true);
      }
    };

    // 延迟检查，确保 React 初始渲染已完成
    const timer = requestAnimationFrame(() => {
      requestAnimationFrame(checkHydrated);
    });

    // 也监听 store 的状态变化
    const unsub = useAppStore.subscribe((state) => {
      // 只要 projects 被填充了，说明 hydrate 完成了
      if (state.projects !== undefined) {
        setHydrated(true);
      }
    });

    // 超时保护：最多等待 3 秒
    const timeout = setTimeout(() => setHydrated(true), 3000);

    return () => {
      clearTimeout(timeout);
      cancelAnimationFrame(timer);
      unsub();
    };
  }, []);

  if (!hydrated) {
    return <AppLoader />;
  }

  return (
    <BrowserRouter>
      <V3DefaultRoute />
      <Routes>
        <Route path="/" element={<ProjectList />} />
        <Route path="/create" element={<CreateProject />} />
        {/* V6: 导入结果页（独立页面，不在 Layout 内） */}
        <Route path="/import-result" element={<ImportResult />} />
        <Route element={<Layout />}>
          {/* ── V3 主链路页（默认工作流）────────────────────────── */}
          <Route path="startup" element={<Startup />} />
          <Route path="characters" element={<Characters />} />
          <Route path="story" element={<Story />} />
          <Route path="shots" element={<Shots />} />
          <Route path="continuity" element={<Continuity />} />
          <Route path="delivery" element={<Delivery />} />

          {/* ── V3 辅助系统页（降级为辅助入口）───────────────────── */}
          {/* V3: Cockpit 不再是默认入口，用户主动进入 */}
          <Route path="dashboard" element={<DirectorCockpit />} />
          <Route path="cockpit" element={<DirectorCockpit />} />
          {/* V3: Roundtable 只输出建议/决策记录，不改 confirmed facts */}
          <Route path="roundtable" element={<Roundtable />} />
          {/* V3: Timeline 作为版本历史辅助页 */}
          <Route path="timeline" element={<Timeline />} />
          {/* V3: AI Team 员工中心（全新页面） */}
          <Route path="ai-team" element={<AITeam />} />

          {/* 全局设置 */}
          <Route path="settings" element={<Settings />} />
          <Route path="preferences" element={<Preferences />} />
          <Route path="agent-settings/:id" element={<Settings />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

