// ============================================================
// AI Director Studio — V0.2「真实项目驱动版」TypeScript 类型系统
// 严格遵循 spec 第 13 节数据模型，所有实体必须带 projectId
// ============================================================

// ── Project ──────────────────────────────────────────────────

export type ProjectPhase =
  | 'startup'
  | 'characters'
  | 'story'
  | 'shots'
  | 'continuity'
  | 'delivery';

export type ProjectStatus =
  | 'draft'
  | 'in_progress'
  | 'review_pending'
  | 'blocked'
  | 'ready_for_export'
  | 'archived';

export type ContinuityState =
  | 'normal'
  | 'minor_deviation'
  | 'major_deviation'
  | 'conflict'
  | 'processed_pending_confirm';

export type ProjectMode = 'advance' | 'discuss';

export interface Project {
  id: string;
  name: string;
  summary: string;
  // 创建参数（驱动 Startup）
  entryType: ProjectEntryType;
  brief: string;
  duration: ProjectDuration;
  style: string;
  outputGoal: ProjectOutputGoal;
  // 状态机
  phase: ProjectPhase;
  status: ProjectStatus;
  continuityState: ContinuityState;
  directorConfirmed: boolean;
  directorConfirmedAt?: string;
  mode: ProjectMode;
  // 版本指针
  currentStartupVersionId?: string;
  lastContinuityCheckAt?: string;
  // 导出计数
  exportDraftCount?: number;
  exportFinalCount?: number;
  // 元数据
  updatedAt: string;
  createdAt?: string;
  // V5: 工程文件导入标记
  importedAs?: 'new_working_project';
  // V6: 持久化元数据
  schemaVersion?: SchemaVersion;           // 默认 'v0.2'，新项目为 'v0.3'
  persistenceMode?: PersistenceMode;        // 默认 'local_only'
  persistenceStatus?: PersistenceStatus;    // 默认 'idle'
  lastSavedAt?: string;
  hasUnsavedChanges?: boolean;
  sourceProjectId?: string;
  importedFromPackageId?: string;
  importedAsNewWorkingProject?: boolean;
  hasShownBackupReminder?: boolean;
}

export type ProjectEntryType = 'idea' | 'script' | 'novel';
export type ProjectDuration = 'short' | 'feature' | 'series' | 'commercial';
export type ProjectOutputGoal = 'outline' | 'script' | 'shot_plan' | 'storyboard';

// ── StartupResult ──────────────────────────────────────────────

export type StartupGenerationMode = 'initial' | 'regenerate' | 'forked';

export interface StartupCharacterSeed {
  name: string;
  role: string;
  motivation: string;
  traits?: string[];
}

export interface StartupSceneSeed {
  id: string;
  order: number;
  title: string;
  goal: string;
  conflict?: string;
  characters?: string;
}

export interface StartupResult {
  id: string;
  projectId: string;
  versionId: string;          // 版本号，支持多次再生成
  sourceBrief: string;
  sourceEntryType: ProjectEntryType;
  hook: string;
  premise: string;
  world: string;
  characterSeeds: StartupCharacterSeed[];
  sceneSeeds: StartupSceneSeed[];
  generationMode: StartupGenerationMode;
  isSaved: boolean;
  createdAt: string;
  savedAt?: string;
}

// ── CharacterAsset ────────────────────────────────────────────

export type CharacterStatus =
  | 'not_started'
  | 'basic_completed'
  | 'ready_to_generate'
  | 'review_pending'
  | 'director_confirmed';

export interface CharacterCandidateImage {
  id: string;
  url: string;
  seed?: string;
  generatedAt: string;
}

export interface Character {
  id: string;
  projectId: string;
  // 基础字段
  name: string;
  archetype: string;
  ageRange: string;
  appearance: string;
  traits: string[];
  costume: string;
  // 状态机
  status: CharacterStatus;
  directorConfirmed: boolean;
  requiresReconfirm?: boolean;   // 高影响变更后强制重新确认
  // 图像资产
  candidateImages: CharacterCandidateImage[];
  mainReferenceImage?: CharacterCandidateImage;
  // Prompt 草案
  imagePrompt: string;
  consistencyKeywords: string;
  negativeKeywords?: string;
  // 元数据
  updatedAt: string;
}

// ── SceneVersion ──────────────────────────────────────────────

export type SceneStatus =
  | 'draft'
  | 'polished'
  | 'director_pending'
  | 'director_confirmed'
  | 'review_pending';

export type SceneSource = 'manual' | 'startup_import' | 'ai_expand' | 'ai_polish';

export interface Scene {
  id: string;
  projectId: string;
  sceneNo: string;             // e.g. "S01"
  order: number;               // 排序
  // 内容（按 spec 最小字段）
  title: string;
  goal: string;
  conflict: string;
  details: string;
  dialogue: string;
  visualAnchor: string;        // spec 新增：可拍的视觉动作支点
  // 当前版本
  currentVersionNo: number;
  // 状态机
  status: SceneStatus;
  directorConfirmed: boolean;
  source: SceneSource;
  updatedAt: string;
}

export interface SceneVersion {
  id: string;
  projectId: string;
  sceneId: string;
  versionNo: number;
  // 版本快照内容
  title: string;
  goal: string;
  conflict: string;
  details: string;
  dialogue: string;
  visualAnchor: string;
  // 状态
  status: SceneStatus;
  directorConfirmed: boolean;
  source: SceneSource;
  updatedAt: string;
}

// ── ShotPlanItem ─────────────────────────────────────────────

export type ShotStatus =
  | 'draft'
  | 'generated'
  | 'director_pending'
  | 'director_confirmed'
  | 'review_pending';

export interface Shot {
  id: string;
  projectId: string;
  sceneId: string;
  shotNo: string;              // e.g. "S01-01"
  // spec 最小字段
  description: string;
  framing: string;
  cameraMovement: string;
  lensLanguage: string;
  continuityNotes: string;
  characterRefs: string[];     // 角色 ID 引用
  // 版本
  version: number;
  // 状态机
  status: ShotStatus;
  directorConfirmed: boolean;
  // Prompt 草案
  prompt: string;
  updatedAt: string;
}

// ── ContinuityCheck ───────────────────────────────────────────

export type RiskLevel = 'pass' | 'watch' | 'warning' | 'block';

export interface ContinuityIssue {
  issueId: string;
  riskLevel: RiskLevel;
  type: 'character_consistency' | 'scene_version_deviation' | 'shot_plan_deviation' | 'export_block';
  summary: string;
  affectedCharacterIds: string[];
  affectedSceneIds: string[];
  affectedShotIds: string[];
  recommendedActions: string[];
  requiresDirectorReconfirm: boolean;
  // V3 新增字段
  repairPriority?: 'now' | 'next' | 'later';   // V3: 修复优先级
  estimatedImpact?: string;                     // V3: 影响估算
  // 同步字段白名单（只读，禁止自动覆盖）
  whitelistSyncFields?: string[];
}

export type RepairActionType = 'refresh_scene_shots' | 'mark_review_pending' | 'request_director_reconfirm' | 'acknowledge_known_risk';

export interface RepairAction {
  actionType: RepairActionType;
  targetType: 'character' | 'scene' | 'shot';
  targetId: string;
  reason: string;
  estimatedImpact: string;
}

export interface ContinuityCheckResult {
  id: string;
  projectId: string;
  riskLevel: RiskLevel;
  summary: string;
  // V3 增强字段
  rebuildScope?: string[];                      // V3: 需重建范围
  rebuildPriority?: string[];                    // V3: 重建优先级排序
  primaryRecommendedAction?: RepairAction;       // V3: 最优先推荐动作
  minimalRepairActions?: RepairAction[];         // V3: 最小修复动作集
  affectedCharacterIds: string[];
  affectedSceneIds: string[];
  affectedShotIds: string[];
  blockedActions: string[];
  whitelistSyncFields: string[];
  recommendedActions: string[];
  requiresDirectorReconfirm: boolean;
  issues: ContinuityIssue[];
  checkedAt: string;
  triggerEventType: ProjectEventType;
  // V6 增强
  comparedVersionRefs?: Array<{
    entityType: 'startup' | 'character' | 'scene' | 'shot';
    entityId: string;
    versionId: string;
    label: string;
    comparedAt: string;
  }>;
}

// ── ExportRecord ──────────────────────────────────────────────

export type ExportType = 'draft' | 'final';
export type ExportStatus = 'pending' | 'success' | 'blocked' | 'failed';

export interface ExportRecord {
  id: string;
  projectId: string;
  type: ExportType;
  status: ExportStatus;
  exportVersion: string;
  snapshotVersion?: string;
  exportedAt: string;
  blockReason?: string;        // blocked 时填写阻断原因
}

// ── ProjectEvent ──────────────────────────────────────────────

export type ProjectEventType =
  | 'create_project'
  | 'switch_project'
  | 'generate_startup_result'
  | 'save_startup_result'
  | 'create_character_asset'       // V2 新增
  | 'generate_character_images'
  | 'set_main_reference_image'
  | 'replace_main_reference_image'  // 高影响
  | 'import_startup_scenes'
  | 'generate_scene_outline'       // V2 新增
  | 'polish_scene_text'            // V2 新增
  | 'save_story_version'
  | 'request_director_confirmation' // V2 新增
  | 'generate_shot_plan'
  | 'save_shot_version'
  | 'run_continuity_check'
  | 'export_draft_package'
  | 'export_final_package'
  | 'update_agent_route_policy'
  | 'update_agent_model_config'
  | 'director_confirm_character'
  | 'director_confirm_scene'
  | 'director_confirm_shot'
  // V5 新增
  | 'roundtable_created'
  | 'roundtable_completed'
  | 'roundtable_resolved'
  | 'export_project_file'
  | 'project_imported'
  | 'local_save_failed'; // V7: 系统级保存失败事件

export type ImpactLevel = 'low' | 'medium' | 'high';
export type EventActor = 'user' | 'agent';
export type TargetType = 'project' | 'character' | 'scene' | 'shot' | 'startup_result' | 'export' | 'roundtable';

export interface ProjectEvent {
  eventId: string;
  eventType: ProjectEventType;
  projectId: string;
  actor: EventActor;
  impactLevel: ImpactLevel;
  targetType: TargetType;
  targetId: string;
  triggeredAt: string;
  // 高影响事件附加字段
  affectedSceneCount?: number;
  affectedShotCount?: number;
  requiresDirectorReconfirm?: boolean;
  payload?: Record<string, unknown>;
}

// ── Agent ─────────────────────────────────────────────────────

export type AgentId = 'producer' | 'director' | 'writer_a' | 'writer_b' | 'cinematographer' | 'continuity';

export interface AgentConfig {
  id: AgentId;
  name: string;
  description: string;        // 职责描述
  useCustomModel: boolean;
  provider: string;
  baseUrl: string;
  apiKey: string;
  modelId: string;
  temperature: number;
  maxTokens: number;
  timeoutMs: number;
  retryCount: number;
  budgetMode: 'economy' | 'balanced' | 'quality';
  fallbackEnabled: boolean;
  fallbackModelId: string;
  systemPrompt?: string;
}

export type ActionType =
  | 'jump_to_page'
  | 'mark_confirmed'
  | 'generate_scene_list'
  | 'rewrite_scene'
  | 'generate_shot_plan'
  | 'open_sync_checklist'
  | 'run_partial_sync'
  | 'export_draft_package'
  | 'export_final_package'
  | 'regenerate_character_images';

export interface RecommendedAction {
  actionId: string;
  label: string;
  actionType: ActionType;
  targetPage?: string;
  priority: 'low' | 'medium' | 'high';
}

export interface AgentOutput {
  agentId: AgentId;
  agentName: string;
  projectId: string;
  projectName: string;
  pageContext: string;
  mode: ProjectMode;
  status: string;
  currentJudgment: string;
  mainSuggestion: string;
  riskAlert: string[];
  recommendedActions: RecommendedAction[];
  targetId: string;
  payload?: Record<string, unknown>;
  meta?: Record<string, unknown>;
}

// ── Preferences ───────────────────────────────────────────────

export type InfluenceScope =
  | 'startup_recommendation'
  | 'character_visual_hint'
  | 'scene_rhythm_hint'
  | 'shot_language_hint'
  | 'export_pack_hint';

export interface CreatorPreference {
  id: string;
  key: string;
  value: string;
  influenceScope: InfluenceScope;
  confidence: 'low' | 'medium' | 'high';
  sourceProjectIds: string[];
  lastAppliedAt?: string;
}

// ── 路由策略 ──────────────────────────────────────────────────

export type RoutingStrategy = 'default' | 'high_quality' | 'low_cost' | 'manual';

export interface AgentRoutingPolicy {
  agentId: AgentId;
  strategy: RoutingStrategy;
  override?: Partial<AgentConfig>;   // 手动指定时覆盖
}

// ── V5: Director Cockpit ──────────────────────────────────────

export type CockpitViewState =
  | 'no_project'
  | 'loading'
  | 'healthy'
  | 'warning'
  | 'blocked'
  | 'imported_copy_review'
  | 'save_failed';

// ── V5: Roundtable ────────────────────────────────────────────

export type RoundtableTargetType =
  | 'character'
  | 'scene'
  | 'shot_group'
  | 'startup_version'
  | 'project'
  | 'export_decision';

export type RoundtableTriggerReason =
  | 'continuity_block'
  | 'direction_conflict'
  | 'rewrite_decision'
  | 'repair_decision'
  | 'export_decision';

export type RoundtableStatus =
  | 'draft'
  | 'ready'
  | 'running'
  | 'awaiting_director_decision'
  | 'resolved'
  | 'deferred'
  | 'failed';

export type DirectorDecisionType =
  | 'accept_primary'
  | 'accept_alternative'
  | 'defer'
  | 'close';

export interface RoundtableDiscussion {
  id: string;
  projectId: string;
  topicType: string;
  targetType: RoundtableTargetType;
  targetId: string;
  triggerReason: RoundtableTriggerReason;
  sourcePage: string;
  selectedAgents: AgentId[];
  customPromptNote?: string;
  status: RoundtableStatus;
  createdAt: string;
  updatedAt: string;
}

export interface RoundtableMessage {
  id: string;
  discussionId: string;
  projectId: string;
  agent: AgentId;
  stance: string;
  reason: string;
  recommendedAction: string;
  riskNote?: string;
  priority: 'high' | 'medium' | 'low';
  createdAt: string;
}

export interface RoundtableConsensus {
  id: string;
  discussionId: string;
  projectId: string;
  consensusStatus: 'stale' | 'current';
  primaryAction: string;
  alternativeActions: string[];
  directorAttentionRequired: string[];
  summary: string;
  createdAt: string;
}

// ── V5: Project Import/Export ──────────────────────────────────

export interface ProjectFileManifest {
  package_type: 'draft' | 'final';
  package_version: string;
  project_id: string;
  project_name: string;
  exported_at: string;
  export_profile: string;
  director_confirmed: boolean;
  can_reimport: boolean;
  reimport_mode: 'new_project_only';
  includes_roundtable_records: boolean;
  source_project_id: string;
  // V6 增强
  vd_studio_version?: SchemaVersion;
  includes_recommendation_snapshot?: boolean;
  included_records_snapshot?: V6ProjectFileManifest['included_records'];
}

export interface ProjectImportRecord {
  id: string;
  sourceProjectId: string;
  newProjectId: string;
  fileName: string;
  importedAt: string;
  importMode: 'new_project_copy';
  includedRecords: {
    startupVersions: number;
    characters: number;
    scenes: number;
    shots: number;
    continuityChecks: number;
    roundtableDiscussions: number;
    roundtableMessages: number;
    roundtableConsensus: number;
    projectEvents: number;
  };
  status: 'success' | 'failed';
  // V6 增强
  packageVersion?: SchemaVersion;
  preservedConfirmedState?: boolean;
  migrationStatus?: 'not_needed' | 'completed' | 'deferred';
  /** 推荐快照信息 */
  recommendationSnapshotIncluded?: boolean;
}

// ── V6: Timeline / Version Repair ────────────────────────────────

export type RebuiltScope =
  | 'none'      // 当前镜头表无需重建
  | 'single_shot'   // 仅少量镜头需修订
  | 'scene_only'     // 仅受影响场次需刷新
  | 'character_related'  // 与角色变化相关镜头需刷新
  | 'full';     // 建议重建整版镜头表

export type TimelineEntityType =
  | 'startup'
  | 'character'
  | 'scene'
  | 'shot'
  | 'continuity'
  | 'export';

export interface TimelineItem {
  id: string;
  projectId: string;
  eventId: string;        // 关联的 ProjectEvent
  itemType: TimelineEntityType;
  entityId: string;
  entityTitle: string;    // 人类可读名称
  actionLabel: string;    // 人类可读动作
  riskLevel: 'none' | 'low' | 'medium' | 'high';
  versionLabel: string;    // 当前版 / 确认版 / 已过期 等
  hasFork: boolean;
  affectedSceneCount: number;
  affectedShotCount: number;
  triggeredAt: string;
}

export interface VersionBranchItem {
  entityType: 'startup' | 'scene' | 'shot';
  entityId: string;
  entityTitle: string;
  currentVersionId: string;
  confirmedVersionId?: string;
  previousVersionId?: string;
  hasFork: boolean;
  latestBranchType?: 'regenerate' | 'ai_expand' | 'ai_polish' | 'partial_refresh';
}

export interface CompareRequest {
  id: string;
  projectId: string;
  entityType: 'scene' | 'shot';
  entityId: string;
  leftVersionId: string;
  rightVersionId: string;
  compareMode: 'current_vs_confirmed' | 'current_vs_previous';
}

export interface CompareResult {
  requestId: string;
  modifiedFields: Array<{ field: string; leftValue: string; rightValue: string }>;
  summary: string;
  isSignificant: boolean;
}

export type ShotRefreshActionType =
  | 'refresh_affected_scenes'
  | 'mark_review_pending'
  | 'view_repair_suggestion'
  | 'full_regenerate';

export interface ShotRefreshAction {
  actionType: ShotRefreshActionType;
  targetType: 'scene' | 'shot';
  targetId: string;
  affectedSceneIds: string[];
  preserveUnaffected: boolean;
  newShotVersionPackId?: string;
  priority: 'now' | 'next' | 'later';
  reason: string;
  estimatedImpact: string;
}

export interface ExportProfile {
  key: 'standard' | 'director_brief' | 'production_review';
  label: string;
  description: string;
}

export interface PackageSection {
  key: string;
  label: string;
  status: 'ready' | 'pending' | 'missing' | 'blocked';
  itemCount: number;
  confirmedCount: number;
  summary: string;
}

// ── V6: Persistence & Migration Types ─────────────────────────────

/** V6 三层持久化架构的运行模式 */
export type PersistenceMode = 'local_only' | 'local_with_backup';

/** V6 本机持久化的实时状态 */
export type PersistenceStatus =
  | 'saved_local'       // 已成功保存到本机
  | 'saving_local'       // 正在保存到本机
  | 'save_failed'        // 本机保存失败
  | 'idle';              // 空闲状态，未发生任何保存

/** V6 工程文件包的 schema 版本 */
export type SchemaVersion = 'v0.2' | 'v0.3';

/** V6 懒迁移的触发时机 */
export type MigrationTriggerPoint =
  | 'project_open'           // 首次打开项目时
  | 're_run_continuity'      // 重新运行连续性检查时
  | 'save_new_version'       // 保存新版本时
  | 'final_export';          // 最终导出时

/** V6 迁移字段追加记录 */
export interface MigrationFieldAppend {
  fieldName: string;
  defaultValue: unknown;
  addedAt: MigrationTriggerPoint;
  schemaVersion: SchemaVersion;
}

/** V6 项目级别的持久化元数据 */
export interface ProjectPersistenceMeta {
  projectId: string;
  /** 当前 schema 版本，用于迁移判断 */
  schemaVersion: SchemaVersion;
  /** 懒迁移追加的字段记录 */
  migrationHistory: MigrationFieldAppend[];
  /** 最近一次迁移时间 */
  lastMigratedAt?: string;
  /** 当前运行模式 */
  persistenceMode: PersistenceMode;
  /** 本机保存状态 */
  persistenceStatus: PersistenceStatus;
  /** 最近一次本机保存时间 */
  lastSavedAt?: string;
  /** 当前是否存在未保存修改 */
  hasUnsavedChanges: boolean;
  /** 导入副本来源项目 ID */
  sourceProjectId?: string;
  /** 导入副本来源的 package ID */
  importedFromPackageId?: string;
  /** 是否作为新工作副本导入 */
  importedAsNewWorkingProject: boolean;
  /** 是否首次提醒过导出备份 */
  hasShownBackupReminder: boolean;
}

/** V6 工程文件层：导出时的 manifest */
export interface V6ProjectFileManifest {
  /** 包格式版本 */
  vd_studio_version: SchemaVersion;
  /** 导出时间 */
  exported_at: string;
  /** 包类型：draft(草案) / final(正式) */
  package_type: 'draft' | 'final';
  /** 原项目 ID */
  original_project_id: string;
  /** 原项目名称 */
  original_project_name: string;
  /** 导出 profile */
  export_profile: 'standard' | 'director_brief' | 'production_review';
  /** 导演是否已确认 */
  director_confirmed: boolean;
  /** 是否可重新导入 */
  can_reimport: boolean;
  /** 重新导入模式 */
  reimport_mode: 'new_project_only';
  /** 包含的记录数量快照 */
  included_records: {
    startup_versions: number;
    characters: number;
    scenes: number;
    shots: number;
    continuity_checks: number;
    roundtable_discussions: number;
    roundtable_messages: number;
    roundtable_consensus: number;
    project_events: number;
  };
  /** 是否包含推荐快照 */
  includes_recommendation_snapshot: boolean;
}

/** V6 工程文件层：推荐快照（只做建议，不覆盖事实） */
export interface RecommendationSnapshot {
  /** 推荐快照生成时间 */
  generatedAt: string;
  /** 推荐来源：agent_route / continuity_check / roundtable */
  source: 'agent_route' | 'continuity_check' | 'roundtable';
  /** 推荐快照内容（JSON 字符串化） */
  content: string;
  /** 推荐理由 */
  reason: string;
  /** 推荐级别 */
  priority: 'high' | 'medium' | 'low';
}

/** V6 导入结果摘要 */
export interface ImportResultSummary {
  importId: string;
  sourceProjectId: string;
  sourceProjectName: string;
  newProjectId: string;
  newProjectName: string;
  importedAs: 'new_working_project';
  packageVersion: SchemaVersion;
  importedAt: string;
  includedRecords: {
    startupVersions: number;
    characters: number;
    scenes: number;
    shots: number;
    continuityChecks: number;
    roundtableDiscussions: number;
    roundtableMessages: number;
    roundtableConsensus: number;
    projectEvents: number;
  };
  preservedConfirmedState: boolean;
  /** 确认状态被保留，但如果修改事实字段则立即 review_pending */
  confirmationNote: string;
  /** 推荐的下一个步骤 */
  recommendedNextSteps: Array<{
    label: string;
    route: string;
    priority: 'high' | 'medium' | 'low';
  }>;
  /** 导入时的迁移状态 */
  migrationStatus: 'not_needed' | 'completed' | 'deferred';
}

/** V6 监控指标事件 */
export type MonitorEventType =
  | 'ownership_mismatch'           // 项目隔离失守
  | 'local_save_failed'            // 本机保存失败
  | 'export_final_blocked'         // 最终导出被阻断
  | 'export_final_success'         // 最终导出成功
  | 'continuity_check_failed'      // 连续性检查失败
  | 'cache_project_key_mismatch'   // 缓存串项目
  | 'schema_migration_triggered'   // 触发了 schema 迁移
  | 'schema_migration_completed';  // schema 迁移完成

export interface MonitorEvent {
  eventId: string;
  eventType: MonitorEventType;
  projectId?: string;
  timestamp: string;
  details?: string;
  severity: 'info' | 'warning' | 'error';
}

/** V6 导出工程文件返回类型 */
export interface ProjectFileExportResult {
  success: boolean;
  fileName: string;
  manifest: V6ProjectFileManifest;
  /** 如果是 .vdstudio.zip 格式，blob 存在 */
  blob?: Blob;
  /** 如果是 .vdproj 格式，JSON 字符串存在 */
  jsonString?: string;
  error?: string;
}

/** V6 导入工程文件返回类型 */
export interface ProjectFileImportResult {
  success: boolean;
  importId?: string;
  newProjectId?: string;
  newProjectName?: string;
  summary?: ImportResultSummary;
  errors?: string[];
  warnings?: string[];
  /** 迁移是否需要稍后完成（deferred） */
  migrationDeferred?: boolean;
}

/** V6 工程文件验证错误类型 */
export interface ProjectFileValidationError {
  field: string;
  message: string;
  severity: 'error' | 'warning';
}
