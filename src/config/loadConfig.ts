import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import {
  environmentsFileSchema,
  type EnvironmentConfig,
  type EnvironmentsFile,
} from './env.schema.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

/** Caminho do arquivo de configuracao real (com segredos). */
export const CONFIG_PATH = resolve(__dirname, '../../config/environments.json');
export const EXAMPLE_PATH = resolve(__dirname, '../../config/environments.example.json');

export class ConfigError extends Error {}

let cache: EnvironmentsFile | null = null;

/** Le e valida o arquivo `config/environments.json`. */
export function loadConfig(force = false): EnvironmentsFile {
  if (cache && !force) return cache;

  if (!existsSync(CONFIG_PATH)) {
    throw new ConfigError(
      `Arquivo de configuracao nao encontrado: ${CONFIG_PATH}\n` +
        `Copie 'config/environments.example.json' para 'config/environments.json' e preencha os valores.`,
    );
  }

  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(CONFIG_PATH, 'utf-8'));
  } catch (e) {
    throw new ConfigError(`JSON invalido em ${CONFIG_PATH}: ${(e as Error).message}`);
  }

  const parsed = environmentsFileSchema.safeParse(raw);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `  - ${i.path.join('.') || '(raiz)'}: ${i.message}`)
      .join('\n');
    throw new ConfigError(`Configuracao invalida em ${CONFIG_PATH}:\n${issues}`);
  }

  const data = parsed.data;
  if (!data.environments[data.activeEnvironment]) {
    throw new ConfigError(
      `activeEnvironment="${data.activeEnvironment}" nao existe em 'environments'. ` +
        `Disponiveis: ${Object.keys(data.environments).join(', ')}`,
    );
  }

  cache = data;
  return data;
}

/** Lista os nomes dos ambientes configurados. */
export function listEnvironments(): string[] {
  return Object.keys(loadConfig().environments);
}

/** Retorna a config de um ambiente (ou o ativo, se nome omitido). */
export function getEnvironment(name?: string): { name: string; config: EnvironmentConfig } {
  const file = loadConfig();
  const envName = name ?? file.activeEnvironment;
  const config = file.environments[envName];
  if (!config) {
    throw new ConfigError(
      `Ambiente "${envName}" nao encontrado. Disponiveis: ${listEnvironments().join(', ')}`,
    );
  }
  return { name: envName, config };
}

/** Le a config completa SEM mascarar (uso interno / edicao na UI local). */
export function readRawConfig(): EnvironmentsFile {
  return loadConfig(true);
}

/** Valida e grava a config em disco, atualizando o cache. */
export function saveConfig(data: unknown): EnvironmentsFile {
  const parsed = environmentsFileSchema.safeParse(data);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `${i.path.join('.') || '(raiz)'}: ${i.message}`)
      .join('; ');
    throw new ConfigError(`Configuracao invalida: ${issues}`);
  }
  if (!parsed.data.environments[parsed.data.activeEnvironment]) {
    throw new ConfigError(
      `activeEnvironment="${parsed.data.activeEnvironment}" nao existe em 'environments'.`,
    );
  }
  const withSchema = { $schema: './environments.schema.json', ...parsed.data };
  writeFileSync(CONFIG_PATH, JSON.stringify(withSchema, null, 2) + '\n', 'utf-8');
  cache = parsed.data;
  return parsed.data;
}

/** Mascara segredos para exibir a config com seguranca. */
export function redactEnvironment(config: EnvironmentConfig): EnvironmentConfig {
  const mask = (v: string) => (v ? '••••••' + v.slice(-2) : '');
  return {
    ...config,
    auth: {
      ...config.auth,
      token: mask(config.auth.token),
      serviceToken: mask(config.auth.serviceToken),
    },
    database: config.database
      ? { ...config.database, password: mask(config.database.password) }
      : undefined,
  };
}
