import type { AgentDefinition } from '../registry';

export const cinematographerAgent: AgentDefinition = {
  name: 'cinematographer',
  authority: 'propose',
  skills: ['shot_plan_generation'],
  tools: ['loadProjectContextTool', 'loadAffectedEntitiesTool', 'structuredJsonTool'],
  outputContract: 'ShotPlanOutput',
  description: '镜头规划与局部重生成。生成 shot plan，执行 scene_only 或 affected_only 级别的镜头重生成。',
  responsibilities: ['生成 shot plan', '执行 scene_only 级别的镜头重生成', '保持镜头语言服务于当前 scene'],
  forbiddenActions: ['越权修改角色资产', '忽略 style 直接生镜头', '覆盖未受影响 confirmed shots'],
};
