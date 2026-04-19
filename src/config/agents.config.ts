export const agentsConfig = {
  producer: {
    authority: 'recommend',
    skills: ['readiness_check'],
    tools: ['loadProjectContextTool', 'structuredJsonTool'],
    outputContract: 'ProducerOutput',
  },
  director: {
    authority: 'confirm_gate',
    skills: ['director_reconfirm_decision'],
    tools: ['loadProjectContextTool', 'structuredJsonTool'],
    outputContract: 'DirectorDecisionOutput',
  },
  writer_a: {
    authority: 'propose',
    skills: ['scene_outline_generation'],
    tools: ['loadProjectContextTool', 'structuredJsonTool'],
    outputContract: 'SceneOutlineOutput',
  },
  writer_b: {
    authority: 'propose',
    skills: ['scene_text_polish'],
    tools: ['loadProjectContextTool', 'structuredJsonTool'],
    outputContract: 'ScenePolishOutput',
  },
  cinematographer: {
    authority: 'propose',
    skills: ['shot_plan_generation'],
    tools: ['loadProjectContextTool', 'loadAffectedEntitiesTool', 'structuredJsonTool'],
    outputContract: 'ShotPlanOutput',
  },
  continuity: {
    authority: 'block',
    skills: ['impact_analysis', 'repair_scope_planning', 'export_gate_validation'],
    tools: ['loadProjectContextTool', 'loadConfirmedSnapshotTool', 'structuredJsonTool'],
    outputContract: 'ContinuityOutput',
  },
} as const;

export type AgentsConfig = typeof agentsConfig;
