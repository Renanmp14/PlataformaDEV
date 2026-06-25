import axios from 'axios';
import type {
  EnvironmentsFile,
  PingResult,
  ValidationResult,
  WorkflowCatalog,
  WorkflowData,
} from '../types';

const api = axios.create({ baseURL: '/api' });

export const Api = {
  // --- Config / ambientes ---
  async getConfig(): Promise<EnvironmentsFile> {
    return (await api.get('/config')).data;
  },
  async saveConfig(file: EnvironmentsFile): Promise<EnvironmentsFile> {
    return (await api.put('/config', file)).data;
  },
  async ping(env: string): Promise<PingResult> {
    return (await api.get(`/environments/${env}/ping`)).data;
  },

  // --- Adapters ---
  async getKinds(): Promise<{ kind: string; label: string }[]> {
    return (await api.get('/kinds')).data;
  },

  // --- Workflows ---
  async getWorkflowCatalog(env: string): Promise<WorkflowCatalog> {
    return (await api.get(`/${env}/workflow/catalog`)).data;
  },
  async listWorkflows(env: string): Promise<WorkflowData[]> {
    return (await api.get(`/${env}/workflow`)).data;
  },
  async validateWorkflow(env: string, wf: WorkflowData): Promise<ValidationResult> {
    return (await api.post(`/${env}/workflow/validate`, wf)).data;
  },
  async publishWorkflow(
    env: string,
    wf: WorkflowData,
  ): Promise<{ published: boolean; validation: ValidationResult }> {
    return (await api.post(`/${env}/workflow/publish`, wf)).data;
  },

  // --- Persistencia no Studio (banco) + Maestro ---
  async getSystems(env: string): Promise<{ systemStudioId: string; name: string }[]> {
    return (await api.get(`/${env}/systems`)).data;
  },
  async getWorkflowFromDb(env: string, name: string): Promise<WorkflowDbFull> {
    return (await api.get(`/${env}/workflow-db/${encodeURIComponent(name)}`)).data;
  },
  async saveWorkflow(
    env: string,
    input: {
      workflow: WorkflowData;
      systemStudioId: string;
      type?: number;
      caption?: string;
      positions?: Record<string, { x: number; y: number }>;
    },
  ): Promise<{
    workflowStudioId: string;
    platformId: string;
    created: boolean;
    deployed: boolean;
    deployError?: string;
  }> {
    return (await api.post(`/${env}/workflow/save`, input)).data;
  },
  async deleteWorkflow(
    env: string,
    workflowName: string,
    type = 0,
  ): Promise<{ deletedFromDb: boolean; deletedFromMaestro: boolean; maestroError?: string }> {
    return (await api.post(`/${env}/workflow/delete`, { workflowName, type })).data;
  },
};

export interface WorkflowDbFull {
  workflowStudioId: string;
  name: string;
  caption: string;
  platformId: string | null;
  type: number;
  systemStudioId: string | null;
  nodes: string;
  edges: string | null;
  workflow: string | null;
}
