import type { AgentDefinition } from '../registry';

export const writerAAgent: AgentDefinition = {
  name: 'writer_a',
  authority: 'propose',
  skills: ['scene_outline_generation'],
  tools: ['loadProjectContextTool', 'structuredJsonTool'],
  outputContract: 'SceneOutlineOutput',
  description: '分场结构生成。生成 scene 骨架，维护推进与冲突结构。',
  responsibilities: ['生成 scene 骨架', '维护推进与冲突结构', '识别 dependency gaps'],
  forbiddenActions: ['直接输出镜头表', '越权改角色主设定'],
};
