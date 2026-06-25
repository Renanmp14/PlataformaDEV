import type { MaestroClient } from '../maestro/MaestroClient.js';
import type { ExecutableDescriptor } from '../types/catalog.js';
import type { WorkflowData } from '../types/workflow.js';
import type { Adapter, ValidationIssue, ValidationResult } from './Adapter.js';

export interface WorkflowCatalog {
  executables: ExecutableDescriptor[];
  executablesByCode: Map<string, ExecutableDescriptor>;
  notifierCodes: Set<string>;
  validationCodes: Set<string>;
}

/**
 * Adapter do primeiro tipo de artefato: Workflow.
 *
 * A validacao local cobre as regras estruturais do contrato WorkflowData:
 *  - todo no referencia um Executable que existe no catalogo;
 *  - toda aresta aponta para um SourceNode que existe;
 *  - todo binding obrigatorio (nullable=false) esta preenchido;
 *  - bindings/notifiers/conditions desconhecidos viram avisos.
 */
export class WorkflowAdapter implements Adapter<WorkflowData, WorkflowCatalog> {
  readonly kind = 'workflow';
  readonly label = 'Workflows';

  async fetchCatalog(client: MaestroClient): Promise<WorkflowCatalog> {
    const [executables, notifiers, validations] = await Promise.all([
      client.getExecutables(),
      client.getNotifiers().catch(() => []),
      client.getValidations().catch(() => []),
    ]);
    return {
      executables,
      executablesByCode: new Map(executables.map((e) => [e.code, e])),
      notifierCodes: new Set(notifiers.map((n) => n.code)),
      validationCodes: new Set(validations.map((v) => v.code)),
    };
  }

  async list(client: MaestroClient): Promise<WorkflowData[]> {
    return client.getWorkflows();
  }

  validate(wf: WorkflowData, catalog: WorkflowCatalog): ValidationResult {
    const issues: ValidationIssue[] = [];

    if (!wf.code || !wf.code.trim()) {
      issues.push({ level: 'error', path: 'code', message: 'Workflow sem "code".' });
    }
    if (!Array.isArray(wf.nodes) || wf.nodes.length === 0) {
      issues.push({ level: 'error', path: 'nodes', message: 'Workflow sem nos.' });
      return { valid: false, issues };
    }

    const nodeCodes = new Set(wf.nodes.map((n) => n.code));
    const seen = new Set<string>();

    for (const [i, node] of wf.nodes.entries()) {
      const at = `nodes[${i}]`;

      if (!node.code) {
        issues.push({ level: 'error', path: `${at}.code`, message: 'No sem "code".' });
      } else if (seen.has(node.code)) {
        issues.push({
          level: 'error',
          path: `${at}.code`,
          message: `Codigo de no duplicado: "${node.code}".`,
        });
      } else {
        seen.add(node.code);
      }

      const exec = catalog.executablesByCode.get(node.executable);
      if (!node.executable) {
        issues.push({ level: 'error', path: `${at}.executable`, message: 'No sem executavel.' });
      } else if (!exec) {
        issues.push({
          level: 'error',
          path: `${at}.executable`,
          message: `Executavel "${node.executable}" nao existe no catalogo do ambiente.`,
        });
      } else if (exec.entriesDescription) {
        // bindings obrigatorios e desconhecidos
        const bindings = node.entryBindings ?? {};
        for (const [key, desc] of Object.entries(exec.entriesDescription)) {
          const present = Object.prototype.hasOwnProperty.call(bindings, key);
          const value = (bindings as Record<string, unknown>)[key];
          const empty = !present || value === null || value === '' || value === undefined;
          if (!desc.nullable && empty) {
            issues.push({
              level: 'error',
              path: `${at}.entryBindings.${key}`,
              message: `Parametro obrigatorio "${key}" nao preenchido.`,
            });
          }
        }
        for (const key of Object.keys(bindings)) {
          if (!exec.entriesDescription[key]) {
            issues.push({
              level: 'warning',
              path: `${at}.entryBindings.${key}`,
              message: `Parametro "${key}" nao existe no executavel "${node.executable}".`,
            });
          }
        }
      }

      // arestas
      for (const [j, edge] of (node.edges ?? []).entries()) {
        if (!edge.sourceNode) {
          issues.push({
            level: 'error',
            path: `${at}.edges[${j}].sourceNode`,
            message: 'Aresta sem sourceNode.',
          });
        } else if (!nodeCodes.has(edge.sourceNode)) {
          issues.push({
            level: 'error',
            path: `${at}.edges[${j}].sourceNode`,
            message: `Aresta aponta para no inexistente: "${edge.sourceNode}".`,
          });
        }
        const conds = [
          ...(edge.executeConditions?.andConditions ?? []),
          ...(edge.executeConditions?.orConditions ?? []),
        ];
        for (const c of conds) {
          if (catalog.validationCodes.size > 0 && !catalog.validationCodes.has(c.code)) {
            issues.push({
              level: 'warning',
              path: `${at}.edges[${j}]`,
              message: `Condicao "${c.code}" nao existe no catalogo de validations.`,
            });
          }
        }
      }
    }

    for (const code of wf.notifiers ?? []) {
      if (catalog.notifierCodes.size > 0 && !catalog.notifierCodes.has(code)) {
        issues.push({
          level: 'warning',
          path: 'notifiers',
          message: `Notifier "${code}" nao existe no catalogo do ambiente.`,
        });
      }
    }

    return { valid: !issues.some((i) => i.level === 'error'), issues };
  }

  async publish(client: MaestroClient, wf: WorkflowData): Promise<void> {
    await client.publishWorkflows([wf]);
  }
}
