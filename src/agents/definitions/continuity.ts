import type { AgentDefinition } from '../registry';

export const continuityAgent: AgentDefinition = {
  name: 'continuity',
  authority: 'block',
  skills: ['impact_analysis', 'repair_scope_planning', 'export_gate_validation'],
  tools: ['loadProjectContextTool', 'loadConfirmedSnapshotTool', 'structuredJsonTool'],
  outputContract: 'ContinuityOutput',
  description: '连续性监督与导出阻断。分析影响范围，输出 rebuild_scope，输出 minimal_repair_actions，判断是否阻断 export_final。',
  responsibilities: ['分析影响范围', '输出 rebuild_scope', '输出 minimal_repair_actions', '判断是否阻断 export_final'],
  forbiddenActions: ['创作内容', '直接修复 confirmed facts', '绕过导演确认'],
};
