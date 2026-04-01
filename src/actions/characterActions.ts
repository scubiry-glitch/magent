import { useAppStore } from '../store';
import { configureSiliconFlowProvider } from '../providers/providerRegistry';
import type { ImageParams } from '../providers/providerTypes';
import type { Character, CharacterCandidateImage } from '../types';

export function getCurrentCharacters(): Character[] {
  return useAppStore.getState().getCurrentCharacters();
}

export function createCharacterAction(input: {
  name: string;
  archetype: string;
  ageRange?: string;
  appearance?: string;
  traits?: string[];
  costume?: string;
  imagePrompt?: string;
  consistencyKeywords?: string;
  negativeKeywords?: string;
}): { success: boolean; character?: Character; error?: string } {
  const store = useAppStore.getState();
  const { currentProjectId } = store;
  if (!currentProjectId) return { success: false, error: '无当前项目' };

  try {
    const character = store.createCharacter({
      name: input.name,
      archetype: input.archetype,
      ageRange: input.ageRange ?? '',
      appearance: input.appearance ?? '',
      traits: input.traits ?? [],
      costume: input.costume ?? '',
      imagePrompt: input.imagePrompt ?? '',
      consistencyKeywords: input.consistencyKeywords ?? '',
      negativeKeywords: input.negativeKeywords ?? '',
    });
    return { success: true, character };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : '创建角色失败' };
  }
}

export function setMainReferenceImageAction(
  characterId: string,
  imageId: string,
  isReplacement: boolean
): { success: boolean; error?: string } {
  const store = useAppStore.getState();
  const { currentProjectId } = store;
  if (!currentProjectId) return { success: false, error: '无当前项目' };

  store.setMainReferenceImage(characterId, imageId);
  if (isReplacement) {
    store.runContinuityCheck();
  }
  return { success: true };
}

export interface CharacterImageGenerateOptions {
  apiKey?: string;
  modelId?: string;
  mode?: 'speed' | 'balanced' | 'quality' | 'ultra';
  imageSize?: ImageParams['imageSize'];
  candidateCount?: number;
  /** SiliconFlow: 推理步数 */
  numInferenceSteps?: number;
  /** SiliconFlow: 引导强度 */
  guidanceScale?: number;
}

export async function generateCharacterImagesAction(
  characterId: string,
  options?: CharacterImageGenerateOptions
): Promise<{ success: boolean; error?: string; imageCount?: number }> {
  const store = useAppStore.getState();
  const { currentProjectId } = store;
  if (!currentProjectId) return { success: false, error: '无当前项目' };

  // 角色候选图默认走 SiliconFlow；若填写了 API Key 则优先使用输入值。
  configureSiliconFlowProvider(options?.apiKey?.trim() || undefined);
  return store.generateCharacterImages(characterId, options);
}

export function directorConfirmCharacterAction(
  characterId: string
): { success: boolean; error?: string } {
  const store = useAppStore.getState();
  const { currentProjectId } = store;
  if (!currentProjectId) return { success: false, error: '无当前项目' };

  store.directorConfirmCharacter(characterId);
  return { success: true };
}

export function getCharacterConfirmStats(): {
  total: number; confirmed: number; pending: number;
  reviewPending: number; confirmedRate: number; needsAttention: boolean;
} {
  const chars = getCurrentCharacters();
  const confirmed = chars.filter((c) => c.directorConfirmed).length;
  const pending = chars.filter((c) => !c.directorConfirmed && c.status === 'not_started').length;
  const reviewPending = chars.filter((c) => c.status === 'review_pending' || c.requiresReconfirm).length;

  return {
    total: chars.length,
    confirmed,
    pending,
    reviewPending,
    confirmedRate: chars.length > 0 ? Math.round((confirmed / chars.length) * 100) : 0,
    needsAttention: reviewPending > 0 || pending === chars.length,
  };
}
