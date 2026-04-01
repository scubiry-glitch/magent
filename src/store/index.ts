/**
 * AI Director Studio — 核心状态管理
 * V0.2「真实项目驱动版」
 *
 * 核心原则：
 * 1. 所有实体必须带 projectId（硬规则）
 * 2. 切换项目时完整刷新上下文（spec 14 节）
 * 3. 已确认内容被修改 → review_pending + requiresReconfirm
 * 4. 高影响动作触发事件 + 连续性检查
 */

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

// ─────────────────────────────────────────────────────────────
// Safe localStorage wrapper with error handling
// ─────────────────────────────────────────────────────────────

const STORAGE_KEY = 'ai-director-studio-v02';

function safeGetStoredState<T>(): T | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch (err) {
    console.error('[Store] Failed to read localStorage, clearing corrupted data:', err);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
    return null;
  }
}

function safeSetStoredState<T extends object>(state: T): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.error('[Store] Failed to write to localStorage:', err);
    if (err instanceof DOMException && err.name === 'QuotaExceededError') {
      console.error('[Store] localStorage quota exceeded, try clearing old projects');
    }
  }
}

function safeRemoveStoredState(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}

// Safe storage adapter for Zustand persist
const safeLocalStorage = {
  getItem: (name: string): string | null => {
    try {
      return localStorage.getItem(name);
    } catch {
      return null;
    }
  },
  setItem: (name: string, value: string): void => {
    try {
      localStorage.setItem(name, value);
    } catch (err) {
      console.error('[Store] localStorage setItem failed:', err);
    }
  },
  removeItem: (name: string): void => {
    try {
      localStorage.removeItem(name);
    } catch {
      // ignore
    }
  },
};
import {
  Project,
  ProjectPhase,
  ProjectStatus,
  ContinuityState,
  ProjectMode,
  ProjectEntryType,
  ProjectDuration,
  ProjectOutputGoal,
  StartupResult,
  Character,
  CharacterStatus,
  Scene,
  SceneVersion,
  SceneStatus,
  Shot,
  ShotStatus,
  ContinuityCheckResult,
  ContinuityIssue,
  RiskLevel,
  ExportRecord,
  ExportType,
  ExportStatus,
  ProjectEvent,
  AgentConfig,
  AgentId,
  AgentOutput,
  CreatorPreference,
  AgentRoutingPolicy,
  RoutingStrategy,
  CharacterCandidateImage,
  // V5 types
  CockpitViewState,
  RoundtableDiscussion,
  RoundtableMessage,
  RoundtableConsensus,
  RoundtableTargetType,
  RoundtableTriggerReason,
  RoundtableStatus,
  DirectorDecisionType,
  ProjectImportRecord,
  // V6 types
  TimelineItem,
  VersionBranchItem,
  CompareRequest,
  CompareResult,
  RebuiltScope,
  ShotRefreshAction,
  TimelineEntityType,
  ExportProfile,
  PackageSection,
  // V6 Operations types
  PersistenceMode,
  PersistenceStatus,
  SchemaVersion,
  ImportResultSummary,
} from '../types';
import { EventBus } from '../lib/eventBus';
import { getActiveImageProvider } from '../providers/providerRegistry';

// ─────────────────────────────────────────────────────────────
// 工具函数
// ─────────────────────────────────────────────────────────────

function uid(): string {
  return `${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

function now(): string {
  return new Date().toISOString();
}

// spec 16 节：强制同步白名单（只允许半自动同步这些方向）
export const WHITELIST_SYNC_FIELDS = {
  character_to_shot: ['costume', 'color_hint', 'texture_note', 'prop_note', 'silhouette_note'] as const,
  scene_to_shot: ['scene_goal_label', 'tension_level', 'time_of_day_note', 'location_note', 'weather_note'] as const,
  project_to_shot: ['pacing_hint', 'camera_energy_hint', 'tone_hint', 'visual_density_hint'] as const,
};

// spec 16 节：禁止自动覆盖的字段
export const FORBIDDEN_SYNC_FIELDS = new Set([
  'character.name',
  'character.archetype',
  'character.mainReferenceImage',
  'scene.goal',
  'scene.conflict',
  'shot.description',
  'shot.framing',
  'shot.cameraMovement',
  'shot.lensLanguage',
  'project.style',
  'project.outputGoal',
  'project.directorConfirmed',
]);

// ─────────────────────────────────────────────────────────────
// Store 接口
// ─────────────────────────────────────────────────────────────

interface AppState {
  // ── 当前活跃项目 ──────────────────────────────────────────
  currentProjectId: string | null;
  currentProject: Project | null;

  // ── 实体存储（均带 projectId） ─────────────────────────────
  projects: Project[];
  startupResults: StartupResult[];         // 按 projectId 隔离
  characters: Character[];                // 按 projectId 隔离
  scenes: Scene[];                        // 按 projectId 隔离
  sceneVersions: SceneVersion[];           // 按 projectId 隔离
  shots: Shot[];                           // 按 projectId 隔离
  continuityChecks: ContinuityCheckResult[]; // 按 projectId 隔离
  exportRecords: ExportRecord[];            // 按 projectId 隔离
  events: ProjectEvent[];                   // 按 projectId 隔离
  creatorPreferences: CreatorPreference[];

  // ── Agent ─────────────────────────────────────────────────
  globalAgentConfigs: Record<AgentId, AgentConfig>;
  projectAgentPolicies: AgentRoutingPolicy[];  // 当前项目的 override

  // ── 派生状态（根据 currentProjectId 过滤） ───────────────
  getCurrentStartupResults: () => StartupResult[];
  getCurrentCharacters: () => Character[];
  getCurrentScenes: () => Scene[];
  getCurrentSceneVersions: (sceneId: string) => SceneVersion[];
  getCurrentShots: () => Shot[];
  getCurrentContinuityChecks: () => ContinuityCheckResult[];
  getCurrentExportRecords: () => ExportRecord[];
  getCurrentEvents: () => ProjectEvent[];
  latestContinuityCheck: () => ContinuityCheckResult | null;
  latestContinuityRiskLevel: () => RiskLevel;
  canExportFinal: () => { ok: boolean; reasons: string[] };
  projectGateStatus: (page: ProjectPhase) => { canEnter: boolean; reason?: string; fixPath?: string };

  // ── 项目管理 ──────────────────────────────────────────────
  createProject: (data: {
    name: string;
    summary?: string;
    entryType: ProjectEntryType;
    brief?: string;
    duration: ProjectDuration;
    style?: string;
    outputGoal: ProjectOutputGoal;
  }) => Project;
  switchProject: (projectId: string) => void;
  updateProject: (patch: Partial<Project>) => void;
  advancePhase: (phase: ProjectPhase) => void;
  archiveProject: (projectId: string) => void;
  setProjectMode: (mode: ProjectMode) => void;

  // ── Startup ───────────────────────────────────────────────
  generateStartupResult: (data: Omit<StartupResult, 'id' | 'projectId' | 'isSaved' | 'createdAt'>) => StartupResult;
  saveStartupResult: (resultId: string) => void;

  // ── Character ──────────────────────────────────────────────
  createCharacter: (data: Omit<Character, 'id' | 'projectId' | 'status' | 'directorConfirmed' | 'candidateImages' | 'updatedAt'>) => Character;
  updateCharacter: (characterId: string, patch: Partial<Character>) => void;
  setMainReferenceImage: (characterId: string, imageId: string) => void;
  generateCharacterImages: (
    characterId: string,
    options?: {
      modelId?: string;
      mode?: 'speed' | 'balanced' | 'quality' | 'ultra';
      imageSize?: '512x512' | '768x768' | '1024x1024' | '1024x1792' | '1792x1024';
      candidateCount?: number;
      numInferenceSteps?: number;
      guidanceScale?: number;
    }
  ) => Promise<{ success: boolean; error?: string; imageCount?: number }>;
  directorConfirmCharacter: (characterId: string) => void;

  // ── Scene ─────────────────────────────────────────────────
  createScene: (data: Omit<Scene, 'id' | 'projectId' | 'currentVersionNo' | 'status' | 'directorConfirmed' | 'updatedAt'>) => Scene;
  updateScene: (sceneId: string, patch: Partial<Scene>) => void;
  importScenesFromStartup: () => Scene[];
  saveSceneVersion: (sceneId: string, patch: Partial<Scene>) => void;
  directorConfirmScene: (sceneId: string) => void;
  generateSceneOutline: (sceneId: string) => void;  // V2: AI 扩写分场
  polishSceneText: (sceneId: string) => void;        // V2: AI 润色分场
  requestDirectorConfirmation: (sceneId: string) => void; // V2: 提交导演确认前记录事件

  // ── Shot ──────────────────────────────────────────────────
  createShot: (data: Omit<Shot, 'id' | 'projectId' | 'version' | 'status' | 'directorConfirmed' | 'updatedAt'>) => Shot;
  updateShot: (shotId: string, patch: Partial<Shot>) => void;
  generateShots: () => Shot[];
  generateSceneShots: (sceneId: string) => Shot[];    // V3: 单场重生成镜头
  markShotsReviewPending: (shotIds: string[]) => void; // V3: 标记镜头待复核
  directorConfirmShot: (shotId: string) => void;

  // ── Continuity ────────────────────────────────────────────
  runContinuityCheck: () => ContinuityCheckResult;
  markIssueAcknowledged: (issueId: string) => void;  // V3: 标记已知风险

  // ── Export ────────────────────────────────────────────────
  exportPackage: (type: ExportType) => ExportRecord;

  // ── Agent ─────────────────────────────────────────────────
  setGlobalAgentConfig: (agentId: AgentId, config: Partial<AgentConfig>) => void;
  setProjectAgentPolicy: (agentId: AgentId, policy: Partial<AgentRoutingPolicy>) => void;
  getEffectiveAgentConfig: (agentId: AgentId) => AgentConfig;
  setAgentOutput: (agentId: AgentId, output: Omit<AgentOutput, 'agentId' | 'agentName' | 'projectId' | 'projectName'>) => void;

  // ── 偏好 ──────────────────────────────────────────────────
  getPreferences: () => CreatorPreference[];

  // ── V5: Director Cockpit ──────────────────────────────────────
  getCockpitViewState: () => CockpitViewState;
  getNextBestAction: () => { action: string; target: string; reason: string };

  // ── V5: Roundtable ───────────────────────────────────────────
  roundtableDiscussions: RoundtableDiscussion[];
  roundtableMessages: RoundtableMessage[];
  roundtableConsensus: RoundtableConsensus[];
  createDiscussion: (data: {
    topicType: string;
    targetType: RoundtableTargetType;
    targetId: string;
    triggerReason: RoundtableTriggerReason;
    sourcePage: string;
    selectedAgents: AgentId[];
    customPromptNote?: string;
  }) => RoundtableDiscussion;
  updateDiscussion: (discussionId: string, patch: Partial<RoundtableDiscussion>) => void;
  runDiscussion: (discussionId: string) => void;
  resolveDiscussion: (discussionId: string, decision: DirectorDecisionType, notes?: string) => void;

  // ── V5: Project Import/Export ─────────────────────────────────
  projectImportRecords: ProjectImportRecord[];
  exportProjectFile: () => { blob: Blob; fileName: string };
  importProjectFile: (manifest: unknown, data: Record<string, unknown>) => ProjectImportRecord;
  getCurrentImportRecords: () => ProjectImportRecord[];

  // ── V6: Timeline / Version Repair ──────────────────────────────
  timelineItems: TimelineItem[];
  compareRequests: CompareRequest[];
  compareResults: CompareResult[];
  getTimelineItems: (filter?: TimelineEntityType) => TimelineItem[];
  getVersionBranches: () => VersionBranchItem[];
  runCompare: (entityType: 'scene' | 'shot', entityId: string, mode: 'current_vs_confirmed' | 'current_vs_previous') => CompareResult;
  partialRefreshShots: (affectedSceneIds: string[], preserveUnaffected: boolean) => Shot[];
  markAffectedReviewPending: (affectedShotIds: string[]) => void;
  getPackageSections: () => PackageSection[];

  // ── V6 Operations: Persistence ──────────────────────────────
  /** 获取当前项目的持久化状态 */
  getPersistenceStatus: () => { mode: PersistenceMode; status: PersistenceStatus; lastSaved: string | null; hasChanges: boolean };
  /** 标记项目正在保存 */
  markSaving: () => void;
  /** 标记项目保存成功 */
  markSaved: () => void;
  /** 标记项目保存失败 */
  markSaveFailed: (reason?: string) => void;
  /** 标记项目有未保存修改 */
  markUnsavedChanges: () => void;
  /** 标记已显示过备份提醒 */
  markBackupReminderShown: () => void;
  /** 触发懒迁移 */
  triggerMigration: (triggerPoint: 'project_open' | 're_run_continuity' | 'save_new_version' | 'final_export') => void;
  /** 获取导入结果摘要 */
  lastImportResult: ImportResultSummary | null;
  setLastImportResult: (result: ImportResultSummary | null) => void;
  /** 判断项目是否需要迁移 */
  needsMigration: () => boolean;
  /** 判断是否为导入副本 */
  isImportedProject: () => boolean;
}

// ─────────────────────────────────────────────────────────────
// Agent 默认配置（spec 12 节推荐模型路由）
// ─────────────────────────────────────────────────────────────

const AGENT_DESCRIPTIONS: Record<AgentId, string> = {
  producer: '制片人 — 阶段推进、状态判断、缺口识别、下一步建议',
  director: '导演 — 风格统一、方案取舍、方向判断、是否需要重新确认',
  writer_a: '编剧A — 生成和修订分场骨架，强调 goal/conflict/visual anchor',
  writer_b: '编剧B — 润色场次文本与对白，不改变核心事实',
  cinematographer: '摄影 — 根据 scenes + characters + style 生成 shot plan',
  continuity: '连续性监督 — 检测角色/分场/镜头/导出的一致性',
};

const ISOLATION_PROMPT = (agentId: AgentId) =>
  `【项目隔离约束】\n1. ${AGENT_DESCRIPTIONS[agentId]} 只能读取当前 project_id 的相关上下文。\n2. 禁止读取其他项目的数据。\n3. 创作者级记忆只能作为推荐层，不得覆盖当前项目事实。`;

function defaultAgentConfig(id: AgentId): AgentConfig {
  const routes: Record<AgentId, { model: string; fallback: string; temp: number; tokens: number; budget: AgentConfig['budgetMode'] }> = {
    producer:       { model: 'gemini-3.1-flash-lite-preview',  fallback: 'gemini-3.1-flash-lite-preview',  temp: 0.7, tokens: 2048, budget: 'economy' },
    director:       { model: 'gemini-3.1-pro-preview',        fallback: 'gemini-3-flash-preview',         temp: 0.7, tokens: 4096, budget: 'quality' },
    writer_a:       { model: 'gemini-3.1-pro-preview',        fallback: 'gemini-3-flash-preview',         temp: 0.8, tokens: 4096, budget: 'balanced' },
    writer_b:       { model: 'gemini-3-flash-preview',         fallback: 'gemini-3.1-flash-lite-preview',  temp: 0.8, tokens: 4096, budget: 'balanced' },
    cinematographer:{ model: 'gemini-3-flash-preview',         fallback: 'gemini-3.1-flash-lite-preview',  temp: 0.7, tokens: 4096, budget: 'balanced' },
    continuity:     { model: 'gemini-3.1-pro-preview',        fallback: 'gemini-3-flash-preview',         temp: 0.2, tokens: 4096, budget: 'quality' },
  };
  const r = routes[id];
  return {
    id,
    name: AGENT_DESCRIPTIONS[id].split('—')[0].trim(),
    description: AGENT_DESCRIPTIONS[id],
    useCustomModel: false,
    provider: 'google',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    apiKey: '',
    modelId: r.model,
    temperature: r.temp,
    maxTokens: r.tokens,
    timeoutMs: 60000,
    retryCount: 3,
    budgetMode: r.budget,
    fallbackEnabled: true,
    fallbackModelId: r.fallback,
    systemPrompt: ISOLATION_PROMPT(id),
  };
}

// ─────────────────────────────────────────────────────────────
// Store 实现
// ─────────────────────────────────────────────────────────────

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      // ── 初始状态 ───────────────────────────────────────────
      currentProjectId: null,
      currentProject: null,

      projects: [],
      startupResults: [],
      characters: [],
      scenes: [],
      sceneVersions: [],
      shots: [],
      continuityChecks: [],
      exportRecords: [],
      events: [],
      creatorPreferences: [],

      globalAgentConfigs: {
        producer:       defaultAgentConfig('producer'),
        director:       defaultAgentConfig('director'),
        writer_a:       defaultAgentConfig('writer_a'),
        writer_b:       defaultAgentConfig('writer_b'),
        cinematographer: defaultAgentConfig('cinematographer'),
        continuity:     defaultAgentConfig('continuity'),
      },
      projectAgentPolicies: [],

      // V5: Roundtable
      roundtableDiscussions: [],
      roundtableMessages: [],
      roundtableConsensus: [],

      // V5: Project Import/Export
      projectImportRecords: [],

      // V6: Timeline / Version Repair
      timelineItems: [],
      compareRequests: [],
      compareResults: [],

      // ── 派生状态 ───────────────────────────────────────────

      getCurrentStartupResults() {
        const { currentProjectId, startupResults } = get();
        if (!currentProjectId) return [];
        return startupResults.filter(r => r.projectId === currentProjectId);
      },

      getCurrentCharacters() {
        const { currentProjectId, characters } = get();
        if (!currentProjectId) return [];
        return characters.filter(c => c.projectId === currentProjectId);
      },

      getCurrentScenes() {
        const { currentProjectId, scenes } = get();
        if (!currentProjectId) return [];
        return scenes
          .filter(s => s.projectId === currentProjectId)
          .sort((a, b) => a.order - b.order);
      },

      getCurrentSceneVersions(sceneId: string) {
        const { currentProjectId, sceneVersions } = get();
        if (!currentProjectId) return [];
        return sceneVersions
          .filter(v => v.projectId === currentProjectId && v.sceneId === sceneId)
          .sort((a, b) => b.versionNo - a.versionNo);
      },

      getCurrentShots() {
        const { currentProjectId, shots } = get();
        if (!currentProjectId) return [];
        return shots.filter(s => s.projectId === currentProjectId);
      },

      getCurrentContinuityChecks() {
        const { currentProjectId, continuityChecks } = get();
        if (!currentProjectId) return [];
        return continuityChecks
          .filter(c => c.projectId === currentProjectId)
          .sort((a, b) => new Date(b.checkedAt).getTime() - new Date(a.checkedAt).getTime());
      },

      getCurrentExportRecords() {
        const { currentProjectId, exportRecords } = get();
        if (!currentProjectId) return [];
        return exportRecords
          .filter(e => e.projectId === currentProjectId)
          .sort((a, b) => new Date(b.exportedAt).getTime() - new Date(a.exportedAt).getTime());
      },

      getCurrentEvents() {
        const { currentProjectId, events } = get();
        if (!currentProjectId) return [];
        return events
          .filter(e => e.projectId === currentProjectId)
          .sort((a, b) => new Date(b.triggeredAt).getTime() - new Date(a.triggeredAt).getTime());
      },

      latestContinuityCheck() {
        const checks = get().getCurrentContinuityChecks();
        return checks[0] ?? null;
      },

      latestContinuityRiskLevel() {
        return get().latestContinuityCheck()?.riskLevel ?? 'pass';
      },

      canExportFinal() {
        const state = get();
        const reasons: string[] = [];

        if (!state.currentProject) {
          reasons.push('无当前项目');
          return { ok: false, reasons };
        }

        const characters = state.getCurrentCharacters();
        const scenes = state.getCurrentScenes();
        const shots = state.getCurrentShots();
        const riskLevel = state.latestContinuityRiskLevel();

        if (!characters.every(c => c.directorConfirmed))
          reasons.push(`${characters.filter(c => !c.directorConfirmed).length} 个角色未导演确认`);
        if (!scenes.every(s => s.directorConfirmed))
          reasons.push(`${scenes.filter(s => !s.directorConfirmed).length} 个分场未导演确认`);
        if (!shots.every(s => s.directorConfirmed))
          reasons.push(`${shots.filter(s => !s.directorConfirmed).length} 个镜头未导演确认`);

        if (riskLevel === 'block')
          reasons.push('连续性检查存在阻断项（block）');
        if (!state.currentProject.directorConfirmed)
          reasons.push('项目整体未完成导演确认');

        return { ok: reasons.length === 0, reasons };
      },

      projectGateStatus(page: ProjectPhase) {
        const { currentProject } = get();
        if (!currentProject) {
          return {
            canEnter: false,
            reason: '无当前项目，请先创建或切换项目',
            fixPath: '/create',
          };
        }

        const gates: Record<ProjectPhase, () => { canEnter: boolean; reason?: string }> = {
          startup: () => ({ canEnter: true }),
          characters: () => {
            const hasSavedStartup = get().getCurrentStartupResults().some(r => r.isSaved);
            if (!hasSavedStartup)
              return { canEnter: false, reason: '请先保存 AI 启动结果' };
            return { canEnter: true };
          },
          story: () => {
            const chars = get().getCurrentCharacters();
            if (chars.length === 0)
              return { canEnter: false, reason: '请先创建角色资产', fixPath: '/characters' };
            return { canEnter: true };
          },
          shots: () => {
            const scenes = get().getCurrentScenes();
            const chars = get().getCurrentCharacters();
            if (scenes.length === 0)
              return { canEnter: false, reason: '请先生成分场', fixPath: '/story' };
            if (chars.length === 0)
              return { canEnter: false, reason: '请先创建角色', fixPath: '/characters' };
            if (!currentProject.style)
              return { canEnter: false, reason: '请补充项目风格', fixPath: '/startup' };
            return { canEnter: true };
          },
          continuity: () => ({ canEnter: true }),
          delivery: () => ({ canEnter: true }),
        };

        return gates[page]();
      },

      // ── 项目管理 ───────────────────────────────────────────

      createProject(data) {
        const id = `proj_${uid()}`;
        const nowStr = now();
        const project: Project = {
          id,
          name: data.name,
          summary: data.summary ?? '',
          entryType: data.entryType,
          brief: data.brief ?? '',
          duration: data.duration,
          style: data.style ?? '',
          outputGoal: data.outputGoal,
          phase: 'startup',
          status: 'draft',
          continuityState: 'normal',
          directorConfirmed: false,
          mode: 'advance',
          exportDraftCount: 0,
          exportFinalCount: 0,
          // V6 Operations 默认持久化元数据
          schemaVersion: 'v0.3',
          persistenceMode: 'local_only',
          persistenceStatus: 'idle',
          hasUnsavedChanges: false,
          importedAsNewWorkingProject: false,
          hasShownBackupReminder: false,
          updatedAt: nowStr,
          createdAt: nowStr,
        };

        set(state => ({ projects: [...state.projects, project] }));

        // 触发事件
        EventBus.buildAndDispatch('create_project', id, 'user', 'project', id, 'medium', {
          payload: { name: data.name, entryType: data.entryType },
        });

        // 自动切换到新项目
        get().switchProject(id);
        return project;
      },

      switchProject(projectId) {
        const project = get().projects.find(p => p.id === projectId);
        if (!project) return;

        EventBus.buildAndDispatch('switch_project', projectId, 'user', 'project', projectId, 'low');

        set({
          currentProjectId: projectId,
          currentProject: project,
        });
      },

      updateProject(patch) {
        set(state => {
          if (!state.currentProjectId) return state;
          const projects = state.projects.map(p =>
            p.id === state.currentProjectId
              ? { ...p, ...patch, updatedAt: now() }
              : p
          );
          const currentProject = projects.find(p => p.id === state.currentProjectId) ?? null;
          return { projects, currentProject };
        });
      },

      advancePhase(phase) {
        get().updateProject({ phase });
      },

      archiveProject(projectId) {
        const status: ProjectStatus = 'archived';
        set(state => ({
          projects: state.projects.map(p =>
            p.id === projectId ? { ...p, status, updatedAt: now() } : p
          ),
          currentProjectId: state.currentProjectId === projectId ? null : state.currentProjectId,
          currentProject: state.currentProjectId === projectId ? null : state.currentProject,
        }));
      },

      setProjectMode(mode) {
        const { currentProjectId } = get();
        if (!currentProjectId) return;
        set(state => ({
          projects: state.projects.map(p =>
            p.id === currentProjectId ? { ...p, mode, updatedAt: now() } : p
          ),
          currentProject: state.currentProject
            ? { ...state.currentProject, mode, updatedAt: now() }
            : null,
        }));
      },

      // ── Startup ───────────────────────────────────────────

      generateStartupResult(data) {
        const { currentProjectId } = get();
        if (!currentProjectId) throw new Error('[Store] 无当前项目，无法生成启动结果');

        const result: StartupResult = {
          ...data,
          id: `startup_${uid()}`,
          projectId: currentProjectId,
          isSaved: false,
          createdAt: now(),
        };

        set(state => ({ startupResults: [...state.startupResults, result] }));

        EventBus.buildAndDispatch('generate_startup_result', currentProjectId, 'user', 'startup_result', result.id, 'medium');
        return result;
      },

      saveStartupResult(resultId) {
        set(state => {
          const results = state.startupResults.map(r =>
            r.id === resultId ? { ...r, isSaved: true, savedAt: now() } : r
          );
          return { startupResults: results };
        });

        const { currentProjectId } = get();
        if (!currentProjectId) return;

        EventBus.buildAndDispatch('save_startup_result', currentProjectId, 'user', 'startup_result', resultId, 'medium');

        // spec 17.1：save → phase=characters, status=in_progress
        get().updateProject({ phase: 'characters', status: 'in_progress' });
      },

      // ── Character ──────────────────────────────────────────

      createCharacter(data) {
        const { currentProjectId } = get();
        if (!currentProjectId) throw new Error('[Store] 无当前项目');

        const character: Character = {
          ...data,
          id: `char_${uid()}`,
          projectId: currentProjectId,
          status: 'not_started',
          directorConfirmed: false,
          candidateImages: [],
          traits: data.traits ?? [],
          updatedAt: now(),
        };

        set(state => ({ characters: [...state.characters, character] }));

        // V2 事件：create_character_asset
        EventBus.buildAndDispatch('create_character_asset', currentProjectId, 'user', 'character', character.id, 'low');

        return character;
      },

      updateCharacter(characterId, patch) {
        const char = get().characters.find(c => c.id === characterId);
        if (!char || char.projectId !== get().currentProjectId) return;

        // spec 5.4：已确认内容被修改，必须降级
        const needsReconfirm = char.directorConfirmed && !patch.directorConfirmed;
        if (needsReconfirm) {
          patch.status = 'review_pending';
          patch.requiresReconfirm = true;
        }

        set(state => ({
          characters: state.characters.map(c =>
            c.id === characterId ? { ...c, ...patch, updatedAt: now() } : c
          ),
        }));

        const { currentProjectId } = get();
        if (currentProjectId && needsReconfirm) {
          EventBus.buildAndDispatch('director_confirm_character', currentProjectId, 'user', 'character', characterId, 'high', {
            requiresDirectorReconfirm: true,
          });
          get().runContinuityCheck();
        }
      },

      setMainReferenceImage(characterId, imageId) {
        const char = get().characters.find(c => c.id === characterId);
        if (!char || char.projectId !== get().currentProjectId) return;

        const newImage = char.candidateImages.find(img => img.id === imageId);
        if (!newImage) return;

        const isReplacement = !!char.mainReferenceImage;

        set(state => ({
          characters: state.characters.map(c =>
            c.id === characterId
              ? {
                  ...c,
                  mainReferenceImage: newImage,
                  // spec 5.4：高影响变更 → requiresReconfirm
                  requiresReconfirm: true,
                  status: c.directorConfirmed ? 'review_pending' : c.status,
                  updatedAt: now(),
                }
              : c
          ),
        }));

        const { currentProjectId } = get();
        if (!currentProjectId) return;

        // spec 15.2：高影响事件
        EventBus.buildAndDispatch(
          isReplacement ? 'replace_main_reference_image' : 'set_main_reference_image',
          currentProjectId,
          'user',
          'character',
          characterId,
          'high',
          {
            affectedSceneCount: 0, // 将在连续性检查中计算
            affectedShotCount: 0,
            requiresDirectorReconfirm: true,
          }
        );

        // 自动触发连续性检查
        get().runContinuityCheck();
      },

      async generateCharacterImages(characterId, options) {
        const char = get().characters.find(c => c.id === characterId);
        if (!char || char.projectId !== get().currentProjectId) {
          return { success: false, error: '角色不存在或不属于当前项目' };
        }

        const provider = getActiveImageProvider();
        if (!provider) {
          return { success: false, error: '没有可用生图 Provider，请先配置 API Key' };
        }

        // 构建角色 prompt（优先使用角色自定义 prompt）
        const promptParts: string[] = [char.name, char.archetype, char.appearance, char.costume];
        if (char.traits.length > 0) promptParts.push(...char.traits.slice(0, 3));
        const prompt = char.imagePrompt?.trim()
          ? char.imagePrompt.trim()
          : `${promptParts.join(', ')}, cinematic portrait, high quality, consistent character`;

        const mode = options?.mode ?? 'balanced';
        const modePreset: Record<'speed' | 'balanced' | 'quality' | 'ultra', {
          modelId: string;
          imageSize: '512x512' | '768x768' | '1024x1024' | '1024x1792' | '1792x1024';
          candidateCount: number;
          numInferenceSteps?: number;
          guidanceScale?: number;
        }> = {
          speed: {
            modelId: 'FLUX.1 [schnell]',
            imageSize: '1024x1024',
            candidateCount: 3,
          },
          balanced: {
            modelId: 'Kwai-Kolors',
            imageSize: '1024x1792',
            candidateCount: 3,
          },
          quality: {
            modelId: 'Kwai-Kolors-Distill',
            imageSize: '1024x1792',
            candidateCount: 3,
            numInferenceSteps: 20,
          },
          ultra: {
            modelId: 'FLUX.1 [dev]',
            imageSize: '1024x1792',
            candidateCount: 2,
            numInferenceSteps: 28,
          },
        };

        const preset = modePreset[mode];
        const result = await provider.generateImages({
          taskType: 'character_candidate',
          characterId,
          prompt,
          negativePrompt: char.negativeKeywords,
          overrides: {
            modelId: options?.modelId ?? preset.modelId,
            imageSize: options?.imageSize ?? preset.imageSize,
            candidateCount: options?.candidateCount ?? preset.candidateCount,
            numInferenceSteps: options?.numInferenceSteps ?? preset.numInferenceSteps,
            guidanceScale: options?.guidanceScale ?? preset.guidanceScale,
          },
        });

        if (!result.success) {
          const message = (result as { error?: string }).error ?? '生图失败';
          console.error('[Store] 生图失败:', message);
          return { success: false, error: message };
        }

        const newImages: CharacterCandidateImage[] = result.images.map(img => ({
          id: img.id,
          url: img.url,
          seed: img.seed?.toString() ?? '',
          generatedAt: img.createdAt,
        }));

        set(state => ({
          characters: state.characters.map(c =>
            c.id === characterId
              ? { ...c, candidateImages: [...c.candidateImages, ...newImages], status: 'ready_to_generate', updatedAt: now() }
              : c
          ),
        }));

        const { currentProjectId } = get();
        if (currentProjectId) {
          EventBus.buildAndDispatch('generate_character_images', currentProjectId, 'user', 'character', characterId, 'low');
        }

        if (result.images.length === 0) {
          return { success: false, error: '未返回有效候选图' };
        }

        return { success: true, imageCount: result.images.length };
      },

      directorConfirmCharacter(characterId) {
        set(state => ({
          characters: state.characters.map(c =>
            c.id === characterId
              ? { ...c, directorConfirmed: true, status: 'director_confirmed', requiresReconfirm: false, updatedAt: now() }
              : c
          ),
        }));

        const { currentProjectId } = get();
        if (currentProjectId) {
          EventBus.buildAndDispatch('director_confirm_character', currentProjectId, 'user', 'character', characterId, 'medium');
        }
      },

      // ── Scene ─────────────────────────────────────────────

      createScene(data) {
        const { currentProjectId } = get();
        if (!currentProjectId) throw new Error('[Store] 无当前项目');

        const existingScenes = get().getCurrentScenes();
        const sceneNo = `S${String(existingScenes.length + 1).padStart(2, '0')}`;

        const scene: Scene = {
          ...data,
          visualAnchor: data.visualAnchor ?? '',
          id: `scene_${uid()}`,
          projectId: currentProjectId,
          sceneNo,
          currentVersionNo: 1,
          status: 'draft',
          directorConfirmed: false,
          updatedAt: now(),
        };

        set(state => ({ scenes: [...state.scenes, scene] }));
        return scene;
      },

      updateScene(sceneId, patch) {
        const scene = get().scenes.find(s => s.id === sceneId);
        if (!scene || scene.projectId !== get().currentProjectId) return;

        // spec 16：禁止自动覆盖字段检查
        for (const key of Object.keys(patch)) {
          if (FORBIDDEN_SYNC_FIELDS.has(`scene.${key}`)) {
            console.warn(`[Store] 禁止自动覆盖 scene.${key}，需通过版本系统处理`);
          }
        }

        const needsReconfirm = scene.directorConfirmed;
        if (needsReconfirm) {
          patch.status = 'review_pending';
        }

        set(state => ({
          scenes: state.scenes.map(s =>
            s.id === sceneId ? { ...s, ...patch, updatedAt: now() } : s
          ),
        }));
      },

      importScenesFromStartup() {
        const { currentProjectId } = get();
        if (!currentProjectId) return [];

        const savedResult = get().getCurrentStartupResults().find(r => r.isSaved);
        if (!savedResult) return [];

        const newScenes: Scene[] = savedResult.sceneSeeds.map((seed, i) => {
          const scene: Scene = {
            id: `scene_${uid()}`,
            projectId: currentProjectId,
            sceneNo: `S${String(i + 1).padStart(2, '0')}`,
            order: seed.order,
            title: seed.title,
            goal: seed.goal,
            conflict: seed.conflict ?? '',
            details: '',
            dialogue: '',
            visualAnchor: '',
            currentVersionNo: 1,
            status: 'draft',
            directorConfirmed: false,
            source: 'startup_import',
            updatedAt: now(),
          };
          return scene;
        });

        set(state => ({ scenes: [...state.scenes, ...newScenes] }));

        EventBus.buildAndDispatch('import_startup_scenes', currentProjectId, 'user', 'scene', savedResult.id, 'medium', {
          affectedSceneCount: newScenes.length,
        });

        return newScenes;
      },

      saveSceneVersion(sceneId, patch) {
        const scene = get().scenes.find(s => s.id === sceneId);
        if (!scene || scene.projectId !== get().currentProjectId) return;

        // spec 20.1：已确认版本被修改 → 新建版本快照，不覆盖旧版本
        const newVersionNo = scene.currentVersionNo + 1;

        const versionSnapshot: SceneVersion = {
          id: `sv_${uid()}`,
          projectId: scene.projectId,
          sceneId,
          versionNo: scene.currentVersionNo,
          title: scene.title,
          goal: scene.goal,
          conflict: scene.conflict,
          details: scene.details,
          dialogue: scene.dialogue,
          visualAnchor: scene.visualAnchor,
          status: scene.status,
          directorConfirmed: scene.directorConfirmed,
          source: scene.source,
          updatedAt: scene.updatedAt,
        };

        set(state => ({
          scenes: state.scenes.map(s =>
            s.id === sceneId
              ? { ...s, ...patch, currentVersionNo: newVersionNo, updatedAt: now() }
              : s
          ),
          sceneVersions: [versionSnapshot, ...state.sceneVersions],
        }));

        const { currentProjectId } = get();
        if (currentProjectId) {
          EventBus.buildAndDispatch('save_story_version', currentProjectId, 'user', 'scene', sceneId, 'medium');
        }
      },

      directorConfirmScene(sceneId) {
        const scene = get().scenes.find(s => s.id === sceneId);
        if (!scene || scene.projectId !== get().currentProjectId) return;

        set(state => ({
          scenes: state.scenes.map(s =>
            s.id === sceneId
              ? { ...s, directorConfirmed: true, status: 'director_confirmed', updatedAt: now() }
              : s
          ),
        }));

        const { currentProjectId } = get();
        if (currentProjectId) {
          EventBus.buildAndDispatch('director_confirm_scene', currentProjectId, 'user', 'scene', sceneId, 'medium');
        }
      },

      // V2: AI 扩写分场
      generateSceneOutline(sceneId) {
        const scene = get().scenes.find(s => s.id === sceneId);
        if (!scene || scene.projectId !== get().currentProjectId) return;
        const { currentProjectId } = get();

        // 模拟 AI 扩写：基于当前分场 + 项目信息生成更完整的骨架
        const project = get().currentProject;
        const projectName = project?.name ?? '故事';
        const expanded = {
          title: scene.title || '新场次',
          goal: scene.goal || (`推进「%PROJECT%」主线发展的关键一场` as string).replace('%PROJECT%', projectName),
          conflict: scene.conflict || '角色之间的内心冲突与外在行动形成张力',
          details: scene.details || '场景设定在核心冲突的爆发点，角色在特定环境中被迫做出关键选择',
          dialogue: scene.dialogue || '',
          visualAnchor: scene.visualAnchor || '用独特的摄影角度和光影变化来视觉化角色的内心状态',
          status: 'draft' as const,
          source: 'ai_expand' as const,
        };

        get().saveSceneVersion(sceneId, expanded);

        if (currentProjectId) {
          EventBus.buildAndDispatch('generate_scene_outline', currentProjectId, 'agent', 'scene', sceneId, 'medium');
        }
      },

      // V2: AI 润色分场
      polishSceneText(sceneId) {
        const scene = get().scenes.find(s => s.id === sceneId);
        if (!scene || scene.projectId !== get().currentProjectId) return;
        const { currentProjectId } = get();

        // 模拟 AI 润色：在保持核心事实不变的前提下优化文本
        const polished = {
          dialogue: scene.dialogue
            ? scene.dialogue + `\n[AI 润色建议：可考虑在此处增加角色内心独白以增强张力]`
            : '[AI 润色建议：暂无对白内容]',
          status: 'polished' as const,
          source: 'ai_polish' as const,
        };

        // 润色不创建新版本，只更新当前 scene
        set(state => ({
          scenes: state.scenes.map(s =>
            s.id === sceneId ? { ...s, ...polished, updatedAt: now() } : s
          ),
        }));

        if (currentProjectId) {
          EventBus.buildAndDispatch('polish_scene_text', currentProjectId, 'agent', 'scene', sceneId, 'low');
        }
      },

      // V2: 提交导演确认前记录事件
      requestDirectorConfirmation(sceneId) {
        const { currentProjectId } = get();
        if (currentProjectId) {
          EventBus.buildAndDispatch('request_director_confirmation', currentProjectId, 'user', 'scene', sceneId, 'medium');
        }
        // 触发确认流程（状态变为 director_pending）
        set(state => ({
          scenes: state.scenes.map(s =>
            s.id === sceneId ? { ...s, status: 'director_pending', updatedAt: now() } : s
          ),
        }));
      },

      // ── Shot ───────────────────────────────────────────────

      createShot(data) {
        const { currentProjectId } = get();
        if (!currentProjectId) throw new Error('无当前项目');

        const shot: Shot = {
          ...data,
          id: `shot_${uid()}`,
          projectId: currentProjectId,
          version: 1,
          status: 'draft',
          directorConfirmed: false,
          updatedAt: now(),
        };

        set(state => ({ shots: [...state.shots, shot] }));
        return shot;
      },

      updateShot(shotId, patch) {
        const shot = get().shots.find(s => s.id === shotId);
        if (!shot || shot.projectId !== get().currentProjectId) return;

        for (const key of Object.keys(patch)) {
          if (FORBIDDEN_SYNC_FIELDS.has(`shot.${key}`)) {
            console.warn(`[Store] 禁止自动覆盖 shot.${key}`);
          }
        }

        const needsReconfirm = shot.directorConfirmed;
        if (needsReconfirm) {
          patch.status = 'review_pending';
        }

        set(state => ({
          shots: state.shots.map(s =>
            s.id === shotId ? { ...s, ...patch, updatedAt: now() } : s
          ),
        }));

        if (needsReconfirm) {
          const { currentProjectId } = get();
          if (currentProjectId) {
            EventBus.buildAndDispatch('director_confirm_shot', currentProjectId, 'user', 'shot', shotId, 'high', {
              affectedShotCount: 1,
              requiresDirectorReconfirm: true,
            });
          }
        }
      },

      generateShots() {
        const { currentProjectId } = get();
        if (!currentProjectId) return [];

        const scenes = get().getCurrentScenes();
        const chars = get().getCurrentCharacters();
        const project = get().currentProject;
        if (!project) return [];

        const newShots: Shot[] = [];
        let shotCounter = 1;

        scenes.forEach(scene => {
          // 每场生成 3 个镜头作为草案
          for (let i = 1; i <= 3; i++) {
            const shot: Shot = {
              id: `shot_${uid()}`,
              projectId: currentProjectId,
              sceneId: scene.id,
              shotNo: `${scene.sceneNo}-${String(shotCounter).padStart(2, '0')}`,
              description: `场景 "${scene.title}" 第 ${i} 镜：${scene.goal}`,
              framing: '中景 (MS)',
              cameraMovement: '固定',
              lensLanguage: '标准镜头 (50mm 等效)',
              continuityNotes: '',
              characterRefs: chars.map(c => c.id),
              version: 1,
              status: 'draft',
              directorConfirmed: false,
              prompt: `[${scene.sceneNo}-${String(shotCounter).padStart(2, '0')}] ${project.style || 'cinematic'} style, ${scene.goal}`,
              updatedAt: now(),
            };
            newShots.push(shot);
            shotCounter++;
          }
        });

        set(state => ({ shots: [...state.shots, ...newShots] }));

        if (currentProjectId) {
          EventBus.buildAndDispatch('generate_shot_plan', currentProjectId, 'user', 'shot', project.id, 'medium', {
            affectedShotCount: newShots.length,
          });
        }

        return newShots;
      },

      directorConfirmShot(shotId) {
        set(state => ({
          shots: state.shots.map(s =>
            s.id === shotId
              ? { ...s, directorConfirmed: true, status: 'director_confirmed', updatedAt: now() }
              : s
          ),
        }));

        const { currentProjectId } = get();
        if (currentProjectId) {
          EventBus.buildAndDispatch('director_confirm_shot', currentProjectId, 'user', 'shot', shotId, 'medium');
        }
      },

      // V3: 单场重生成镜头
      generateSceneShots(sceneId) {
        const { currentProjectId } = get();
        if (!currentProjectId) return [];

        const scene = get().scenes.find(s => s.id === sceneId);
        const chars = get().getCurrentCharacters();
        const project = get().currentProject;
        if (!scene || !project) return [];

        // 删除该场现有的镜头
        const existingShotIds = get().shots.filter(s => s.sceneId === sceneId).map(s => s.id);
        set(state => ({ shots: state.shots.filter(s => s.sceneId !== sceneId) }));

        // 生成新镜头（3个）
        const newShots: Shot[] = [];
        const sceneShotCount = get().shots.filter(s => s.sceneId === sceneId).length; // 删后的数量
        const startCounter = get().shots.length + 1;
        for (let i = 1; i <= 3; i++) {
          const shotNo = `${scene.sceneNo}-${String(startCounter + i - 1).padStart(2, '0')}`;
          const shot: Shot = {
            id: `shot_${uid()}`,
            projectId: currentProjectId,
            sceneId,
            shotNo,
            description: `场景 "${scene.title}" 第 ${i} 镜：${scene.goal}`,
            framing: '中景 (MS)',
            cameraMovement: '固定',
            lensLanguage: '标准镜头 (50mm 等效)',
            continuityNotes: '',
            characterRefs: chars.map(c => c.id),
            version: 1,
            status: 'draft',
            directorConfirmed: false,
            prompt: `[${shotNo}] ${project.style || 'cinematic'} style, ${scene.goal}`,
            updatedAt: now(),
          };
          newShots.push(shot);
        }

        set(state => ({ shots: [...state.shots, ...newShots] }));

        if (currentProjectId) {
          EventBus.buildAndDispatch('generate_shot_plan', currentProjectId, 'user', 'shot', sceneId, 'medium', {
            affectedShotCount: newShots.length,
          });
        }

        return newShots;
      },

      // V3: 标记镜头待复核
      markShotsReviewPending(shotIds) {
        set(state => ({
          shots: state.shots.map(s =>
            shotIds.includes(s.id)
              ? { ...s, status: 'review_pending' as const, directorConfirmed: false, updatedAt: now() }
              : s
          ),
        }));
      },

      // ── Continuity ─────────────────────────────────────────

      runContinuityCheck() {
        const { currentProjectId } = get();
        if (!currentProjectId) throw new Error('[Store] 无当前项目');

        const characters = get().getCurrentCharacters();
        const scenes = get().getCurrentScenes();
        const shots = get().getCurrentShots();

        const issues: ContinuityIssue[] = [];
        let riskLevel: RiskLevel = 'pass';

        // 规则 1：主参考图替换后若已有受影响镜头
        const charsNeedingReconfirm = characters.filter(c => c.requiresReconfirm);
        if (charsNeedingReconfirm.length > 0) {
          const affectedShots = shots.filter(s =>
            charsNeedingReconfirm.some(c => s.characterRefs.includes(c.id))
          );
          if (affectedShots.length > 0) {
            issues.push({
              issueId: `issue_${uid()}`,
              riskLevel: 'warning',
              type: 'character_consistency',
              summary: `角色主参考图已替换，影响 ${affectedShots.length} 个镜头`,
              affectedCharacterIds: charsNeedingReconfirm.map(c => c.id),
              affectedSceneIds: [],
              affectedShotIds: affectedShots.map(s => s.id),
              recommendedActions: ['进入角色页重新确认', '进入镜头页更新受影响镜头'],
              repairPriority: 'now' as const,
              estimatedImpact: `影响 ${affectedShots.length} 个镜头`,
              requiresDirectorReconfirm: true,
              whitelistSyncFields: WHITELIST_SYNC_FIELDS.character_to_shot as unknown as string[],
            });
            riskLevel = 'warning';
          }
        }

        // 规则 2：review_pending 状态存在
        const pendingShots = shots.filter(s => s.status === 'review_pending');
        const pendingChars = characters.filter(c => c.status === 'review_pending');
        const pendingScenes = scenes.filter(s => s.status === 'review_pending');
        if (pendingShots.length > 0 || pendingChars.length > 0 || pendingScenes.length > 0) {
          issues.push({
            issueId: `issue_${uid()}`,
            riskLevel: 'warning',
            type: 'shot_plan_deviation',
            summary: `${pendingChars.length} 个角色、${pendingScenes.length} 个分场、${pendingShots.length} 个镜头处于待复核状态`,
            affectedCharacterIds: pendingChars.map(c => c.id),
            affectedSceneIds: pendingScenes.map(s => s.id),
            affectedShotIds: pendingShots.map(s => s.id),
            recommendedActions: ['前往连续性处理台逐项确认'],
            requiresDirectorReconfirm: true,
          });
          if (riskLevel === 'pass') riskLevel = 'watch';
        }

        // 规则 3：存在未确认的关键内容
        const unconfirmedChars = characters.filter(c => !c.directorConfirmed);
        const unconfirmedScenes = scenes.filter(s => !s.directorConfirmed);
        if (unconfirmedChars.length > 0 || unconfirmedScenes.length > 0) {
          issues.push({
            issueId: `issue_${uid()}`,
            riskLevel: riskLevel === 'pass' ? 'watch' : riskLevel,
            type: 'character_consistency',
            summary: `${unconfirmedChars.length} 个角色、${unconfirmedScenes.length} 个分场尚未完成导演确认`,
            affectedCharacterIds: unconfirmedChars.map(c => c.id),
            affectedSceneIds: unconfirmedScenes.map(s => s.id),
            affectedShotIds: [],
            recommendedActions: ['前往对应页面完成导演确认'],
            requiresDirectorReconfirm: false,
          });
        }

        // 构建检查结果
        const result: ContinuityCheckResult = {
          id: `cc_${uid()}`,
          projectId: currentProjectId,
          riskLevel,
          summary:
            riskLevel === 'pass' ? '各模块状态正常，未检测到连续性问题'
            : riskLevel === 'watch' ? '存在未确认内容，建议推进确认'
            : riskLevel === 'warning' ? '检测到需要关注的连续性偏离'
            : '检测到阻断性连续性问题',
          affectedCharacterIds: [...new Set(issues.flatMap(i => i.affectedCharacterIds))],
          affectedSceneIds: [...new Set(issues.flatMap(i => i.affectedSceneIds))],
          affectedShotIds: [...new Set(issues.flatMap(i => i.affectedShotIds))],
          blockedActions: (riskLevel as RiskLevel) === 'block' ? ['export_final_package'] : [],
          whitelistSyncFields: [
            ...WHITELIST_SYNC_FIELDS.character_to_shot,
            ...WHITELIST_SYNC_FIELDS.scene_to_shot,
            ...WHITELIST_SYNC_FIELDS.project_to_shot,
          ],
          recommendedActions: [...new Set(issues.flatMap(i => i.recommendedActions))],
          requiresDirectorReconfirm: issues.some(i => i.requiresDirectorReconfirm),
          // V3 增强字段
          rebuildScope: issues.length > 0 ? [
            ...new Set([...issues.flatMap(i => i.affectedSceneIds)]),
          ] : undefined,
          rebuildPriority: issues.length > 0 ? [
            // 按优先级排序：先分场后镜头
            ...new Set([...issues.flatMap(i => i.affectedSceneIds)]),
          ] : undefined,
          minimalRepairActions: issues.length > 0 ? issues
            .filter(i => i.repairPriority === 'now')
            .map(i => ({
              actionType: 'mark_review_pending' as const,
              targetType: i.affectedShotIds.length > 0 ? 'shot' as const :
                          i.affectedSceneIds.length > 0 ? 'scene' as const : 'character' as const,
              targetId: i.affectedShotIds[0] ?? i.affectedSceneIds[0] ?? i.affectedCharacterIds[0] ?? '',
              reason: i.summary,
              estimatedImpact: i.estimatedImpact ?? '',
            }))
            : undefined,
          primaryRecommendedAction: issues.length > 0
            ? {
                actionType: 'mark_review_pending' as const,
                targetType: 'shot' as const,
                targetId: issues[0].affectedShotIds[0] ?? issues[0].affectedSceneIds[0] ?? '',
                reason: issues[0].summary,
                estimatedImpact: issues[0].estimatedImpact ?? `影响 ${issues[0].affectedShotIds.length} 个镜头`,
              }
            : undefined,
          issues,
          checkedAt: now(),
          triggerEventType: 'run_continuity_check',
        };

        set(state => {
          const continuityStateMap: Record<RiskLevel, ContinuityState> = {
            pass: 'normal',
            watch: 'minor_deviation',
            warning: 'major_deviation',
            block: 'conflict',
          };
          const newContinuityState = continuityStateMap[riskLevel];
          return {
            continuityChecks: [result, ...state.continuityChecks],
            projects: state.projects.map(p =>
              p.id === currentProjectId
                ? { ...p, continuityState: newContinuityState, lastContinuityCheckAt: now(), updatedAt: now() }
                : p
            ),
            currentProject: state.currentProject?.id === currentProjectId
              ? { ...state.currentProject, continuityState: newContinuityState, lastContinuityCheckAt: now(), updatedAt: now() }
              : state.currentProject,
          };
        });

        EventBus.buildAndDispatch('run_continuity_check', currentProjectId, 'user', 'project', currentProjectId, 'medium', {
          payload: { riskLevel, issueCount: issues.length },
        });

        return result;
      },

      markIssueAcknowledged(issueId) {
        // V3: 标记已知风险（仅重新触发重渲染，无持久化状态变化）
        get(); // 触发订阅
      },

      // ── Export ─────────────────────────────────────────────

      exportPackage(type) {
        const { currentProjectId, currentProject } = get();
        if (!currentProjectId || !currentProject) {
          throw new Error('[Store] 无当前项目');
        }

        const characters = get().getCurrentCharacters();
        const scenes = get().getCurrentScenes();
        const shots = get().getCurrentShots();

        // V3: 正式包前置检查
        if (type === 'final') {
          // 1. 运行连续性检查
          const checkResult = get().runContinuityCheck();
          if (checkResult.riskLevel === 'block') {
            const record: ExportRecord = {
              id: `exp_${uid()}`,
              projectId: currentProjectId,
              type: 'final',
              status: 'blocked',
              exportVersion: `v${now().slice(0, 10)}`,
              exportedAt: now(),
              blockReason: `阻断项存在：${checkResult.summary}。${checkResult.issues.map(i => i.summary).join('；')}。`,
            };
            set(state => ({ exportRecords: [...state.exportRecords, record] }));
            return record;
          }

          // 2. 检查确认链路完整性
          const unconfirmedChars = characters.filter(c => !c.directorConfirmed);
          const unconfirmedScenes = scenes.filter(s => !s.directorConfirmed);
          const unconfirmedShots = shots.filter(s => !s.directorConfirmed);

          if (unconfirmedChars.length > 0 || unconfirmedScenes.length > 0 || unconfirmedShots.length > 0) {
            const record: ExportRecord = {
              id: `exp_${uid()}`,
              projectId: currentProjectId,
              type: 'final',
              status: 'blocked',
              exportVersion: `v${now().slice(0, 10)}`,
              exportedAt: now(),
              blockReason: `确认链路不完整：${unconfirmedChars.length} 个角色、${unconfirmedScenes.length} 个分场、${unconfirmedShots.length} 个镜头尚未完成导演确认。`,
            };
            set(state => ({ exportRecords: [...state.exportRecords, record] }));
            return record;
          }

          // 3. 检查连续性非 pass（warning 也阻断正式包）
          if (checkResult.riskLevel !== 'pass') {
            const record: ExportRecord = {
              id: `exp_${uid()}`,
              projectId: currentProjectId,
              type: 'final',
              status: 'blocked',
              exportVersion: `v${now().slice(0, 10)}`,
              exportedAt: now(),
              blockReason: `连续性未通过检查（${checkResult.riskLevel}）：${checkResult.summary}。请处理所有偏离后再导出正式包。`,
            };
            set(state => ({ exportRecords: [...state.exportRecords, record] }));
            return record;
          }
        }

        // 导出成功（草案包永远成功，正式包已通过以上检查）
        const record: ExportRecord = {
          id: `exp_${uid()}`,
          projectId: currentProjectId,
          type,
          status: 'success',
          exportVersion: `v${now().slice(0, 10)}`,
          exportedAt: now(),
        };

        set(state => ({
          exportRecords: [...state.exportRecords, record],
          projects: state.projects.map(p =>
            p.id === currentProjectId
              ? {
                  ...p,
                  exportDraftCount: type === 'draft' ? (p.exportDraftCount ?? 0) + 1 : p.exportDraftCount,
                  exportFinalCount: type === 'final' ? (p.exportFinalCount ?? 0) + 1 : p.exportFinalCount,
                  status: type === 'final' ? 'ready_for_export' : p.status,
                  updatedAt: now(),
                }
              : p
          ),
        }));

        EventBus.buildAndDispatch(
          type === 'final' ? 'export_final_package' : 'export_draft_package',
          currentProjectId,
          'user',
          'export',
          record.id,
          'low'
        );

        return record;
      },

      // ── Agent ──────────────────────────────────────────────

      setGlobalAgentConfig(agentId, config) {
        set(state => ({
          globalAgentConfigs: {
            ...state.globalAgentConfigs,
            [agentId]: { ...state.globalAgentConfigs[agentId], ...config },
          },
        }));
      },

      setProjectAgentPolicy(agentId, policy) {
        set(state => {
          const existing = state.projectAgentPolicies.find(p => p.agentId === agentId);
          if (existing) {
            return {
              projectAgentPolicies: state.projectAgentPolicies.map(p =>
                p.agentId === agentId ? { ...p, ...policy } : p
              ),
            };
          }
          return {
            projectAgentPolicies: [
              ...state.projectAgentPolicies,
              { agentId, strategy: 'default', ...policy } as AgentRoutingPolicy,
            ],
          };
        });
      },

      getEffectiveAgentConfig(agentId) {
        const { globalAgentConfigs, projectAgentPolicies } = get();
        const global = globalAgentConfigs[agentId];
        const policy = projectAgentPolicies.find(p => p.agentId === agentId);

        if (!policy || policy.strategy === 'default') return global;
        if (policy.strategy === 'manual' && policy.override) {
          return { ...global, ...policy.override };
        }
        if (policy.strategy === 'high_quality') {
          return {
            ...global,
            modelId: 'gemini-3.1-pro-preview',
            temperature: 0.8,
            maxTokens: 8192,
            budgetMode: 'quality' as const,
          };
        }
        if (policy.strategy === 'low_cost') {
          return {
            ...global,
            modelId: 'gemini-3.1-flash-lite-preview',
            temperature: 0.4,
            maxTokens: 4096,
            budgetMode: 'economy' as const,
          };
        }
        return global;
      },

      setAgentOutput(agentId, output) {
        const { currentProjectId, currentProject } = get();
        if (!currentProjectId) return;

        const agent = get().getEffectiveAgentConfig(agentId);
        const fullOutput: AgentOutput = {
          ...output,
          agentId,
          agentName: agent.name,
          projectId: currentProjectId,
          projectName: currentProject?.name ?? '',
        };

        set(state => ({ events: state.events })); // 触发重渲染
      },

      // ── Preferences ────────────────────────────────────────

      getPreferences() {
        return get().creatorPreferences;
      },

      // ── V5: Director Cockpit ─────────────────────────────────

      getCockpitViewState() {
        const { currentProjectId, currentProject } = get();
        if (!currentProjectId || !currentProject) return 'no_project';
        const risk = get().latestContinuityRiskLevel();
        const status = currentProject.status;
        const persistenceStatus = currentProject.persistenceStatus ?? 'idle';
        const isImported = !!(currentProject.importedAs === 'new_working_project' || currentProject.importedAsNewWorkingProject);
        // V6: save_failed 优先显示
        if (persistenceStatus === 'save_failed') return 'save_failed';
        // V6: 导入副本
        if (isImported) return 'imported_copy_review';
        if (status === 'blocked' || risk === 'block') return 'blocked';
        if (status === 'review_pending' || risk === 'warning') return 'warning';
        return 'healthy';
      },

      getNextBestAction() {
        const viewState = get().getCockpitViewState();
        const { currentProject, getCurrentCharacters, getCurrentScenes } = get();
        const characters = getCurrentCharacters();
        const scenes = getCurrentScenes();
        const unconfirmedChars = characters.filter(c => !c.directorConfirmed);
        const unconfirmedScenes = scenes.filter(s => !s.directorConfirmed);

        switch (viewState) {
          case 'no_project':
            return { action: 'return_to_project_list', target: '/', reason: '当前没有选中项目' };
          case 'blocked':
            return { action: 'resolve_continuity_block', target: '/continuity', reason: '存在阻断性连续性问题，需要先处理' };
          case 'warning':
            return { action: 'handle_risk', target: '/continuity', reason: '存在风险提示，建议先处理高优先级问题' };
          case 'imported_copy_review':
            return { action: 'review_import', target: '/startup', reason: '这是导入的新工作副本，请先查看启动结果' };
          case 'healthy':
          default:
            if (unconfirmedChars.length > 0)
              return { action: 'confirm_characters', target: '/characters', reason: unconfirmedChars.length + ' 个角色待确认' };
            if (unconfirmedScenes.length > 0)
              return { action: 'confirm_scenes', target: '/story', reason: unconfirmedScenes.length + ' 个分场待确认' };
            return { action: 'proceed_to_next_phase', target: '/story', reason: '项目状态良好，可以推进下一步' };
        }
      },

      // ── V5: Roundtable ────────────────────────────────────────

      createDiscussion(data) {
        const { currentProjectId } = get();
        if (!currentProjectId) throw new Error('No current project');
        const discussion: RoundtableDiscussion = {
          id: 'disc_' + uid(),
          projectId: currentProjectId,
          topicType: data.topicType,
          targetType: data.targetType,
          targetId: data.targetId,
          triggerReason: data.triggerReason,
          sourcePage: data.sourcePage,
          selectedAgents: data.selectedAgents,
          customPromptNote: data.customPromptNote,
          status: 'draft',
          createdAt: now(),
          updatedAt: now(),
        };
        set(state => ({ roundtableDiscussions: [...state.roundtableDiscussions, discussion] }));
        EventBus.buildAndDispatch('roundtable_created', currentProjectId, 'user', 'roundtable', discussion.id, 'medium', { payload: { discussionId: discussion.id } });
        return discussion;
      },

      updateDiscussion(discussionId, patch) {
        set(state => ({
          roundtableDiscussions: state.roundtableDiscussions.map(d =>
            d.id === discussionId ? { ...d, ...patch, updatedAt: now() } : d
          ),
        }));
      },

      runDiscussion(discussionId) {
        const { currentProjectId, roundtableDiscussions, updateDiscussion } = get();
        if (!currentProjectId) return;
        const discussion = roundtableDiscussions.find(d => d.id === discussionId);
        if (!discussion) return;

        updateDiscussion(discussionId, { status: 'running' });

        const agents = discussion.selectedAgents;
        const agentDuties: Record<AgentId, { stance: string; reason: string; action: string; risk: string }> = {
          producer: { stance: '推进优先', reason: '建议快速推进，节省时间', action: '批准当前方案', risk: '风险可控' },
          director: { stance: '风格统一优先', reason: '需要确保方向一致性', action: '批准并记录风险', risk: 'minor_deviation' },
          writer_a: { stance: '结构完整优先', reason: '当前方案结构合理', action: '建议小修后批准', risk: 'watch' },
          writer_b: { stance: '语言风格优先', reason: '建议润色后批准', action: '润色后再确认', risk: 'pass' },
          cinematographer: { stance: '镜头语言合理', reason: '镜头设计符合风格', action: '批准镜头方案', risk: 'pass' },
          continuity: { stance: '需要连续性复核', reason: '存在潜在版本偏差', action: '先跑连续性检查', risk: 'warning' },
        };

        const messages: RoundtableMessage[] = agents.map(agentId => {
          const d = agentDuties[agentId];
          const priorities: Array<'high' | 'medium' | 'low'> = ['high', 'medium', 'low'];
          return {
            id: 'msg_' + uid(),
            discussionId,
            projectId: currentProjectId,
            agent: agentId,
            stance: d.stance,
            reason: d.reason,
            recommendedAction: d.action,
            riskNote: d.risk,
            priority: priorities[Math.floor(Math.random() * 2)],
            createdAt: now(),
          };
        });

        const primary = messages.find(m => m.priority === 'high') ?? messages[0];
        const alternatives = messages.filter(m => m.id !== primary.id).slice(0, 2).map(m => m.recommendedAction);
        const consensus: RoundtableConsensus = {
          id: 'cons_' + uid(),
          discussionId,
          projectId: currentProjectId,
          consensusStatus: 'current',
          primaryAction: primary.recommendedAction,
          alternativeActions: alternatives,
          directorAttentionRequired: messages.filter(m => m.riskNote === 'warning' || m.riskNote === 'block').map(m => m.agent + '：' + m.riskNote),
          summary: '各方意见已汇总，请导演做出最终决定。',
          createdAt: now(),
        };

        set(state => ({
          roundtableMessages: [...state.roundtableMessages, ...messages],
          roundtableConsensus: [...state.roundtableConsensus, consensus],
        }));
        updateDiscussion(discussionId, { status: 'awaiting_director_decision' });
        EventBus.buildAndDispatch('roundtable_completed', currentProjectId, 'user', 'roundtable', discussionId, 'medium', { payload: { discussionId, consensusId: consensus.id } });
      },

      resolveDiscussion(discussionId, decision, notes) {
        const { currentProjectId, roundtableDiscussions, roundtableConsensus } = get();
        if (!currentProjectId) return;

        set(state => ({
          roundtableDiscussions: state.roundtableDiscussions.map(d =>
            d.id === discussionId
              ? { ...d, status: decision === 'defer' ? 'deferred' : decision === 'close' ? 'resolved' : 'resolved', updatedAt: now() }
              : d
          ),
        }));

        const consensus = roundtableConsensus.find(c => c.discussionId === discussionId);
        if (consensus) {
          EventBus.buildAndDispatch('roundtable_resolved', currentProjectId, 'user', 'roundtable', discussionId, 'medium', {
            payload: { discussionId, consensusId: consensus.id, decision, notes },
          });
        }
      },

      // ── V5: Project Import/Export ──────────────────────────────

      exportProjectFile() {
        const state = get();
        const project = state.currentProject;
        if (!project) throw new Error('No current project');

        const manifest = {
          package_type: 'final',
          package_version: '1.0',
          project_id: project.id,
          project_name: project.name,
          exported_at: now(),
          export_profile: 'standard',
          director_confirmed: project.directorConfirmed,
          can_reimport: true,
          reimport_mode: 'new_project_only',
          includes_roundtable_records: state.roundtableDiscussions.length > 0,
          source_project_id: project.id,
        };

        const snapshot = {
          project,
          startupResults: state.startupResults.filter(r => r.projectId === project.id),
          characters: state.characters.filter(c => c.projectId === project.id),
          scenes: state.scenes.filter(s => s.projectId === project.id),
          sceneVersions: state.sceneVersions.filter(v => v.projectId === project.id),
          shots: state.shots.filter(s => s.projectId === project.id),
          continuityChecks: state.continuityChecks.filter(c => c.projectId === project.id),
          exportRecords: state.exportRecords.filter(e => e.projectId === project.id),
          events: state.events.filter(e => e.projectId === project.id),
          roundtableDiscussions: state.roundtableDiscussions.filter(d => d.projectId === project.id),
          roundtableMessages: state.roundtableMessages.filter(m => m.projectId === project.id),
          roundtableConsensus: state.roundtableConsensus.filter(c => c.projectId === project.id),
        };

        const content = JSON.stringify({ manifest, ...snapshot }, null, 2);
        const blob = new Blob([content], { type: 'application/json' });
        const fileName = project.name.replace(/[^a-zA-Z0-9\u4e00-\u9fa5]/g, '_') + '_' + new Date().toISOString().slice(0, 10) + '.vdproj';

        EventBus.buildAndDispatch('export_project_file', project.id, 'user', 'project', project.id, 'high', { payload: { fileName } });
        return { blob, fileName };
      },

      importProjectFile(manifest, data) {
        const m = manifest as Record<string, string | boolean>;
        const snapshot = data as {
          project: Project;
          startupResults: StartupResult[];
          characters: Character[];
          scenes: Scene[];
          shots: Shot[];
          continuityChecks: ContinuityCheckResult[];
          exportRecords: ExportRecord[];
          events: ProjectEvent[];
          roundtableDiscussions: RoundtableDiscussion[];
          roundtableMessages: RoundtableMessage[];
          roundtableConsensus: RoundtableConsensus[];
        };

        const newProjectId = 'proj_' + uid();
        const importedProject: Project = {
          ...snapshot.project,
          id: newProjectId,
          name: (snapshot.project.name ?? '导入项目') + ' - 导入副本',
          status: 'draft',
          phase: 'startup',
          directorConfirmed: false,
          updatedAt: now(),
          createdAt: now(),
          // V6 导入元数据
          importedAs: 'new_working_project',
          importedAsNewWorkingProject: true,
          sourceProjectId: (m.source_project_id as string) ?? (m.project_id as string),
          importedFromPackageId: ((m as any).vd_studio_version ?? (m.package_version ?? 'v0.2')) as string,
          schemaVersion: 'v0.3',
          persistenceMode: 'local_only',
          persistenceStatus: 'idle',
          hasUnsavedChanges: false,
          hasShownBackupReminder: false,
        };

        const newIds = (arr: Array<{ id: string }>, prefix: string) => {
          const map: Record<string, string> = {};
          arr.forEach(item => { map[item.id] = prefix + uid(); });
          return map;
        };

        const idMaps = {
          startup: newIds(snapshot.startupResults, 'sr_'),
          character: newIds(snapshot.characters, 'char_'),
          scene: newIds(snapshot.scenes, 'scene_'),
          shot: newIds(snapshot.shots, 'shot_'),
          continuityCheck: newIds(snapshot.continuityChecks, 'cc_'),
          exportRecord: newIds(snapshot.exportRecords, 'exp_'),
          discussion: newIds(snapshot.roundtableDiscussions, 'disc_'),
          message: newIds(snapshot.roundtableMessages, 'msg_'),
          consensus: newIds(snapshot.roundtableConsensus, 'cons_'),
        };

        const remap = <T extends { id: string; projectId: string }>(arr: T[], map: Record<string, string>): T[] =>
          arr.map(item => ({
            ...item,
            id: map[item.id] ?? item.id,
            projectId: newProjectId,
          } as T));

        const record: ProjectImportRecord = {
          id: 'imp_' + uid(),
          sourceProjectId: (m.source_project_id as string) ?? (m.project_id as string),
          newProjectId,
          fileName: (m.project_name as string) ?? 'import.vdproj',
          importedAt: now(),
          importMode: 'new_project_copy',
          includedRecords: {
            startupVersions: snapshot.startupResults.length,
            characters: snapshot.characters.length,
            scenes: snapshot.scenes.length,
            shots: snapshot.shots.length,
            continuityChecks: snapshot.continuityChecks.length,
            roundtableDiscussions: snapshot.roundtableDiscussions.length,
            roundtableMessages: snapshot.roundtableMessages.length,
            roundtableConsensus: snapshot.roundtableConsensus.length,
            projectEvents: snapshot.events.length,
          },
          status: 'success',
          // V6 增强字段
          packageVersion: ((m as any).vd_studio_version ?? (m.package_version ?? 'v0.2')) as any,
          preservedConfirmedState: true,
          migrationStatus: ((m as any).vd_studio_version ?? (m.package_version ?? 'v0.2') as string) < 'v0.3' ? 'deferred' : 'not_needed',
        };

        set(state => ({
          projects: [...state.projects, importedProject],
          startupResults: [...state.startupResults, ...remap(snapshot.startupResults, idMaps.startup)],
          characters: [...state.characters, ...remap(snapshot.characters, idMaps.character)],
          scenes: [...state.scenes, ...remap(snapshot.scenes, idMaps.scene)],
          shots: [...state.shots, ...remap(snapshot.shots, idMaps.shot)],
          continuityChecks: [...state.continuityChecks, ...remap(snapshot.continuityChecks, idMaps.continuityCheck)],
          exportRecords: [...state.exportRecords, ...remap(snapshot.exportRecords, idMaps.exportRecord)],
          events: [
            ...state.events,
            ...snapshot.events.map((e: ProjectEvent) => ({ ...e, projectId: newProjectId })),
          ],
          roundtableDiscussions: [...state.roundtableDiscussions, ...remap(snapshot.roundtableDiscussions, idMaps.discussion)],
          roundtableMessages: [...state.roundtableMessages, ...remap(snapshot.roundtableMessages, idMaps.message)],
          roundtableConsensus: [...state.roundtableConsensus, ...remap(snapshot.roundtableConsensus, idMaps.consensus)],
          projectImportRecords: [...state.projectImportRecords, record],
          currentProjectId: newProjectId,
          currentProject: importedProject,
        }));

        EventBus.buildAndDispatch('project_imported', newProjectId, 'user', 'project', newProjectId, 'medium', { payload: { importId: record.id } });
        return record;
      },

      getCurrentImportRecords() {
        const { projectImportRecords } = get();
        return projectImportRecords
          .filter(r => r.newProjectId === get().currentProjectId)
          .sort((a, b) => new Date(b.importedAt).getTime() - new Date(a.importedAt).getTime());
      },

      // ── V6: Timeline / Version Repair ────────────────────────

      getTimelineItems(filter) {
        const { currentProjectId, events, timelineItems } = get();
        if (!currentProjectId) return [];

        const existing = timelineItems.filter(t => t.projectId === currentProjectId);
        // 动态从事件生成时间线项（补全已丢失的）
        const eventMap = new Map(existing.map(t => [t.eventId, t]));
        const allItems: TimelineItem[] = [...existing];

        events
          .filter(e => e.projectId === currentProjectId)
          .slice(0, 50)
          .forEach(event => {
            if (!eventMap.has(event.eventId)) {
              const riskLevel = (event.impactLevel === 'high' ? 'high' : event.impactLevel === 'medium' ? 'medium' : event.impactLevel === 'low' ? 'low' : 'none') as TimelineItem['riskLevel'];
              const itemType = event.targetType === 'character' ? 'character' :
                               event.targetType === 'scene' ? 'scene' :
                               event.targetType === 'shot' ? 'shot' :
                               event.targetType === 'startup_result' ? 'startup' :
                               event.targetType === 'export' ? 'export' : 'continuity';
              const actionLabels: Record<string, string> = {
                generate_startup_result: '生成启动结果',
                save_startup_result: '保存启动结果',
                replace_main_reference_image: '替换主参考图',
                save_story_version: '保存分场版本',
                save_shot_version: '保存镜头版本',
                run_continuity_check: '运行连续性检查',
                export_draft_package: '导出草案包',
                export_final_package: '导出正式包',
                project_imported: '导入工程文件',
                roundtable_created: '创建圆桌讨论',
                roundtable_completed: '圆桌讨论完成',
                roundtable_resolved: '圆桌讨论解决',
                create_character_asset: '创建角色资产',
              };
              allItems.push({
                id: 'tl_' + event.eventId,
                projectId: currentProjectId,
                eventId: event.eventId,
                itemType: itemType as TimelineEntityType,
                entityId: event.targetId,
                entityTitle: event.targetType + ' / ' + event.targetId.slice(0, 8),
                actionLabel: actionLabels[event.eventType] ?? event.eventType,
                riskLevel,
                versionLabel: '当前版',
                hasFork: false,
                affectedSceneCount: event.affectedSceneCount ?? 0,
                affectedShotCount: event.affectedShotCount ?? 0,
                triggeredAt: event.triggeredAt,
              });
            }
          });

        allItems.sort((a, b) => new Date(b.triggeredAt).getTime() - new Date(a.triggeredAt).getTime());
        if (filter) return allItems.filter(t => t.itemType === filter);
        return allItems;
      },

      getVersionBranches() {
        const { currentProjectId, scenes, shots, startupResults, sceneVersions } = get();
        if (!currentProjectId) return [];

        const branches: VersionBranchItem[] = [];

        // Startup 版本
        startupResults
          .filter(s => s.projectId === currentProjectId)
          .slice(0, 1)
          .forEach(s => {
            branches.push({
              entityType: 'startup',
              entityId: s.id,
              entityTitle: '启动结果 v' + s.versionId,
              currentVersionId: s.versionId,
              confirmedVersionId: s.isSaved ? s.versionId : undefined,
              hasFork: false,
            });
          });

        // Scene 版本
        scenes
          .filter(s => s.projectId === currentProjectId)
          .forEach(scene => {
            const versions = sceneVersions
              .filter(v => v.projectId === currentProjectId && v.sceneId === scene.id)
              .sort((a, b) => b.versionNo - a.versionNo);
            branches.push({
              entityType: 'scene',
              entityId: scene.id,
              entityTitle: scene.title,
              currentVersionId: scene.currentVersionNo.toString(),
              confirmedVersionId: scene.directorConfirmed ? scene.currentVersionNo.toString() : undefined,
              previousVersionId: versions[1] ? versions[1].versionNo.toString() : undefined,
              hasFork: false,
              latestBranchType: scene.source === 'ai_expand' ? 'ai_expand' : scene.source === 'ai_polish' ? 'ai_polish' : undefined,
            });
          });

        // Shots 版本
        const shotGroups = shots
          .filter(s => s.projectId === currentProjectId)
          .reduce<Record<string, Shot[]>>((acc, shot) => {
            (acc[shot.sceneId] = acc[shot.sceneId] ?? []).push(shot);
            return acc;
          }, {});
        Object.entries(shotGroups).forEach(([sceneId, sceneShots]) => {
          const latest = sceneShots.reduce((a, b) => a.version > b.version ? a : b);
          branches.push({
            entityType: 'shot',
            entityId: sceneId,
            entityTitle: '镜头组 ' + sceneId.slice(0, 8),
            currentVersionId: latest.version.toString(),
            hasFork: false,
          });
        });

        return branches;
      },

      runCompare(entityType, entityId, mode) {
        const { currentProjectId, sceneVersions, shots, getCurrentScenes } = get();
        if (!currentProjectId) throw new Error('No current project');

        const id = 'cmp_' + Date.now();
        let leftVersionId = '';
        let rightVersionId = '';
        let modifiedFields: CompareResult['modifiedFields'] = [];

        if (entityType === 'scene') {
          const scenes = getCurrentScenes();
          const scene = scenes.find(s => s.id === entityId);
          const versions = sceneVersions
            .filter(v => v.projectId === currentProjectId && v.sceneId === entityId)
            .sort((a, b) => b.versionNo - a.versionNo);
          leftVersionId = scene?.currentVersionNo.toString() ?? '';
          rightVersionId = mode === 'current_vs_confirmed'
            ? (scene?.directorConfirmed ? scene.currentVersionNo.toString() : versions[1]?.versionNo.toString() ?? '')
            : (versions[1]?.versionNo.toString() ?? '');
          if (versions[0] && versions[1]) {
            const left = versions[0];
            const right = versions[1];
            const fields: Array<keyof SceneVersion> = ['title', 'goal', 'conflict', 'visualAnchor'];
            fields.forEach(field => {
              const lv = String(left[field] ?? '');
              const rv = String(right[field] ?? '');
              if (lv !== rv) {
                modifiedFields.push({ field, leftValue: lv, rightValue: rv });
              }
            });
          }
        } else {
          const sceneShots = shots.filter(s => s.projectId === currentProjectId && s.sceneId === entityId);
          const latest = sceneShots.reduce((a, b) => a.version > b.version ? a : b, sceneShots[0]);
          leftVersionId = latest?.version.toString() ?? '';
          rightVersionId = mode === 'current_vs_confirmed'
            ? (latest?.directorConfirmed ? latest.version.toString() : '')
            : (sceneShots.length > 1 ? Math.max(...sceneShots.map(s => s.version)).toString() : '');
        }

        const result: CompareResult = {
          requestId: id,
          modifiedFields,
          summary: modifiedFields.length === 0
            ? '两版本无差异'
            : '发现 ' + modifiedFields.length + ' 个差异字段',
          isSignificant: modifiedFields.length > 2,
        };

        set(state => ({
          compareRequests: [...state.compareRequests, {
            id,
            projectId: currentProjectId,
            entityType,
            entityId,
            leftVersionId,
            rightVersionId,
            compareMode: mode,
          }],
          compareResults: [...state.compareResults, result],
        }));

        return result;
      },

      partialRefreshShots(affectedSceneIds, preserveUnaffected) {
        const { currentProjectId, shots } = get();
        if (!currentProjectId) return [];
        const affected = shots.filter(s => s.projectId === currentProjectId && affectedSceneIds.includes(s.sceneId));
        // 新版本号
        const newVersion = affected.length > 0
          ? Math.max(...affected.map(s => s.version)) + 1
          : 1;
        const refreshed = affected.map(s => ({
          ...s,
          id: 'shot_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
          version: newVersion,
          updatedAt: new Date().toISOString(),
        }));
        set(state => ({
          shots: [
            ...state.shots.filter(s => !(s.projectId === currentProjectId && affectedSceneIds.includes(s.sceneId))),
            ...refreshed,
          ],
        }));
        return refreshed;
      },

      markAffectedReviewPending(affectedShotIds) {
        const { currentProjectId, shots } = get();
        if (!currentProjectId) return;
        set(state => ({
          shots: state.shots.map(s =>
            s.projectId === currentProjectId && affectedShotIds.includes(s.id)
              ? { ...s, status: 'review_pending' as ShotStatus }
              : s
          ),
        }));
      },

      getPackageSections() {
        const { currentProjectId, getCurrentCharacters, getCurrentScenes, getCurrentShots, latestContinuityCheck } = get();
        if (!currentProjectId) return [];

        const characters = getCurrentCharacters();
        const scenes = getCurrentScenes();
        const shotList = getCurrentShots();
        const cc = latestContinuityCheck();

        const sections: PackageSection[] = [
          {
            key: 'confirmed_character_bible',
            label: '已确认角色资产',
            status: characters.every(c => c.directorConfirmed) ? 'ready' : characters.some(c => c.directorConfirmed) ? 'pending' : 'missing',
            itemCount: characters.length,
            confirmedCount: characters.filter(c => c.directorConfirmed).length,
            summary: characters.filter(c => c.directorConfirmed).length + '/' + characters.length + ' 个角色已确认',
          },
          {
            key: 'confirmed_scene_outline',
            label: '已确认分场大纲',
            status: scenes.every(s => s.directorConfirmed) ? 'ready' : scenes.some(s => s.directorConfirmed) ? 'pending' : 'missing',
            itemCount: scenes.length,
            confirmedCount: scenes.filter(s => s.directorConfirmed).length,
            summary: scenes.filter(s => s.directorConfirmed).length + '/' + scenes.length + ' 个分场已确认',
          },
          {
            key: 'confirmed_shot_sheet',
            label: '已确认镜头表',
            status: shotList.every(s => s.directorConfirmed) ? 'ready' : shotList.some(s => s.directorConfirmed) ? 'pending' : 'missing',
            itemCount: shotList.length,
            confirmedCount: shotList.filter(s => s.directorConfirmed).length,
            summary: shotList.filter(s => s.directorConfirmed).length + '/' + shotList.length + ' 个镜头已确认',
          },
          {
            key: 'continuity_pass_report',
            label: '连续性检查报告',
            status: !cc ? 'missing' : cc.riskLevel === 'pass' ? 'ready' : cc.riskLevel === 'warning' || cc.riskLevel === 'watch' ? 'pending' : 'blocked',
            itemCount: cc?.issues.length ?? 0,
            confirmedCount: cc?.issues.filter(i => i.riskLevel !== 'block').length ?? 0,
            summary: !cc ? '尚未运行连续性检查' : cc.riskLevel === 'pass' ? '通过' : cc.riskLevel === 'warning' ? '警告（' + cc.issues.length + ' 个问题）' : cc.riskLevel === 'block' ? '阻断' : '观察中',
          },
          {
            key: 'export_manifest',
            label: '导出清单',
            status: 'ready',
            itemCount: 1,
            confirmedCount: 1,
            summary: '导出清单已生成',
          },
        ];

        return sections;
      },

      // ── V6 Operations: Persistence ──────────────────────────────

      getPersistenceStatus() {
        const { currentProject } = get();
        if (!currentProject) {
          return {
            mode: 'local_only' as PersistenceMode,
            status: 'idle' as PersistenceStatus,
            lastSaved: null,
            hasChanges: false,
          };
        }
        return {
          mode: (currentProject.persistenceMode ?? 'local_only') as PersistenceMode,
          status: (currentProject.persistenceStatus ?? 'idle') as PersistenceStatus,
          lastSaved: currentProject.lastSavedAt ?? null,
          hasChanges: currentProject.hasUnsavedChanges ?? false,
        };
      },

      markSaving() {
        const { currentProjectId } = get();
        if (!currentProjectId) return;
        set(state => {
          const projects = state.projects.map(p =>
            p.id === currentProjectId
              ? { ...p, persistenceStatus: 'saving_local' as PersistenceStatus, updatedAt: now() }
              : p
          );
          const currentProject = projects.find(p => p.id === currentProjectId) ?? null;
          return { projects, currentProject };
        });
      },

      markSaved() {
        const { currentProjectId } = get();
        if (!currentProjectId) return;
        const nowStr = now();
        set(state => {
          const projects = state.projects.map(p =>
            p.id === currentProjectId
              ? { ...p, persistenceStatus: 'saved_local' as PersistenceStatus, lastSavedAt: nowStr, hasUnsavedChanges: false, updatedAt: nowStr }
              : p
          );
          const currentProject = projects.find(p => p.id === currentProjectId) ?? null;
          return { projects, currentProject };
        });
      },

      markSaveFailed(reason) {
        const { currentProjectId } = get();
        if (!currentProjectId) return;
        set(state => {
          const projects = state.projects.map(p =>
            p.id === currentProjectId
              ? { ...p, persistenceStatus: 'save_failed' as PersistenceStatus, hasUnsavedChanges: true, updatedAt: now() }
              : p
          );
          const currentProject = projects.find(p => p.id === currentProjectId) ?? null;
          return { projects, currentProject };
        });
        // 发送监控事件
        import('../lib/persistenceMonitor.ts').then(({ emitLocalSaveFailed }) => {
          emitLocalSaveFailed(currentProjectId, reason);
        });
      },

      markUnsavedChanges() {
        const { currentProjectId } = get();
        if (!currentProjectId) return;
        set(state => {
          const projects = state.projects.map(p =>
            p.id === currentProjectId
              ? { ...p, hasUnsavedChanges: true, updatedAt: now() }
              : p
          );
          const currentProject = projects.find(p => p.id === currentProjectId) ?? null;
          return { projects, currentProject };
        });
      },

      markBackupReminderShown() {
        const { currentProjectId } = get();
        if (!currentProjectId) return;
        set(state => {
          const projects = state.projects.map(p =>
            p.id === currentProjectId
              ? { ...p, hasShownBackupReminder: true, updatedAt: now() }
              : p
          );
          const currentProject = projects.find(p => p.id === currentProjectId) ?? null;
          return { projects, currentProject };
        });
      },

      triggerMigration(triggerPoint) {
        const { currentProject, characters, scenes, shots, startupResults, continuityChecks } = get();
        if (!currentProject) return;

        import('../lib/migration.ts').then(({ migrateProjectData, saveMigrationRecord }) => {
          const { migratedData, migrationResult } = migrateProjectData({
            project: currentProject,
            characters,
            scenes,
            shots,
            startupResults,
            continuityChecks,
          }, triggerPoint);

          set(state => ({
            projects: state.projects.map(p =>
              p.id === migratedData.project.id ? migratedData.project : p
            ),
            currentProject: migratedData.project.id === state.currentProjectId ? migratedData.project : state.currentProject,
            characters: migratedData.characters,
            scenes: migratedData.scenes,
            shots: migratedData.shots,
            startupResults: migratedData.startupResults,
            continuityChecks: migratedData.continuityChecks,
          }));

          saveMigrationRecord(migratedData.project.id, migrationResult);
        });
      },

      needsMigration() {
        const { currentProject } = get();
        if (!currentProject) return false;
        const v = currentProject.schemaVersion;
        return !v || v < 'v0.3';
      },

      isImportedProject() {
        const { currentProject } = get();
        if (!currentProject) return false;
        return !!currentProject.importedAsNewWorkingProject || currentProject.importedAs === 'new_working_project';
      },

      // V6: 导入结果摘要（非持久化，仅会话内存）
      lastImportResult: null,
      setLastImportResult(result) {
        set({ lastImportResult: result });
      },
    }),
    {
      name: STORAGE_KEY,
      storage: createJSONStorage(() => safeLocalStorage),
      // 持久化时排除派生数据（由 currentProjectId 驱动）
      partialize: (state) => ({
        projects: state.projects,
        startupResults: state.startupResults,
        characters: state.characters,
        scenes: state.scenes,
        sceneVersions: state.sceneVersions,
        shots: state.shots,
        continuityChecks: state.continuityChecks,
        exportRecords: state.exportRecords,
        events: state.events,
        creatorPreferences: state.creatorPreferences,
        globalAgentConfigs: state.globalAgentConfigs,
        projectAgentPolicies: state.projectAgentPolicies,
        currentProjectId: state.currentProjectId,
        roundtableDiscussions: state.roundtableDiscussions,
        roundtableMessages: state.roundtableMessages,
        roundtableConsensus: state.roundtableConsensus,
        projectImportRecords: state.projectImportRecords,
        timelineItems: state.timelineItems,
        compareRequests: state.compareRequests,
        compareResults: state.compareResults,
        // V6 持久化状态跟随 project 持久化
      }),
      // 恢复前验证数据完整性
      onRehydrateStorage: () => (state, error) => {
        if (error) {
          console.error('[Store] Failed to rehydrate from localStorage:', error);
          // 清除损坏的数据，重新初始化
          safeRemoveStoredState();
        } else if (state) {
          console.log('[Store] Rehydrated successfully, projects:', state.projects?.length ?? 0);
        }
      },
    }
  )
);
