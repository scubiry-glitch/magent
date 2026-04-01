/**
 * ProjectEventBus — 统一事件总线
 * spec 第 15 节：所有关键动作必须接入事件系统
 */
import { ProjectEvent, ProjectEventType, ImpactLevel, TargetType, EventActor } from '../types';

type EventListener = (event: ProjectEvent) => void;

class EventBusImpl {
  private listeners: EventListener[] = [];
  private eventLog: ProjectEvent[] = [];

  subscribe(listener: EventListener): () => void {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter(l => l !== listener);
    };
  }

  dispatch(event: ProjectEvent): void {
    // 规则：所有事件必须带 projectId（已在 buildEvent 中保证）
    this.eventLog.unshift(event);
    // 最多保留 200 条
    if (this.eventLog.length > 200) this.eventLog.pop();
    this.listeners.forEach(l => l(event));
  }

  buildAndDispatch(
    eventType: ProjectEventType,
    projectId: string,
    actor: EventActor,
    targetType: TargetType,
    targetId: string,
    impactLevel: ImpactLevel,
    extra?: Partial<ProjectEvent>
  ): ProjectEvent {
    const event: ProjectEvent = {
      eventId: `evt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      eventType,
      projectId,
      actor,
      impactLevel,
      targetType,
      targetId,
      triggeredAt: new Date().toISOString(),
      ...extra,
    };
    this.dispatch(event);
    return event;
  }

  getLog(projectId: string): ProjectEvent[] {
    return this.eventLog.filter(e => e.projectId === projectId);
  }

  getHighImpactEvents(projectId: string): ProjectEvent[] {
    return this.eventLog.filter(
      e => e.projectId === projectId && e.impactLevel === 'high'
    );
  }
}

export const EventBus = new EventBusImpl();
