import { useAppStore } from '../../store';
import type { ExportType, ContinuityCheckResult } from '../../types';

export interface ExportPackageParams {
  type: ExportType;
  includeRecommendationSnapshot?: boolean;
}

export interface ExportPackageResult {
  success: boolean;
  exportId: string;
  exportVersion: string;
  snapshotVersion?: string;
  blockReason?: string;
  blockedActions?: string[];
}

/**
 * Export Package Tool
 * Builds an export manifest with continuity snapshot reference.
 * For final exports, validates continuity state first.
 */
export function exportPackageTool(
  params: ExportPackageParams
): ExportPackageResult {
  const state = useAppStore.getState();
  const { currentProjectId, currentProject } = state;

  if (!currentProjectId || !currentProject) {
    return {
      success: false,
      exportId: '',
      exportVersion: '',
      blockReason: 'No current project',
    };
  }

  const { type, includeRecommendationSnapshot = false } = params;

  // For final exports, run continuity check and validate
  if (type === 'final') {
    const continuityCheck = state.latestContinuityCheck();
    
    // Check if continuity check passes
    if (continuityCheck?.riskLevel === 'block') {
      const record = state.exportPackage('final');
      return {
        success: false,
        exportId: record.id,
        exportVersion: record.exportVersion,
        blockReason: record.blockReason ?? 'Continuity check blocked',
        blockedActions: continuityCheck.blockedActions,
      };
    }

    // Check confirmation completeness
    const characters = state.getCurrentCharacters();
    const scenes = state.getCurrentScenes();
    const shots = state.getCurrentShots();

    const unconfirmedChars = characters.filter(c => !c.directorConfirmed);
    const unconfirmedScenes = scenes.filter(s => !s.directorConfirmed);
    const unconfirmedShots = shots.filter(s => !s.directorConfirmed);

    if (unconfirmedChars.length > 0 || unconfirmedScenes.length > 0 || unconfirmedShots.length > 0) {
      const record = state.exportPackage('final');
      return {
        success: false,
        exportId: record.id,
        exportVersion: record.exportVersion,
        blockReason: `Confirmation incomplete: ${unconfirmedChars.length} chars, ${unconfirmedScenes.length} scenes, ${unconfirmedShots.length} shots unconfirmed`,
      };
    }

    // All checks passed
    const record = state.exportPackage('final');
    return {
      success: true,
      exportId: record.id,
      exportVersion: record.exportVersion,
      snapshotVersion: continuityCheck?.id,
    };
  }

  // Draft export - always allowed
  const record = state.exportPackage('draft');
  return {
    success: true,
    exportId: record.id,
    exportVersion: record.exportVersion,
  };
}

/**
 * Build export manifest for UI display
 */
export function buildExportManifest(): {
  projectId: string;
  projectName: string;
  directorConfirmed: boolean;
  continuityCheckStatus: string;
  exportProfiles: Array<{
    key: string;
    label: string;
    canExport: boolean;
    blockers: string[];
  }>;
} | null {
  const state = useAppStore.getState();
  const { currentProject } = state;

  if (!currentProject) {
    return null;
  }

  const continuityCheck = state.latestContinuityCheck();
  const canExportFinal = state.canExportFinal();

  return {
    projectId: currentProject.id,
    projectName: currentProject.name,
    directorConfirmed: currentProject.directorConfirmed,
    continuityCheckStatus: continuityCheck?.riskLevel ?? 'not_run',
    exportProfiles: [
      {
        key: 'draft',
        label: '草案包',
        canExport: true,
        blockers: [],
      },
      {
        key: 'final',
        label: '正式包',
        canExport: canExportFinal.ok,
        blockers: canExportFinal.reasons,
      },
    ],
  };
}
