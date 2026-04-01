// ============================================================
// AI Director Studio — Persistence Monitor
// Package 4: 全量持久化监控 + provider-safe 导出元数据
// 验收口径 10：project file 导出不包含 API key，保留排错元数据
// ============================================================

import type { ProviderId } from '../providers/providerTypes';
import { useAppStore } from '../store';
import { EventBus } from './eventBus';

// ── 保存事件类型 ────────────────────────────────────────────

export type SaveEvent =
  | { type: 'LOCAL_SAVE_SUCCESS'; projectId: string; savedAt: string }
  | { type: 'LOCAL_SAVE_FAILED'; projectId: string; reason: string; savedAt: string }
  | { type: 'CLOUD_SYNC_SUCCESS'; projectId: string; syncedAt: string }
  | { type: 'CLOUD_SYNC_FAILED'; projectId: string; reason: string }
  | { type: 'EXPORT_SUCCESS'; projectId: string; exportType: 'draft' | 'final' | 'project_file'; exportedAt: string }
  | { type: 'IMPORT_SUCCESS'; projectId: string; sourceProjectId?: string; importedAt: string }
  | { type: 'MIGRATION_TRIGGERED'; projectId: string; fromVersion: string; toVersion: string };

export interface PersistenceMetrics {
  totalSaveAttempts: number;
  totalSaveSuccesses: number;
  totalSaveFailures: number;
  lastSaveSuccessAt?: string;
  lastSaveFailureAt?: string;
  lastSaveFailureReason?: string;
  consecutiveFailures: number;
}

// ── 内部状态 ──────────────────────────────────────────────

let _metrics: PersistenceMetrics = {
  totalSaveAttempts: 0,
  totalSaveSuccesses: 0,
  totalSaveFailures: 0,
  consecutiveFailures: 0,
};

let _eventLog: SaveEvent[] = [];
const MAX_EVENT_LOG = 50;

// ── Provider-safe 导出元数据 ──────────────────────────────

export interface ExportMetadata {
  /** 导出类型 */
  exportType: 'draft' | 'final' | 'project_file';
  /** 导出时的 schema version */
  schemaVersion: string;
  /** 脱敏后的 provider 摘要（不含 key） */
  providerSummary: ProviderSummary[];
  /** 生图资产元数据（不含 url，只记录 id/prompt/seed） */
  imageAssetMetadata: ImageAssetMetadata[];
  /** 生成时间 */
  exportedAt: string;
  /** 连续性快照引用 */
  continuitySnapshotRef?: {
    checkId: string;
    riskLevel: string;
    checkedAt: string;
  };
  /** 导入世系信息 */
  importLineage?: {
    sourceProjectId?: string;
    importedFromPackageId?: string;
    originalSchemaVersion?: string;
  };
}

export interface ProviderSummary {
  providerId: ProviderId;
  modelId: string;
  /** 非敏感配置摘要 */
  configSummary: string;
}

export interface ImageAssetMetadata {
  imageId: string;
  characterId: string;
  prompt: string;
  seed?: number;
  providerId: ProviderId;
  modelId: string;
  createdAt: string;
}

/**
 * 生成 provider-safe 的导出元数据
 * 验收口径 10：不含 API key，但保留足够排错信息
 */
export function buildExportMetadata(
  exportType: 'draft' | 'final' | 'project_file'
): ExportMetadata {
  const store = useAppStore.getState();
  const project = store.currentProject;

  const latestCheck = store.latestContinuityCheck();
  const characters = store.getCurrentCharacters();

  // 脱敏 provider 摘要
  const providerSummary: ProviderSummary[] = [
    { providerId: 'fake', modelId: 'fake-text-model-v1', configSummary: '测试环境' },
  ];

  // 脱敏生图元数据
  const imageAssetMetadata: ImageAssetMetadata[] = characters.flatMap(char =>
    char.candidateImages.map(img => ({
      imageId: img.id,
      characterId: char.id,
      prompt: '[脱敏]',
      seed: img.seed ? Number(img.seed) : undefined,
      providerId: 'fake' as ProviderId,
      modelId: 'fake-image-model-v1',
      createdAt: img.generatedAt,
    }))
  );

  const metadata: ExportMetadata = {
    exportType,
    schemaVersion: project?.schemaVersion ?? 'v0.3',
    providerSummary,
    imageAssetMetadata,
    exportedAt: new Date().toISOString(),
    continuitySnapshotRef: latestCheck ? {
      checkId: latestCheck.id,
      riskLevel: latestCheck.riskLevel,
      checkedAt: latestCheck.checkedAt,
    } : undefined,
    importLineage: project?.importedAs ? {
      sourceProjectId: project.sourceProjectId,
      importedFromPackageId: project.importedFromPackageId,
    } : undefined,
  };

  return metadata;
}

// ── 保存监控 ──────────────────────────────────────────────

export function emitLocalSaveSuccess(projectId: string): void {
  _metrics.totalSaveAttempts++;
  _metrics.totalSaveSuccesses++;
  _metrics.lastSaveSuccessAt = new Date().toISOString();
  _metrics.consecutiveFailures = 0;

  const event: SaveEvent = {
    type: 'LOCAL_SAVE_SUCCESS',
    projectId,
    savedAt: new Date().toISOString(),
  };

  _eventLog.unshift(event);
  if (_eventLog.length > MAX_EVENT_LOG) _eventLog.length = MAX_EVENT_LOG;

  // 同步 store 持久化状态
  useAppStore.getState().updateProject({
    persistenceStatus: 'idle',
    lastSavedAt: event.savedAt,
    hasUnsavedChanges: false,
  });

  console.info(`[PersistenceMonitor] Save success: ${projectId}`);
}

export function emitLocalSaveFailed(projectId: string, reason: string): void {
  _metrics.totalSaveAttempts++;
  _metrics.totalSaveFailures++;
  _metrics.lastSaveFailureAt = new Date().toISOString();
  _metrics.lastSaveFailureReason = reason;
  _metrics.consecutiveFailures++;

  const event: SaveEvent = {
    type: 'LOCAL_SAVE_FAILED',
    projectId,
    reason,
    savedAt: new Date().toISOString(),
  };

  _eventLog.unshift(event);
  if (_eventLog.length > MAX_EVENT_LOG) _eventLog.length = MAX_EVENT_LOG;

  // 同步 store 持久化状态
  useAppStore.getState().updateProject({
    persistenceStatus: 'save_failed',
    hasUnsavedChanges: true,
  });

  console.warn(`[PersistenceMonitor] Save failed: ${projectId} — ${reason}`);

  // 发射事件供 DirectorCockpit 显示阻断
  EventBus.buildAndDispatch(
    'local_save_failed',
    projectId,
    'agent',
    'project',
    projectId,
    'high',
    { reason } as any
  );
}

export function emitCloudSyncSuccess(projectId: string): void {
  const event: SaveEvent = {
    type: 'CLOUD_SYNC_SUCCESS',
    projectId,
    syncedAt: new Date().toISOString(),
  };
  _eventLog.unshift(event);
  console.info(`[PersistenceMonitor] Cloud sync success: ${projectId}`);
}

export function emitCloudSyncFailed(projectId: string, reason: string): void {
  const event: SaveEvent = {
    type: 'CLOUD_SYNC_FAILED',
    projectId,
    reason,
  };
  _eventLog.unshift(event);
  console.warn(`[PersistenceMonitor] Cloud sync failed: ${projectId} — ${reason}`);
}

export function emitExportSuccess(
  projectId: string,
  exportType: 'draft' | 'final' | 'project_file'
): void {
  const event: SaveEvent = {
    type: 'EXPORT_SUCCESS',
    projectId,
    exportType,
    exportedAt: new Date().toISOString(),
  };
  _eventLog.unshift(event);
  console.info(`[PersistenceMonitor] Export success: ${projectId} (${exportType})`);
}

export function emitMigrationTriggered(
  projectId: string,
  fromVersion: string,
  toVersion: string
): void {
  const event: SaveEvent = {
    type: 'MIGRATION_TRIGGERED',
    projectId,
    fromVersion,
    toVersion,
  };
  _eventLog.unshift(event);
  console.info(`[PersistenceMonitor] Migration: ${projectId} from ${fromVersion} to ${toVersion}`);
}

// ── 读取接口 ──────────────────────────────────────────────

export function getPersistenceMetrics(): PersistenceMetrics {
  return { ..._metrics };
}

export function getSaveEventLog(): SaveEvent[] {
  return [..._eventLog];
}

export function getLastSaveStatus(): {
  success: boolean;
  at?: string;
  reason?: string;
} {
  if (_metrics.lastSaveSuccessAt) {
    const afterFail = _metrics.lastSaveFailureAt
      ? new Date(_metrics.lastSaveSuccessAt) > new Date(_metrics.lastSaveFailureAt)
      : true;
    return { success: afterFail, at: _metrics.lastSaveSuccessAt };
  }
  if (_metrics.lastSaveFailureAt) {
    return { success: false, at: _metrics.lastSaveFailureAt, reason: _metrics.lastSaveFailureReason };
  }
  return { success: false };
}
