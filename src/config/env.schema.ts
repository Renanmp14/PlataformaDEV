import { z } from 'zod';

/**
 * Schema de validacao do arquivo `config/environments.json`.
 * Aqui voce aponta TUDO que e proprio de cada ambiente:
 * rota do Maestro, autenticacao (token / service token) e banco.
 */

export const maestroConfigSchema = z.object({
  /** URL base do Maestro WebAPI (ex.: http://localhost:5290). Sem barra no final. */
  baseUrl: z.string().url(),
  /** Versao da API usada nas rotas (ex.: "1.0"). */
  apiVersion: z.string().default('1.0'),
  /**
   * Aceitar certificado TLS nao confiavel (auto-assinado ou por IP).
   * Necessario quando o Maestro responde HTTPS num IP sem cert valido.
   */
  insecureTLS: z.boolean().optional().default(false),
});

export const authConfigSchema = z.object({
  /**
   * Como autenticar:
   *  - "token": usa um Bearer token direto (campo `token`).
   *  - "serviceToken": troca o `serviceToken` por um Bearer no `authApiUrl`
   *    (mesma estrategia do studio-replication: AuthClient.exchangeServiceToken).
   *  - "none": sem auth (ambiente local aberto).
   */
  mode: z.enum(['token', 'serviceToken', 'none']).default('token'),
  token: z.string().optional().default(''),
  authApiUrl: z.string().optional().default(''),
  serviceToken: z.string().optional().default(''),
});

export const databaseConfigSchema = z.object({
  dialect: z.enum(['mssql', 'postgres', 'mysql', 'sqlite']).default('mssql'),
  host: z.string().default(''),
  port: z.number().int().positive().default(1433),
  database: z.string().default(''),
  username: z.string().default(''),
  password: z.string().default(''),
});

export const environmentSchema = z.object({
  label: z.string(),
  description: z.string().optional().default(''),
  /**
   * Marca o ambiente como producao -> publicar exige confirmacao reforcada.
   * Substitui a antiga deteccao pelo nome "prod". Opcional, default false.
   */
  isProduction: z.boolean().optional().default(false),
  maestro: maestroConfigSchema,
  auth: authConfigSchema,
  /** Opcional: usado por adapters que precisam falar direto com o banco. */
  database: databaseConfigSchema.optional(),
});

export const environmentsFileSchema = z.object({
  activeEnvironment: z.string(),
  environments: z.record(z.string(), environmentSchema),
});

export type MaestroConfig = z.infer<typeof maestroConfigSchema>;
export type AuthConfig = z.infer<typeof authConfigSchema>;
export type DatabaseConfig = z.infer<typeof databaseConfigSchema>;
export type EnvironmentConfig = z.infer<typeof environmentSchema>;
export type EnvironmentsFile = z.infer<typeof environmentsFileSchema>;
