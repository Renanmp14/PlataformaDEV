/**
 * Tipos do catalogo de blocos exposto pelo Maestro.
 *
 * Espelham os modelos C#:
 *  - SKA.Processor.CodeAPI/DataDescriptor.cs  (DataDescriptor / TypeDescriptor / OptionDescriptor)
 *  - SKA.Processor.CodeAPI/ExecutableCategory.cs
 *  - Cada Processor.Executable.* declara EntriesDescription no construtor (ex.: Calc.cs)
 *
 * Estes tipos sao a base para o editor GERAR FORMULARIOS automaticamente por no.
 */

export type ExecutableCategory =
  | 'process'
  | 'operation'
  | 'script'
  | 'entityManagement'
  | 'digitalTwin'
  | 'cycles'
  | 'features'
  | 'integrations'
  | 'decision'
  | 'execution'
  | 'documentation'
  | 'hierarchy'
  | 'others';

export interface TypeDescriptor {
  name: string;
  example?: string | null;
}

export interface OptionDescriptor {
  label: string;
  value: string;
}

/** Descreve um parametro de entrada (ou saida) de um executavel. */
export interface DataDescriptor {
  /** Codigo do campo, em MAIUSCULAS (ex.: "URL", "OPERATION"). */
  code: string;
  description: string;
  type: TypeDescriptor;
  icon?: string | null;
  nullable: boolean;
  /** Quando preenchido, o editor renderiza um dropdown. */
  options: OptionDescriptor[];
  defaultOptionValue: string;
}

/** Um executavel = um bloco arrastavel na paleta. */
export interface ExecutableDescriptor {
  code: string;
  label: string;
  icon?: string;
  category: ExecutableCategory | string;
  /** Parametros de entrada (chaveado por code MAIUSCULO). */
  entriesDescription?: Record<string, DataDescriptor>;
  /** Tipos de dados gerados (saidas) do bloco. */
  generatedDataTypes?: unknown;
  [key: string]: unknown;
}

export interface NotifierDescriptor {
  code: string;
  label?: string;
  [key: string]: unknown;
}

export interface ValidationDescriptor {
  code: string;
  label?: string;
  [key: string]: unknown;
}
