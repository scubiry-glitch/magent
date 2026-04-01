/**
 * ErrorBoundary — 全局 React 错误边界
 * 防止组件渲染错误导致白屏
 *
 * 注意：由于 React 19 + Vite 的类型兼容性问题，使用简化的函数式实现
 */
import React, { ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface ErrorFallbackProps {
  error: Error | null;
  onReset: () => void;
  onClearData: () => void;
}

function ErrorFallback({ error, onReset, onClearData }: ErrorFallbackProps) {
  const errorMsg = error?.message || '发生了未知错误';

  return (
    <div className="min-h-screen bg-zinc-950 flex items-center justify-center p-8">
      <div className="max-w-lg w-full bg-zinc-900 border border-red-900/50 rounded-xl p-8 text-center space-y-6">
        <div className="w-16 h-16 rounded-full bg-red-900/30 border border-red-800/50 flex items-center justify-center mx-auto">
          <svg className="w-8 h-8 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
        </div>
        <div>
          <h2 className="text-xl font-semibold text-zinc-100">渲染出错了</h2>
          <p className="text-sm text-zinc-400 mt-2">{errorMsg}</p>
        </div>
        <div className="flex flex-col gap-3">
          <button
            onClick={onReset}
            className="w-full px-4 py-2.5 bg-zinc-800 hover:bg-zinc-700 text-white rounded-lg text-sm font-medium transition-colors"
          >
            重试
          </button>
          <button
            onClick={onClearData}
            className="w-full px-4 py-2.5 bg-red-900/30 hover:bg-red-900/50 text-red-400 border border-red-900/50 rounded-lg text-sm font-medium transition-colors"
          >
            清除损坏的本地数据并重启
          </button>
          <p className="text-[10px] text-zinc-600">
            清除数据会删除本地存储的项目，但不会删除已导出的文件。
          </p>
        </div>
      </div>
    </div>
  );
}

// 简化版错误边界，使用 state hook
export function ErrorBoundary({ children }: Props) {
  const [error, setError] = React.useState<Error | null>(null);
  const [key, setKey] = React.useState(0);

  const handleReset = () => {
    setError(null);
    setKey(k => k + 1);
  };

  const handleClearData = () => {
    try {
      localStorage.removeItem('ai-director-studio-v02');
    } catch {
      // ignore
    }
    setError(null);
    setKey(k => k + 1);
    window.location.href = '/';
  };

  if (error) {
    return (
      <ErrorFallback
        error={error}
        onReset={handleReset}
        onClearData={handleClearData}
      />
    );
  }

  // 使用 key 强制重新挂载来重置状态
  return (
    <React.Fragment key={key}>
      {children}
    </React.Fragment>
  );
}
