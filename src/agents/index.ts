import type { AgentDefinition } from './registry';
export type { AgentDefinition } from './registry';
import { producerAgent } from './definitions/producer';
import { directorAgent } from './definitions/director';
import { writerAAgent } from './definitions/writerA';
import { writerBAgent } from './definitions/writerB';
import { cinematographerAgent } from './definitions/cinematographer';
import { continuityAgent } from './definitions/continuity';

export const agentRegistry: Record<string, AgentDefinition> = {
  producer: producerAgent,
  director: directorAgent,
  writer_a: writerAAgent,
  writer_b: writerBAgent,
  cinematographer: cinematographerAgent,
  continuity: continuityAgent,
};

export type AgentRegistryType = typeof agentRegistry;
export type AgentName = keyof typeof agentRegistry;
