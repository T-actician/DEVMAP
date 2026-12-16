import type { Node, Edge } from '@xyflow/react';

export type NodeKind = 'start' | 'step' | 'decision' | 'end' | 'note';

export interface StepLink { label: string; url: string }
export interface StepCmd { text: string; note: string; shell: 'all' | 'cmd' | 'ps' }

export interface StepData extends Record<string, unknown> {
  kind: NodeKind;
  title: string;
  icon: string;
  description: string;
  instructions: string[];
  commands: string[];
  cmdList?: StepCmd[];
  code: string;
  codeLang: string;
  links: StepLink[];
  done: boolean;
  techs: string[];
  knowledgeIds: string[];
}

export type FlowNode = Node<StepData, 'devmap'>;
export type FlowEdge = Edge;

export interface Version {
  id: string;
  at: number;
  label: string;
  nodes: FlowNode[];
  edges: FlowEdge[];
}

export interface MapDoc {
  id: string;
  kind: 'workflow' | 'project';
  name: string;
  subtitle: string;
  version: string;
  tags: string[];
  favorite: boolean;
  nodes: FlowNode[];
  edges: FlowEdge[];
  createdAt: number;
  updatedAt: number;
  versions: Version[];
}

export type KnowledgeKind = 'command' | 'note' | 'config' | 'solution' | 'snippet';

export interface Knowledge {
  id: string;
  title: string;
  kind: KnowledgeKind;
  body: string;
  commands: string[];
  code: string;
  codeLang: string;
  links: StepLink[];
  tech: string[];
  tags: string[];
  favorite: boolean;
  source?: string;
  createdAt: number;
  updatedAt: number;
}

export interface Activity { id: string; text: string; at: number; color: string }

export interface Settings {
  theme: 'dark' | 'light';
  autosave: boolean;
  useAI: boolean;
  shell: 'cmd' | 'powershell';
  ollamaUrl: string;
  model: string;
}

export interface Workspace {
  schema: 1;
  knowledge: Knowledge[];
  maps: MapDoc[];
  activity: Activity[];
  settings: Settings;
  activeMapId: string | null;
}

export type Page = 'dashboard' | 'knowledge' | 'workflows' | 'projects' | 'search' | 'favorites' | 'settings' | 'about';

export interface DevmapAPI {
  isDesktop: boolean;
  load(): Promise<Workspace | null>;
  save(ws: Workspace): Promise<boolean>;
  openFiles(): Promise<{ name: string; text: string }[]>;
  fetchUrl(url: string): Promise<{ ok: boolean; text?: string; title?: string; error?: string }>;
  saveFile(name: string, content: string): Promise<boolean>;
  openExternal(url: string): void;
  openDataFolder(): void;
  win(action: 'min' | 'max' | 'close'): void;
  ai: {
    status(url: string): Promise<{ ok: boolean; models: string[]; error?: string }>;
    generate(opts: { url: string; model: string; system: string; prompt: string; json?: boolean }): Promise<{ ok: boolean; text?: string; error?: string }>;
  };
  update: {
    check(): Promise<void>;
    install(): void;
    onStatus(cb: (s: { state: string; info?: string; percent?: number }) => void): void;
  };
  version(): Promise<string>;
}

declare global { interface Window { devmap?: DevmapAPI } }
