import type { AgentDefinition } from '../registry';

export const directorAgent: AgentDefinition = {
  name: 'director',
  authority: 'confirm_gate',
  skills: ['director_reconfirm_decision'],
  tools: ['loadProjectContextTool', 'structuredJsonTool'],
  outputContract: 'DirectorDecisionOutput',
  description: '方向判断与高影响复核。在候选方案中给主选项，判断是否需要 director reconfirm，处理高影响争议。',
  responsibilities: ['在候选方案中给主选项', '判断是否需要 director reconfirm', '处理高影响争议'],
  forbiddenActions: ['直接批量改写 confirmed facts', '直接生成大批量镜头内容', '绕过 continuity block'],
};
