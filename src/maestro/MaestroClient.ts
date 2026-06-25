import axios, { type AxiosInstance } from 'axios';
import { Agent as HttpsAgent } from 'node:https';
import type { EnvironmentConfig } from '../config/env.schema.js';
import { resolveBearer } from './auth.js';
import type {
  ExecutableDescriptor,
  NotifierDescriptor,
  ValidationDescriptor,
} from '../types/catalog.js';
import type { WorkflowData } from '../types/workflow.js';

/**
 * Cliente HTTP do Maestro WebAPI.
 *
 * Mapa de rotas (Orchestra/Maestro/Maestro/Controllers):
 *   Catalogos (GET):
 *     GET  /api/v{ver}/Executables/AllExecutables
 *     GET  /api/v{ver}/Notifiers/AllNotifiers
 *     GET  /api/v{ver}/Validations/AllValidations
 *   Workflows:
 *     GET  /api/v{ver}/Workflow/AllWorkflows
 *     GET  /api/v{ver}/Workflow/Workflow/{platformId}
 *     GET  /api/v{ver}/Workflow/Search?code=
 *     PUT  /api/v{ver}/Workflow/Workflow            (body: WorkflowData[])  -> PUBLICAR
 *     DELETE /api/v{ver}/Workflow/Workflow/{platformId}
 *   Execucao (testar sem Maestro local):
 *     POST /api/v{ver}/Transaction/New
 *     GET  /api/v{ver}/Transaction/{transactionId}
 */
export class MaestroClient {
  private http: AxiosInstance;
  private apiVersion: string;
  private envConfig: EnvironmentConfig;
  private bearer: string | null = null;

  constructor(envConfig: EnvironmentConfig) {
    this.envConfig = envConfig;
    this.apiVersion = envConfig.maestro.apiVersion;
    this.http = axios.create({
      baseURL: envConfig.maestro.baseUrl.replace(/\/$/, ''),
      timeout: 30_000,
      httpsAgent: envConfig.maestro.insecureTLS
        ? new HttpsAgent({ rejectUnauthorized: false })
        : undefined,
    });
  }

  private base(): string {
    return `/api/v${this.apiVersion}`;
  }

  private async ensureAuth(): Promise<void> {
    if (this.bearer === null) {
      this.bearer = await resolveBearer(this.envConfig.auth, this.envConfig.maestro.insecureTLS);
    }
    if (this.bearer) {
      this.http.defaults.headers.common['Authorization'] = `Bearer ${this.bearer}`;
    }
  }

  /** Testa conectividade basica com o Maestro (lista executaveis). */
  async ping(): Promise<{ ok: boolean; executableCount?: number; error?: string }> {
    try {
      const list = await this.getExecutables();
      return { ok: true, executableCount: list.length };
    } catch (e) {
      return { ok: false, error: describeAxiosError(e) };
    }
  }

  // ---- Catalogos -------------------------------------------------------------

  async getExecutables(): Promise<ExecutableDescriptor[]> {
    await this.ensureAuth();
    const { data } = await this.http.get(`${this.base()}/Executables/AllExecutables`);
    return data as ExecutableDescriptor[];
  }

  async getNotifiers(): Promise<NotifierDescriptor[]> {
    await this.ensureAuth();
    const { data } = await this.http.get(`${this.base()}/Notifiers/AllNotifiers`);
    return data as NotifierDescriptor[];
  }

  async getValidations(): Promise<ValidationDescriptor[]> {
    await this.ensureAuth();
    const { data } = await this.http.get(`${this.base()}/Validations/AllValidations`);
    return data as ValidationDescriptor[];
  }

  // ---- Workflows -------------------------------------------------------------

  async getWorkflows(): Promise<WorkflowData[]> {
    await this.ensureAuth();
    const { data } = await this.http.get(`${this.base()}/Workflow/AllWorkflows`);
    return data as WorkflowData[];
  }

  async getWorkflow(platformId: string): Promise<WorkflowData> {
    await this.ensureAuth();
    const { data } = await this.http.get(
      `${this.base()}/Workflow/Workflow/${encodeURIComponent(platformId)}`,
    );
    return data as WorkflowData;
  }

  async searchWorkflows(code: string): Promise<WorkflowData[]> {
    await this.ensureAuth();
    const { data } = await this.http.get(`${this.base()}/Workflow/Search`, { params: { code } });
    return data as WorkflowData[];
  }

  /** PUBLICA um ou mais workflows no ambiente (PUT). */
  async publishWorkflows(workflows: WorkflowData[]): Promise<void> {
    await this.ensureAuth();
    await this.http.put(`${this.base()}/Workflow/Workflow`, workflows);
  }

  async deleteWorkflow(platformId: string): Promise<void> {
    await this.ensureAuth();
    await this.http.delete(`${this.base()}/Workflow/Workflow/${encodeURIComponent(platformId)}`);
  }

  // ---- Execucao / teste ------------------------------------------------------

  /** Dispara uma execucao (dry-run) de um workflow no ambiente. */
  async runTransaction(payload: unknown): Promise<unknown> {
    await this.ensureAuth();
    const { data } = await this.http.post(`${this.base()}/Transaction/New`, payload);
    return data;
  }

  async getTransaction(transactionId: string): Promise<unknown> {
    await this.ensureAuth();
    const { data } = await this.http.get(
      `${this.base()}/Transaction/${encodeURIComponent(transactionId)}`,
    );
    return data;
  }
}

export function describeAxiosError(e: unknown): string {
  if (axios.isAxiosError(e)) {
    if (e.response) {
      return `HTTP ${e.response.status} ${e.response.statusText} em ${e.config?.url}`;
    }
    if (e.code === 'ECONNREFUSED') {
      return `Conexao recusada (${e.config?.baseURL}). O Maestro esta no ar e a baseUrl esta correta?`;
    }
    return `${e.code ?? 'ERRO'}: ${e.message}`;
  }
  return (e as Error).message ?? String(e);
}
