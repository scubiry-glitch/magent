import type { Character } from '../types';

export function adaptCharacterToCard(char: Character) {
  return {
    id: char.id,
    name: char.name,
    archetype: char.archetype,
    status: char.status,
    directorConfirmed: char.directorConfirmed,
    requiresReconfirm: char.requiresReconfirm ?? false,
    hasMainReference: !!char.mainReferenceImage,
    candidateCount: char.candidateImages.length,
    traits: char.traits,
  };
}

export function getCharacterCompleteness(char: Character): { score: number; missing: string[] } {
  const fields: Array<{ key: keyof Character; weight: number }> = [
    { key: 'name', weight: 15 },
    { key: 'archetype', weight: 15 },
    { key: 'ageRange', weight: 10 },
    { key: 'appearance', weight: 20 },
    { key: 'traits', weight: 10 },
    { key: 'costume', weight: 10 },
    { key: 'mainReferenceImage', weight: 20 },
  ];
  let total = 0, filled = 0;
  const missing: string[] = [];
  for (const f of fields) {
    total += f.weight;
    const v = (char as any)[f.key];
    if (v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0)) {
      missing.push(f.key);
    } else {
      filled += f.weight;
    }
  }
  return { score: Math.round((filled / total) * 100), missing };
}
