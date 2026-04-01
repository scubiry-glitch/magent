// ============================================================
// AI Director Studio — Actions: Startup Actions
// Startup 工作流的类型化 action creators
// ============================================================

import { useAppStore } from '../store';
import type { StartupResult, StartupGenerationMode } from '../types';

export type StartupState = 'empty' | 'ready_to_generate' | 'draft_result' | 'saved_result';

export function getStartupState(): {
  state: StartupState;
  hasSaved: boolean;
  hasDraft: boolean;
  savedResult: StartupResult | null;
  draftResults: StartupResult[];
} {
  const store = useAppStore.getState();
  const currentProject = store.currentProject;
  const results = store.getCurrentStartupResults();

  const saved = results.filter((r) => r.isSaved);
  const drafts = results.filter((r) => !r.isSaved).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  let state: StartupState = 'empty';
  if (!currentProject) {
    state = 'empty';
  } else if (results.length === 0) {
    // 无历史结果时，应展示“可生成”状态，而不是错误空态
    state = 'ready_to_generate';
  } else if (saved.length > 0) {
    state = 'saved_result';
  } else if (drafts.length > 0) {
    state = 'draft_result';
  } else {
    state = 'ready_to_generate';
  }

  return {
    state,
    hasSaved: saved.length > 0,
    hasDraft: drafts.length > 0,
    savedResult: saved[0] ?? null,
    draftResults: drafts,
  };
}

export function canGenerateStartup(): {
  ok: boolean;
  reason?: string;
  fixPath?: string;
} {
  const store = useAppStore.getState();
  const { currentProject } = store;

  if (!currentProject) {
    return { ok: false, reason: '无当前项目' };
  }

  const essential = ['name', 'entryType', 'duration', 'outputGoal', 'brief'] as const;
  const missing = essential.filter((k) => {
    const v = (currentProject as any)[k];
    return v === undefined || v === null || v === '';
  });

  if (missing.length > 0) {
    return {
      ok: false,
      reason: `项目基线不完整，缺少: ${missing.join(', ')}`,
      fixPath: '/startup',
    };
  }
  return { ok: true };
}

export async function generateStartupAction(
  input: {
    sourceBrief: string;
    sourceEntryType: StartupResult['sourceEntryType'];
    generationMode: StartupGenerationMode;
    forkedFromVersionId?: string;
  }
): Promise<{ success: boolean; result?: StartupResult; error?: string }> {
  const store = useAppStore.getState();
  const { currentProjectId } = store;

  if (!currentProjectId) {
    return { success: false, error: '无当前项目' };
  }

  const canGen = canGenerateStartup();
  if (!canGen.ok) {
    return { success: false, error: canGen.reason };
  }

  try {
    const result = store.generateStartupResult({
      versionId: `startup_v_${Date.now()}`,
      sourceBrief: input.sourceBrief,
      sourceEntryType: input.sourceEntryType,
      hook: '',
      premise: '',
      world: '',
      characterSeeds: [],
      sceneSeeds: [],
      generationMode: input.generationMode,
    });
    return { success: true, result };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : '生成失败' };
  }
}

export function saveStartupAction(
  resultId: string
): { success: boolean; error?: string } {
  const store = useAppStore.getState();
  const { currentProjectId } = store;

  if (!currentProjectId) {
    return { success: false, error: '无当前项目' };
  }

  const results = store.getCurrentStartupResults();
  const result = results.find((r) => r.id === resultId);

  if (!result) {
    return { success: false, error: `找不到 Startup 结果: ${resultId}` };
  }

  if (result.isSaved) {
    return { success: false, error: '该版本已经是已保存状态' };
  }

  store.saveStartupResult(resultId);
  store.advancePhase('characters');
  return { success: true };
}
