import { Outlet } from 'react-router-dom';
import { TopBar } from './TopBar';
import { Sidebar } from './Sidebar';
import { AgentBar } from './AgentBar';
import { useAppStore } from '../../store';
import { useEffect, useState } from 'react';

export function Layout() {
  const currentProjectId = useAppStore(state => state.currentProjectId);
  const project = useAppStore(state => state.currentProject);
  const [showToast, setShowToast] = useState(false);

  useEffect(() => {
    if (currentProjectId) {
      setShowToast(true);
      const timer = setTimeout(() => setShowToast(false), 3000);
      return () => clearTimeout(timer);
    }
  }, [currentProjectId]);

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-50 font-sans flex flex-col overflow-hidden">
      <TopBar />
      <div className="flex flex-1 overflow-hidden">
        <Sidebar />
        <main className="flex-1 overflow-y-auto bg-zinc-900/50 relative">
          <Outlet />
          {showToast && (
            <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-blue-600 text-white px-4 py-2 rounded-md shadow-lg z-50 animate-in fade-in slide-in-from-top-4">
              已切换到项目：{project.name}
            </div>
          )}
        </main>
        <AgentBar />
      </div>
    </div>
  );
}
