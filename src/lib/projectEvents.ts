export type ProjectEventType =
  | 'create_project'
  | 'switch_project'
  | 'save_project_boot_result'
  | 'save_character_version'
  | 'generate_character_images'
  | 'set_main_reference_image'
  | 'save_story_version'
  | 'generate_shot_plan'
  | 'run_continuity_check'
  | 'export_draft_package'
  | 'export_final_package';

export interface BaseProjectEvent {
  project_id: string; // 规则1：所有事件都必须带 project_id
  payload?: any;
}

/**
 * 项目级事件触发骨架
 * 用于管理当前项目范围内的关键事件及强制规则
 */
export class ProjectEventManager {
  /**
   * 触发项目级事件
   */
  static dispatch(eventType: ProjectEventType, event: BaseProjectEvent) {
    if (!event.project_id) {
      throw new Error(`[ProjectEventManager] Event ${eventType} missing required project_id`);
    }

    console.log(`[Event Triggered] ${eventType} for project: ${event.project_id}`);

    // 拦截并执行强制规则
    switch (eventType) {
      case 'switch_project':
        this.onSwitchProject(event);
        break;
      
      case 'set_main_reference_image':
        this.onSetMainReferenceImage(event);
        break;
      
      case 'export_final_package':
        this.onExportFinalPackage(event);
        break;

      default:
        // 其他常规事件直接放行或通知对应的 Agent
        break;
    }
  }

  /**
   * 规则2：switch_project 发生后，必须刷新页面上下文和 Agent 上下文。
   */
  private static onSwitchProject(event: BaseProjectEvent) {
    console.log(`[Rule Executed] Refreshing page and Agent context for project: ${event.project_id}`);
    // TODO: 调用 Store 清理当前上下文，重新加载目标项目的 Agent 状态
  }

  /**
   * 规则3：set_main_reference_image 必须触发高影响检查。
   */
  private static onSetMainReferenceImage(event: BaseProjectEvent) {
    console.log(`[Rule Executed] Triggering high-impact continuity check for project: ${event.project_id}`);
    // TODO: 唤起连续性监督 Agent，评估主参考图变更对已生成分场和镜头的影响
  }

  /**
   * 规则4：export_final_package 前必须运行连续性检查。
   */
  private static onExportFinalPackage(event: BaseProjectEvent) {
    console.log(`[Rule Executed] Running mandatory continuity check before final export for project: ${event.project_id}`);
    
    // 强制前置触发连续性检查
    this.dispatch('run_continuity_check', { project_id: event.project_id });
    
    // TODO: 检查通过后，再执行实际的打包导出逻辑
  }
}
