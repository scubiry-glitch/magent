import { Project, Character, Scene, Shot } from '../types';

export type ExportType = 'draft' | 'final';

export interface ExportSnapshot {
  project_id: string;
  project_name: string;
  export_time: string;
  export_type: ExportType;
  
  // 隔离后的当前项目资产
    project_info: Project;
  characters: Character[];
  scenes: Scene[];
  shots: Shot[];
  prompts: string[]; // Prompt 包
}

/**
 * 导出隔离规则管理器
 * 目标：保证导出的草案包和正式包只包含当前项目内容。
 */
export class ExportIsolationManager {
  /**
   * 生成严格隔离的导出包
   * 
   * 规则1：导出时必须基于当前 project_id。
   * 规则2：导出包只能包含当前项目的：项目简介、角色资产、故事与分场、镜头计划、Prompt 包。
   * 规则3：不允许把其他项目的角色图、分场、镜头、版本快照打进当前导出包。
   * 规则4：导出快照必须记录当前项目名称、project_id、导出时间、导出类型。
   * 规则5：草案包和正式包都必须遵守项目隔离规则。
   */
  static generateIsolatedPackage(
    projectId: string,
    exportType: ExportType,
    allProjects: Project[],
    allCharacters: Character[],
    allScenes: Scene[],
    allShots: Shot[]
  ): ExportSnapshot {
    if (!projectId) {
      throw new Error('[ExportIsolation] 导出失败：必须提供有效的 project_id');
    }

    // 1. 获取并校验当前项目
    const currentProject = allProjects.find(p => p.id === projectId);
    if (!currentProject) {
      throw new Error(`[ExportIsolation] 导出失败：找不到 project_id 为 ${projectId} 的项目`);
    }

    // 2 & 3. 严格过滤，只保留 projectId 匹配的资产，杜绝其他项目数据污染
    const isolatedCharacters = allCharacters.filter(c => c.projectId === projectId);
    const isolatedScenes = allScenes.filter(s => s.projectId === projectId);
    const isolatedShots = allShots.filter(s => s.projectId === projectId);

    // 提取 Prompt 包 (角色 Prompt + 镜头 Prompt)
    const prompts: string[] = [
      ...isolatedCharacters.map(c => `[Character: ${c.name}] ${c.imagePrompt || ''}`),
      ...isolatedShots.map(s => `[Shot: ${s.sceneId}-${s.shotNo}] ${s.prompt || ''}`)
    ].filter(p => p.trim() !== '' && !p.endsWith('] ')); // 过滤掉空 Prompt

    // 4 & 5. 组装符合规范的导出快照
    const snapshot: ExportSnapshot = {
      project_id: currentProject.id,
      project_name: currentProject.name,
      export_time: new Date().toISOString(),
      export_type: exportType,
      
      project_info: currentProject,
      characters: isolatedCharacters,
      scenes: isolatedScenes,
      shots: isolatedShots,
      prompts: prompts
    };

    console.log(`[ExportIsolation] 成功生成 ${exportType} 隔离包，项目：${currentProject.name} (${currentProject.id})`);
    console.log(`[ExportIsolation] 包含资产：${isolatedCharacters.length} 个角色, ${isolatedScenes.length} 个分场, ${isolatedShots.length} 个镜头, ${prompts.length} 条 Prompt`);
    
    return snapshot;
  }
}
