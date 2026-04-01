// Stub for migration utilities
import type { Project, Character, Scene, Shot, StartupResult, ContinuityCheckResult } from '../types';

export type SchemaVersion = 'v0.1' | 'v0.2' | 'v0.3' | string;

export interface MigrationContext {
  projectId: string;
  fromVersion: string;
  toVersion: string;
}

export interface MigratedData {
  project: Project;
  characters: Character[];
  scenes: Scene[];
  shots: Shot[];
  startupResults: StartupResult[];
  continuityChecks: ContinuityCheckResult[];
}

export interface MigrationRecord {
  projectId: string;
  fromVersion: string;
  toVersion: string;
  migratedAt: string;
  triggerPoint: string;
}

export function migrateProjectData(
  data: {
    project: Project;
    characters: Character[];
    scenes: Scene[];
    shots: Shot[];
    startupResults: StartupResult[];
    continuityChecks: ContinuityCheckResult[];
  },
  triggerPoint: string
): { migratedData: MigratedData; migrationResult: MigrationRecord } {
  const { project, characters, scenes, shots, startupResults, continuityChecks } = data;
  const targetVersion = 'v0.3';
  const fromVersion = project.schemaVersion ?? 'v0.1';

  console.log('[Migration] Migrating project:', project.id, 'from:', fromVersion, 'to:', targetVersion);

  const migratedProject: Project = {
    ...project,
    schemaVersion: targetVersion as SchemaVersion,
    updatedAt: new Date().toISOString(),
  } as Project;

  return {
    migratedData: {
      project: migratedProject,
      characters,
      scenes,
      shots,
      startupResults,
      continuityChecks,
    },
    migrationResult: {
      projectId: project.id,
      fromVersion,
      toVersion: targetVersion,
      migratedAt: new Date().toISOString(),
      triggerPoint,
    },
  };
}

export function saveMigrationRecord(projectId: string, record: MigrationRecord): void {
  console.log('[Migration] Saved migration record:', projectId, record);
}

export function getMigrationPlan(fromVersion: string, toVersion: string): string[] {
  const migrations: string[] = [];
  if (fromVersion < 'v0.2' && toVersion >= 'v0.2') {
    migrations.push('add_persistence_fields');
  }
  if (fromVersion < 'v0.3' && toVersion >= 'v0.3') {
    migrations.push('add_agent_config');
  }
  return migrations;
}
