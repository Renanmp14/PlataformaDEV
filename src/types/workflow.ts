/**
 * Tipos que espelham o contrato `WorkflowData` do Maestro
 * (Orchestra/Maestro/SKA.Processor.CodeAPI/WorkflowData.cs).
 *
 * Este e o formato canonico que o `PUT /api/v{version}/Workflow/Workflow`
 * recebe e que o editor (visual + codigo) le e escreve.
 */

export interface ConditionData {
  /** Codigo da validacao/condicao (vem do catalogo /AllValidations). */
  code: string;
  parameters: Record<string, unknown>;
}

export interface ExecuteConditionData {
  andConditions: ConditionData[];
  orConditions: ConditionData[];
}

export interface EdgeData {
  code?: string;
  /** Codigo do no de origem da aresta. */
  sourceNode: string;
  executeConditions?: ExecuteConditionData;
}

export interface NodeData {
  /** Identificador do no dentro do workflow. */
  code: string;
  /** Codigo do executavel que este no usa (vem do catalogo /AllExecutables). */
  executable: string;
  /** Parametros de entrada do no (chaveado em MAIUSCULAS, como o Maestro espera). */
  entryBindings: Record<string, unknown>;
  /** Arestas que chegam neste no (ligacoes). */
  edges: EdgeData[];
}

export interface WorkflowData {
  /** Identificador estavel no Maestro. Se omitido, o Maestro gera a partir do Code. */
  platformId?: string;
  /** Codigo (nome) do workflow. */
  code: string;
  nodes: NodeData[];
  /** Status (0 = nao iniciado). O editor normalmente envia 0. */
  status?: number;
  statusInfo?: string | null;
  /** Notifiers usados pelo workflow (codigos vindos de /AllNotifiers). */
  notifiers?: string[];
}
