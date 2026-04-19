export type { SkillDefinition } from './registry';
import { readinessCheckSkill } from './definitions/readinessCheck';
import { sceneOutlineGenerationSkill } from './definitions/sceneOutlineGeneration';
import { sceneTextPolishSkill } from './definitions/sceneTextPolish';
import { shotPlanGenerationSkill } from './definitions/shotPlanGeneration';
import { impactAnalysisSkill } from './definitions/impactAnalysis';
import { repairScopePlanningSkill } from './definitions/repairScopePlanning';
import { exportGateValidationSkill } from './definitions/exportGateValidation';
import { characterImageGenerationSkill } from './definitions/characterImageGeneration';
import { directorReconfirmDecisionSkill } from './definitions/directorReconfirmDecision';

export const skillRegistry = {
  readiness_check: readinessCheckSkill,
  scene_outline_generation: sceneOutlineGenerationSkill,
  scene_text_polish: sceneTextPolishSkill,
  shot_plan_generation: shotPlanGenerationSkill,
  impact_analysis: impactAnalysisSkill,
  repair_scope_planning: repairScopePlanningSkill,
  export_gate_validation: exportGateValidationSkill,
  character_image_generation: characterImageGenerationSkill,
  director_reconfirm_decision: directorReconfirmDecisionSkill,
};
