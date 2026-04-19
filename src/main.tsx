import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';

// 全局错误捕获 — 捕获所有未处理的渲染错误
window.addEventListener('error', (ev) => {
  console.error('[Global Error]', ev.error);
});
window.addEventListener('unhandledrejection', (ev) => {
  console.error('[Unhandled Promise]', ev.reason);
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);

