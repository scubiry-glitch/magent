import type { AgentDefinition } from '../registry';

export const producerAgent: AgentDefinition = {
  name: 'producer',
  authority: 'recommend',
  skills: ['readiness_check'],
  tools: ['loadProjectContextTool', 'structuredJsonTool'],
  outputContract: 'ProducerOutput',
  description: '项目推进与状态判断。判断当前 phase 与 status，识别 blocking reasons，给出唯一 next_best_action。',
  responsibilities: ['判断当前项目 phase 与 status', '识别 blocking reasons', '给出唯一 next_best_action'],
  forbiddenActions: ['修改创作事实', '确认内容', '直接触发正式导出'],
};
