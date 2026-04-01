import type { Shot, Scene, Character } from '../types';

export function adaptShotToCard(shot: Shot, characters: Character[]) {
  const characterNames = (shot.characterRefs ?? [])
    .map((id) => characters.find((c) => c.id === id)?.name ?? '未知角色')
    .filter(Boolean);
  return {
    id: shot.id,
    sceneId: shot.sceneId,
    shotNo: shot.shotNo,
    description: shot.description,
    framing: shot.framing,
    cameraMovement: shot.cameraMovement,
    lensLanguage: shot.lensLanguage,
    status: shot.status,
    directorConfirmed: shot.directorConfirmed,
    version: shot.version,
    characterNames,
    prompt: shot.prompt,
  };
}

export function groupShotsByScene(shots: Shot[], scenes: Scene[], characters: Character[]) {
  return scenes.map((scene) => {
    const sceneShots = shots.filter((s) => s.sceneId === scene.id);
    const confirmed = sceneShots.filter((s) => s.directorConfirmed).length;
    return {
      sceneId: scene.id,
      sceneNo: scene.sceneNo,
      sceneTitle: scene.title,
      shots: sceneShots.map((s) => adaptShotToCard(s, characters)),
      confirmed,
      total: sceneShots.length,
      confirmedRate: sceneShots.length > 0 ? Math.round((confirmed / sceneShots.length) * 100) : 0,
      upstreamFresh: true,
      refreshNeeded: false,
    };
  });
}
