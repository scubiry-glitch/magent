// ============================================================
// AI Director Studio — V3 高影响确认闸门组件
// 规范：所有高影响动作必须通过此闸门确认后才能执行
// V3 核心原则：页面只表达意图，orchestration 决定是否放行
// ============================================================

import React, { useState } from 'react';
import {
  AlertTriangle,
  ShieldAlert,
  CheckCircle2,
  X,
  ChevronRight,
  Loader2,
  Info,
  AlertCircle,
} from 'lucide-react';
import { V3ConfirmGate } from '../../orchestration';

interface V3ConfirmGateDialogProps {
  gate: V3ConfirmGate;
  open: boolean;
  isLoading?: boolean;
  affectedScope?: string[];
  onConfirm: () => void;
  onCancel: () => void;
}

export function V3ConfirmGateDialog({
  gate,
  open,
  isLoading = false,
  affectedScope,
  onConfirm,
  onCancel,
}: V3ConfirmGateDialogProps) {
  if (!open) return null;

  const isDanger = gate.confirmVariant === 'danger';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onCancel} />
      <div className="relative bg-zinc-900 border border-zinc-700 rounded-xl shadow-2xl w-full max-w-lg p-6 space-y-5">
        {/* Header */}
        <div className="flex items-start gap-3">
          <div className={`p-2.5 rounded-full shrink-0 ${
            isDanger ? 'bg-red-900/30' : 'bg-orange-900/30'
          }`}>
            {isDanger ? (
              <ShieldAlert className="w-5 h-5 text-red-400" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-orange-400" />
            )}
          </div>
          <div className="flex-1">
            <h3 className="text-base font-semibold text-zinc-100">{gate.title}</h3>
            <p className="text-sm text-zinc-400 mt-1 leading-relaxed">{gate.description}</p>
          </div>
          <button
            onClick={onCancel}
            className="p-1 hover:bg-zinc-800 rounded transition-colors shrink-0"
          >
            <X className="w-4 h-4 text-zinc-500" />
          </button>
        </div>

        {/* 风险提示 */}
        {gate.risks && gate.risks.length > 0 && (
          <div className={`rounded-lg border p-3 space-y-1.5 ${
            isDanger
              ? 'bg-red-950/20 border-red-900/30'
              : 'bg-orange-950/20 border-orange-900/30'
          }`}>
            <div className={`text-xs font-medium flex items-center gap-1.5 ${
              isDanger ? 'text-red-400' : 'text-orange-400'
            }`}>
              <AlertCircle className="w-3.5 h-3.5" />
              可能影响
            </div>
            {gate.risks.map((risk, i) => (
              <div key={i} className="flex items-start gap-2 text-xs text-zinc-400">
                <div className="w-1 h-1 rounded-full bg-zinc-600 mt-1.5 shrink-0" />
                {risk}
              </div>
            ))}
          </div>
        )}

        {/* 影响范围 */}
        {affectedScope && affectedScope.length > 0 && (
          <div className="bg-zinc-950 rounded-lg border border-zinc-800 p-3 space-y-2">
            <div className="text-xs font-medium text-zinc-500 flex items-center gap-1.5">
              <Info className="w-3.5 h-3.5" />
              预计影响范围
            </div>
            <div className="flex flex-wrap gap-1.5">
              {affectedScope.map((scope, i) => (
                <span
                  key={i}
                  className="text-xs px-2 py-1 bg-zinc-800 text-zinc-300 rounded border border-zinc-700"
                >
                  {scope}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* 操作按钮 */}
        <div className="flex justify-end gap-3 pt-1">
          <button
            onClick={onCancel}
            disabled={isLoading}
            className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 disabled:opacity-40 text-zinc-300 rounded-md text-sm transition-colors"
          >
            {gate.cancelLabel ?? '取消'}
          </button>
          <button
            onClick={onConfirm}
            disabled={isLoading}
            className={`px-4 py-2 rounded-md text-sm font-medium transition-colors disabled:opacity-40 flex items-center gap-2 ${
              isDanger
                ? 'bg-red-600 hover:bg-red-500 text-white'
                : 'bg-orange-600 hover:bg-orange-500 text-white'
            }`}
          >
            {isLoading && <Loader2 className="w-4 h-4 animate-spin" />}
            <CheckCircle2 className="w-4 h-4" />
            {gate.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── 受控联动说明组件 ─────────────────────────────────────────

interface V3AutoActionInfoProps {
  allowedActions?: string[];
  blockedActions?: string[];
}

export function V3AutoActionInfo({
  allowedActions = [],
  blockedActions = [],
}: V3AutoActionInfoProps) {
  if (allowedActions.length === 0 && blockedActions.length === 0) return null;

  return (
    <div className="bg-zinc-950 rounded-lg border border-zinc-800 p-3 space-y-2">
      <div className="text-[10px] font-medium text-zinc-600 uppercase tracking-wider">联动控制</div>

      {allowedActions.length > 0 && (
        <div className="space-y-1">
          <div className="text-[10px] text-green-500/70">允许自动执行</div>
          <div className="flex flex-wrap gap-1">
            {allowedActions.map((action) => (
              <span
                key={action}
                className="text-[10px] px-1.5 py-0.5 bg-green-900/20 text-green-400/80 rounded border border-green-900/30"
              >
                {action}
              </span>
            ))}
          </div>
        </div>
      )}

      {blockedActions.length > 0 && (
        <div className="space-y-1">
          <div className="text-[10px] text-red-500/70">禁止自动执行</div>
          <div className="flex flex-wrap gap-1">
            {blockedActions.map((action) => (
              <span
                key={action}
                className="text-[10px] px-1.5 py-0.5 bg-red-900/20 text-red-400/80 rounded border border-red-900/30"
              >
                {action}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ── 影响级别指示器 ─────────────────────────────────────────────

interface V3ImpactBadgeProps {
  level: 'low' | 'medium' | 'high' | 'critical';
}

export function V3ImpactBadge({ level }: V3ImpactBadgeProps) {
  const config: Record<string, { label: string; color: string; bg: string }> = {
    low: { label: '低影响', color: 'text-green-400', bg: 'bg-green-950/20 border-green-900/30' },
    medium: { label: '中等', color: 'text-blue-400', bg: 'bg-blue-950/20 border-blue-900/30' },
    high: { label: '高影响', color: 'text-orange-400', bg: 'bg-orange-950/20 border-orange-900/30' },
    critical: { label: '关键', color: 'text-red-400', bg: 'bg-red-950/20 border-red-900/30' },
  };

  const c = config[level] ?? config.low;

  return (
    <span className={`text-[10px] px-1.5 py-0.5 rounded border font-medium ${c.color} ${c.bg}`}>
      {c.label}
    </span>
  );
}
