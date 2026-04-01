import type { ContinuityCheckResult, ContinuityIssue, RiskLevel } from '../types';

export const RISK_CONFIG: Record<RiskLevel, { label: string; color: string; bgColor: string }> = {
  pass:    { label: '通过',    color: 'text-green-400',  bgColor: 'bg-green-950/20' },
  watch:   { label: '观察中',  color: 'text-yellow-400', bgColor: 'bg-yellow-950/20' },
  warning: { label: '警告',    color: 'text-orange-400', bgColor: 'bg-orange-950/20' },
  block:   { label: '阻断',    color: 'text-red-400',    bgColor: 'bg-red-950/20' },
};

export function getIssueTypeLabel(type: ContinuityIssue['type']): string {
  const labels: Record<string, string> = {
    character_consistency: '角色一致性',
    scene_version_deviation: '分场版本偏差',
    shot_plan_deviation: '镜头计划偏差',
    export_block: '导出阻断项',
  };
  return labels[type] ?? type;
}
