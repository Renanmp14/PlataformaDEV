import type { Adapter } from './Adapter.js';
import { WorkflowAdapter } from './WorkflowAdapter.js';

/**
 * Registro central de adapters. Para habilitar um novo "lugar de desenvolvimento"
 * (Executable, Notifier, Validation, Sistema/Telas...), basta criar a classe
 * e registra-la aqui.
 */
const adapters: Adapter<any, any>[] = [new WorkflowAdapter()];

export function getAdapters(): Adapter<any, any>[] {
  return adapters;
}

export function getAdapter(kind: string): Adapter<any, any> {
  const found = adapters.find((a) => a.kind === kind);
  if (!found) throw new Error(`Adapter desconhecido: "${kind}".`);
  return found;
}
