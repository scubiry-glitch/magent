import { getActiveImageProvider } from '../../providers/providerRegistry';
import { useAppStore } from '../../store';
import type { CharacterTaskType, ImageTaskInput } from '../../providers/providerTypes';
import type { Character, CharacterCandidateImage } from '../../types';

export interface CharacterImageRequest {
  characterId: string;
  prompt?: string;
  style?: string;
  candidateCount?: number;
}

export interface CharacterImageResponse {
  success: true;
  characterId: string;
  images: Array<{
    id: string;
    url: string;
    dataUrl?: string;
    seed?: number;
    width: number;
    height: number;
    prompt: string;
    createdAt: string;
  }>;
}

export interface ImageToolError {
  success: false;
  error: string;
  code: string;
}

/**
 * Character Image Generation Tool
 * Generates character reference images using the active image provider.
 */
export async function characterImageGenerationTool(
  params: CharacterImageRequest
): Promise<CharacterImageResponse | ImageToolError> {
  const provider = getActiveImageProvider();

  if (!provider) {
    return {
      success: false,
      error: 'No active image provider configured',
      code: 'NO_PROVIDER',
    };
  }

  const state = useAppStore.getState();
  const character = state.characters.find(c => c.id === params.characterId);

  if (!character) {
    return {
      success: false,
      error: 'Character not found',
      code: 'NOT_FOUND',
    };
  }

  // Build the generation prompt
  const prompt = params.prompt || character.imagePrompt || buildDefaultCharacterPrompt(character);
  const taskType: CharacterTaskType = 'character_candidate';
  const candidateCount = params.candidateCount ?? 3;

  try {
    const input: ImageTaskInput = {
      taskType,
      characterId: character.id,
      prompt,
      negativePrompt: character.negativeKeywords,
      overrides: {
        imageSize: '1024x1024',
        candidateCount,
        style: params.style,
      },
    };

    const result = await provider.generateImages(input);

    if (!result.success) {
      return {
        success: false,
        error: (result as { error: string }).error || 'Image generation failed',
        code: (result as { code: string }).code || 'UNKNOWN',
      };
    }

    // Update character with new images
    const newImages: CharacterCandidateImage[] = result.images.map(img => ({
      id: img.id,
      url: img.url,
      seed: img.seed?.toString() ?? '',
      generatedAt: img.createdAt,
    }));

    state.updateCharacter(character.id, {
      candidateImages: [...character.candidateImages, ...newImages],
      status: 'ready_to_generate',
    });

    return {
      success: true,
      characterId: character.id,
      images: result.images.map(img => ({
        id: img.id,
        url: img.url,
        dataUrl: img.dataUrl,
        seed: img.seed,
        width: img.width,
        height: img.height,
        prompt: img.prompt,
        createdAt: img.createdAt,
      })),
    };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Unknown error occurred',
      code: 'UNKNOWN_ERROR',
    };
  }
}

function buildDefaultCharacterPrompt(character: Character): string {
  const parts: string[] = [
    character.name,
    character.archetype,
    character.appearance,
    character.costume,
  ];

  if (character.traits.length > 0) {
    parts.push(...character.traits.slice(0, 3));
  }

  return `${parts.join(', ')}, cinematic portrait, high quality, consistent character`;
}

/**
 * Batch generate images for multiple characters
 */
export async function batchCharacterImageGeneration(
  characterIds: string[],
  options?: { candidateCount?: number; style?: string }
): Promise<Array<{ characterId: string; result: CharacterImageResponse | ImageToolError }>> {
  const results = await Promise.all(
    characterIds.map(async characterId => {
      const result = await characterImageGenerationTool({
        characterId,
        candidateCount: options?.candidateCount,
        style: options?.style,
      });
      return { characterId, result };
    })
  );

  return results;
}
