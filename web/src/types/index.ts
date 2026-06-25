// Tipos espelhados do backend (src/types). Mantidos simples aqui no front.

export interface MaestroConfig {
  baseUrl: string;
  apiVersion: string;
  insecureTLS?: boolean;
}
export interface AuthConfig {
  mode: 'token' | 'serviceToken' | 'none';
  token: string;
  authApiUrl: string;
  serviceToken: string;
}
export interface DatabaseConfig {
  dialect: 'mssql' | 'postgres' | 'mysql' | 'sqlite';
  host: string;
  port: number;
  database: string;
  username: string;
  password: string;
}
export interface EnvironmentConfig {
  label: string;
  description?: string;
  isProduction?: boolean;
  maestro: MaestroConfig;
  auth: AuthConfig;
  database?: DatabaseConfig;
}
export interface EnvironmentsFile {
  activeEnvironment: string;
  environments: Record<string, EnvironmentConfig>;
}

export interface TypeDescriptor {
  name: string;
  example?: string | null;
}
export interface OptionDescriptor {
  label: string;
  value: string;
}
export interface DataDescriptor {
  code: string;
  description: string;
  type: TypeDescriptor;
  icon?: string | null;
  nullable: boolean;
  options: OptionDescriptor[];
  defaultOptionValue: string;
}
export interface ExecutableDescriptor {
  code: string;
  label: string;
  icon?: string;
  category: string;
  entriesDescription?: Record<string, DataDescriptor>;
  generatedDataTypes?: unknown;
  [key: string]: unknown;
}

export interface WorkflowCatalog {
  executables: ExecutableDescriptor[];
  executablesByCode: Record<string, ExecutableDescriptor>;
  notifierCodes: string[];
  validationCodes: string[];
}

export interface EdgeData {
  code?: string;
  sourceNode: string;
  executeConditions?: {
    andConditions: { code: string; parameters: Record<string, unknown> }[];
    orConditions: { code: string; parameters: Record<string, unknown> }[];
  };
}
export interface NodeData {
  code: string;
  executable: string;
  entryBindings: Record<string, unknown>;
  edges: EdgeData[];
}
export interface WorkflowData {
  platformId?: string;
  code: string;
  nodes: NodeData[];
  status?: number;
  statusInfo?: string | null;
  notifiers?: string[];
}

export interface ValidationIssue {
  level: 'error' | 'warning';
  path: string;
  message: string;
}
export interface ValidationResult {
  valid: boolean;
  issues: ValidationIssue[];
}

export interface PingResult {
  ok: boolean;
  executableCount?: number;
  error?: string;
}
