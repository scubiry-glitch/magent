import type { Scene } from '../types';

export function adaptSceneToCard(scene: Scene) {
  return {
    id: scene.id,
    sceneNo: scene.sceneNo,
    title: scene.title,
    goal: scene.goal,
    conflict: scene.conflict,
    status: scene.status,
    directorConfirmed: scene.directorConfirmed,
    versionNo: scene.currentVersionNo,
    source: scene.source,
    wordCount: [scene.goal, scene.conflict, scene.details, scene.dialogue].filter(Boolean).join('').length,
  };
}

export function generateNextSceneNo(existingScenes: Scene[]): string {
  const nums = existingScenes.map((s) => {
    const match = s.sceneNo.match(/^S(\d+)$/);
    return match ? parseInt(match[1]) : 0;
  }).filter((n) => n > 0);
  const next = nums.length > 0 ? Math.max(...nums) + 1 : 1;
  return `S${String(next).padStart(2, '0')}`;
}
