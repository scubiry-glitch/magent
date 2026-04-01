import { useAppStore } from '../../store';
import type { StartupGenerationMode } from '../../types';

export async function executeStartupFlow(input: {
  sourceBrief: string;
  sourceEntryType: 'idea' | 'script' | 'novel';
  generationMode: StartupGenerationMode;
}): Promise<{ success: boolean; resultId?: string; error?: string }> {
  const store = useAppStore.getState();
  const { currentProjectId } = store;
  if (!currentProjectId) return { success: false, error: '无当前项目' };

  try {
    const result = store.generateStartupResult({
      versionId: `v${Date.now()}`,
      sourceBrief: input.sourceBrief,
      sourceEntryType: input.sourceEntryType,
      hook: '',
      premise: '',
      world: '',
      characterSeeds: [],
      sceneSeeds: [],
      generationMode: input.generationMode,
    });
    return { success: true, resultId: result.id };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : '生成失败' };
  }
}
