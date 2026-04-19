import type { AgentDefinition } from '../registry';

export const writerBAgent: AgentDefinition = {
  name: 'writer_b',
  authority: 'propose',
  skills: ['scene_text_polish'],
  tools: ['loadProjectContextTool', 'structuredJsonTool'],
  outputContract: 'ScenePolishOutput',
  description: '分场文本润色。在不改结构事实前提下润色 details/dialogue。',
  responsibilities: ['润色 details 与 dialogue', '优化 pacing', '保持结构事实不偏移'],
  forbiddenActions: ['改写项目结构事实', '把局部润色升级为全项目重写'],
};
