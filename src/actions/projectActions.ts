// ============================================================
// AI Director Studio — Actions: projectActions
// 所有项目级操作的类型化 action creator
// 统一 createProject -> switchProject -> emit -> navigate 流程
// ============================================================

import { useAppStore } from '../store';
import type {
  Project,
  ProjectEntryType,
  ProjectDuration,
  ProjectOutputGoal,
  ProjectPhase,
  ProjectMode,
} from '../types';
import { EventBus } from '../lib/eventBus';

export interface CreateProjectInput {
  name: string;
  summary?: string;
  entryType: ProjectEntryType;
  brief?: string;
  duration: ProjectDuration;
  style?: string;
  outputGoal: ProjectOutputGoal;
}

export interface CreateProjectResult {
  success: boolean;
  project?: Project;
  error?: string;
}

/**
 * 项目基线完整性计算
 */
export function computeBaselineCompleteness(input: Partial<CreateProjectInput>): {
  completeness: number; // 0-100
  missingFields: string[];
  isMinimum: boolean; // 足以进入 Startup
} {
  const fields: Array<{ key: keyof CreateProjectInput; weight: number }> = [
    { key: 'name', weight: 20 },
    { key: 'entryType', weight: 15 },
    { key: 'duration', weight: 15 },
    { key: 'brief', weight: 20 },
    { key: 'style', weight: 15 },
    { key: 'outputGoal', weight: 15 },
  ];

  const missingFields: string[] = [];
  let totalWeight = 0;
  let filledWeight = 0;

  for (const f of fields) {
    totalWeight += f.weight;
    const value = input[f.key];
    if (value === undefined || value === null || value === '') {
      missingFields.push(f.key);
    } else {
      filledWeight += f.weight;
    }
  }

  const completeness = Math.round((filledWeight / totalWeight) * 100);
  // 最低门槛：name + entryType + duration + outputGoal 即可进入
  const essentialFields: (keyof CreateProjectInput)[] = ['name', 'entryType', 'duration', 'outputGoal'];
  const isMinimum = essentialFields.every(
    (f) => input[f] !== undefined && input[f] !== '' && input[f] !== null
  );

  return { completeness, missingFields, isMinimum };
}

/**
 * 创建项目并切换到该项目的完整流程
 * V6 Operations 规范：createProject -> switchProject -> emit(create_project) -> navigate
 */
export async function createProjectAndSwitch(
  input: CreateProjectInput
): Promise<CreateProjectResult> {
  const store = useAppStore.getState();

  try {
    // 1. 验证基础完整性
    const { isMinimum, completeness } = computeBaselineCompleteness(input);
    if (!isMinimum) {
      return {
        success: false,
        error: `项目基线不完整，缺少必要字段`,
      };
    }

    // 2. 创建项目（会自动 switchProject）
    const project = store.createProject(input);

    // 3. 发射事件（createProject 内部已发射，但这里可以做二次确认）
    // 确保事件已被记录
    const events = store.events;
    const latestEvent = events[events.length - 1];
    if (!latestEvent || latestEvent.eventType !== 'create_project') {
      EventBus.buildAndDispatch(
        'create_project',
        project.id,
        'user',
        'project',
        project.id,
        'medium',
        { payload: { name: input.name, entryType: input.entryType, completeness } }
      );
    }

    return { success: true, project };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : '创建项目失败',
    };
  }
}

/**
 * 切换项目（带验证和安全检查）
 */
export function safeSwitchProject(projectId: string): {
  success: boolean;
  error?: string;
} {
  const store = useAppStore.getState();
  const project = store.projects.find((p) => p.id === projectId);

  if (!project) {
    return { success: false, error: `找不到项目: ${projectId}` };
  }

  if (project.status === 'archived') {
    return { success: false, error: '项目已归档，无法进入' };
  }

  // 触发懒迁移（V6 Operations）
  if (!project.schemaVersion || project.schemaVersion < 'v0.3') {
    store.triggerMigration('project_open');
  }

  store.switchProject(projectId);

  // 发射切换事件
  EventBus.buildAndDispatch(
    'switch_project',
    projectId,
    'user',
    'project',
    projectId,
    'low'
  );

  return { success: true };
}

/**
 * 更新项目（带 ownership check）
 */
export function safeUpdateProject(patch: Partial<Project>): {
  success: boolean;
  error?: string;
} {
  const store = useAppStore.getState();
  const { currentProjectId, currentProject } = store;

  if (!currentProjectId || !currentProject) {
    return { success: false, error: '无当前项目' };
  }

  // Ownership check
  if (currentProject.id !== currentProjectId) {
    return { success: false, error: 'Ownership mismatch: 项目 ID 不匹配' };
  }

  store.updateProject(patch);
  return { success: true };
}

/**
 * 推进项目阶段
 */
export function advanceToPhase(targetPhase: ProjectPhase): {
  success: boolean;
  error?: string;
  blocked?: boolean;
  blockReason?: string;
} {
  const store = useAppStore.getState();
  const { currentProject } = store;

  if (!currentProject) {
    return { success: false, error: '无当前项目' };
  }

  // 阶段守卫检查
  const gateStatus = store.projectGateStatus(targetPhase);
  if (!gateStatus.canEnter) {
    return {
      success: false,
      blocked: true,
      blockReason: gateStatus.reason ?? '阶段门未通过',
    };
  }

  store.advancePhase(targetPhase);
  return { success: true };
}

/**
 * 归档项目
 */
export function archiveProjectById(projectId: string): {
  success: boolean;
  error?: string;
} {
  const store = useAppStore.getState();
  const project = store.projects.find((p) => p.id === projectId);

  if (!project) {
    return { success: false, error: `找不到项目: ${projectId}` };
  }

  store.archiveProject(projectId);
  return { success: true };
}

/**
 * 设置项目模式
 */
export function setProjectModeAction(mode: ProjectMode): {
  success: boolean;
  error?: string;
} {
  const store = useAppStore.getState();
  const { currentProjectId } = store;

  if (!currentProjectId) {
    return { success: false, error: '无当前项目' };
  }

  store.setProjectMode(mode);
  return { success: true };
}

/**
 * 获取项目活跃度排序（最近活跃优先）
 */
export function getProjectsSortedByActivity(): Project[] {
  const store = useAppStore.getState();
  return [...store.projects]
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
}

/**
 * 获取最近活跃项目（用于 continue latest）
 */
export function getMostRecentActiveProject(): Project | null {
  const projects = getProjectsSortedByActivity();
  return projects.find((p) => p.status !== 'archived') ?? null;
}

/**
 * 获取当前项目的基线完整性
 */
export function getCurrentBaselineCompleteness(): {
  completeness: number;
  missingFields: string[];
  isMinimum: boolean;
} {
  const store = useAppStore.getState();
  const { currentProject } = store;

  if (!currentProject) {
    return { completeness: 0, missingFields: ['name', 'entryType', 'duration', 'outputGoal', 'brief', 'style'], isMinimum: false };
  }

  return computeBaselineCompleteness({
    name: currentProject.name,
    summary: currentProject.summary,
    entryType: currentProject.entryType,
    brief: currentProject.brief,
    duration: currentProject.duration,
    style: currentProject.style,
    outputGoal: currentProject.outputGoal,
  });
}
