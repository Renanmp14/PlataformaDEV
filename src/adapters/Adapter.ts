import type { MaestroClient } from '../maestro/MaestroClient.js';

/**
 * Resultado de validacao local de um artefato.
 */
export interface ValidationIssue {
  level: 'error' | 'warning';
  path: string;
  message: string;
}

export interface ValidationResult {
  valid: boolean;
  issues: ValidationIssue[];
}

/**
 * Contrato que TODO tipo de artefato de desenvolvimento implementa.
 *
 * Hoje: Workflow. Amanha: Executable, Notifier, Validation, Sistema/Telas (Studio)...
 * A casca (config, ambientes, UI, diff) e a mesma; cada adapter so ensina como
 * BUSCAR o catalogo, LISTAR itens, VALIDAR o formato e PUBLICAR.
 */
export interface Adapter<TArtifact, TCatalog = unknown> {
  /** Identificador do tipo (ex.: "workflow"). */
  readonly kind: string;
  /** Rotulo amigavel (ex.: "Workflows"). */
  readonly label: string;

  /** Busca o catalogo necessario para montar a paleta/editor. */
  fetchCatalog(client: MaestroClient): Promise<TCatalog>;

  /** Lista os artefatos ja existentes no ambiente (para editar). */
  list(client: MaestroClient): Promise<TArtifact[]>;

  /** Valida um artefato localmente, usando o catalogo como referencia. */
  validate(artifact: TArtifact, catalog: TCatalog): ValidationResult;

  /** Publica o artefato no ambiente. */
  publish(client: MaestroClient, artifact: TArtifact): Promise<void>;
}
