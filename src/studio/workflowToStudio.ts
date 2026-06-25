/**
 * Serializador "Opcao C": converte um WorkflowData (formato Maestro) na tripla
 * que o Studio guarda no banco — nodes / edges / workflow — com FIDELIDADE ao
 * formato do editor visual (AntV X6) do studio-app.
 *
 * Base (engenharia reversa de studio-app/.../flowchart/FlowchartContent.tsx
 * + amostras reais das tabelas workflowstudio/workflowdatastudio):
 *
 *  - nodes/edges = graph.toJSON() do X6 (posicao, size, shape, ports c/ UUID, attrs)
 *  - node.id  <-> edge.source/target.cell
 *  - node.label == workflow.node.code     node.name == executavel
 *  - shape por papel: Begin->circle-begin, type gateway->diamond,
 *    type comment->comment, sub-workflow->workflow-component, senao rect
 */
import { randomUUID } from 'node:crypto';
import type { WorkflowData, NodeData } from '../types/workflow.js';
import type { ExecutableDescriptor } from '../types/catalog.js';

export interface StudioTriple {
  /** JSON string para a coluna workflowdatastudio.nodes */
  nodes: string;
  /** JSON string para a coluna workflowdatastudio.edges */
  edges: string;
  /** JSON string para a coluna workflowdatastudio.workflow (formato Maestro) */
  workflow: string;
}

export interface SerializeOptions {
  /** Catalogo de executaveis (para type/icon por bloco). */
  catalog: Record<string, ExecutableDescriptor>;
  /** Posicoes por codigo de no (do editor). Sem isso, auto-layout em grade. */
  positions?: Record<string, { x: number; y: number }>;
  /**
   * Sub-workflows conhecidos por platformId/nome -> usado para detectar nos
   * do tipo workflow-component (quando o executavel referencia outro workflow).
   */
  subWorkflowNames?: Set<string>;
  /** 0 = Maestro, 1 = Consolidator. */
  type?: number;
}

// --- Constantes extraidas do studio-app -------------------------------------

const PORT_CIRCLE_ATTRS = {
  r: 4,
  magnet: true,
  stroke: '#8edaf3',
  strokeWidth: 1,
  fill: '#ffffff',
  style: { visibility: 'hidden' },
};

const RECT_BODY = {
  stroke: '#D7DCE4',
  strokeWidth: 2,
  fill: '#ECEFF4',
  rx: 6,
  ry: 6,
  magnet: false,
};

const SIZES: Record<string, { width: number; height: number }> = {
  'circle-begin-component': { width: 90, height: 90 },
  'rect-component': { width: 130, height: 90 },
  'diamond-component': { width: 130, height: 130 },
  'comment-component': { width: 130, height: 120 },
  'workflow-component': { width: 200, height: 90 },
};

type ShapeName =
  | 'circle-begin-component'
  | 'rect-component'
  | 'diamond-component'
  | 'comment-component'
  | 'workflow-component';

function shapeFor(
  node: NodeData,
  catalog: SerializeOptions['catalog'],
  subWorkflowNames?: Set<string>,
): ShapeName {
  if (node.executable === 'Begin') return 'circle-begin-component';
  if (subWorkflowNames?.has(node.executable)) return 'workflow-component';
  const type = catalog[node.executable]?.type as string | undefined;
  if (type === 'gateway') return 'diamond-component';
  if (type === 'comment') return 'comment-component';
  return 'rect-component';
}

function buildPorts() {
  const groups = ['top', 'right', 'bottom', 'left'] as const;
  const items = groups.map((g) => ({ id: randomUUID(), group: g }));
  const portByGroup: Record<string, string> = {};
  for (const it of items) portByGroup[it.group] = it.id;
  const groupDefs: Record<string, unknown> = {};
  for (const g of groups) groupDefs[g] = { position: g, attrs: { circle: PORT_CIRCLE_ATTRS } };
  return { ports: { groups: groupDefs, items }, portByGroup };
}

interface BuiltNode {
  id: string;
  shape: ShapeName;
  portByGroup: Record<string, string>;
  hasPorts: boolean;
}

/** Converte um WorkflowData na tripla nodes/edges/workflow do Studio. */
export function workflowToStudioTriple(wf: WorkflowData, opts: SerializeOptions): StudioTriple {
  const built = new Map<string, BuiltNode>();
  const x6Nodes: unknown[] = [];
  let zIndex = 1;

  // 1) nos
  wf.nodes.forEach((node, i) => {
    const shape = shapeFor(node, opts.catalog, opts.subWorkflowNames);
    const isBegin = shape === 'circle-begin-component';
    const id = isBegin ? 'Begin' : randomUUID();
    const { ports, portByGroup } = buildPorts();
    built.set(node.code, { id, shape, portByGroup, hasPorts: shape !== 'comment-component' });

    const pos = opts.positions?.[node.code] ?? {
      x: 100 + (i % 5) * 220,
      y: 100 + Math.floor(i / 5) * 160,
    };
    const size = SIZES[shape];
    const exec = opts.catalog[node.executable];

    const base: Record<string, unknown> = {
      position: pos,
      size,
      view: 'react-shape-view',
      shape,
      id,
      name: node.executable,
      label: node.code,
      title: node.code,
      zIndex: zIndex++,
    };

    // attrs/cores/icones por shape (fiel ao startDrag do studio-app)
    if (shape === 'rect-component' || shape === 'circle-begin-component') {
      base.attrs = { body: { ...RECT_BODY } };
    }
    if (shape !== 'circle-begin-component') {
      base.color =
        shape === 'diamond-component'
          ? 'warning'
          : shape === 'comment-component'
            ? 'lightPink'
            : 'colorPrimary';
      base.textCutting = 'no';
      base.icon = shape === 'workflow-component' ? 'TbArrowGuid' : (exec?.icon ?? 'TbCode');
    }
    // comment-component nao tem ports (confirmado nas amostras)
    if (shape !== 'comment-component') {
      base.ports = ports;
    } else {
      base.defaultSize = SIZES['comment-component'];
    }

    x6Nodes.push(base);
  });

  // 2) arestas (a partir dos edges de cada no: sourceNode -> no atual)
  const x6Edges: unknown[] = [];
  for (const node of wf.nodes) {
    const target = built.get(node.code)!;
    for (const edge of node.edges ?? []) {
      const source = built.get(edge.sourceNode);
      if (!source) continue;
      // X6 aceita endpoint sem porta (visto nas amostras). So referencia porta
      // quando o no realmente tem portas (comment nao tem).
      const sourceEndpoint = source.hasPorts
        ? { cell: source.id, port: source.portByGroup.right }
        : { cell: source.id };
      const targetEndpoint = target.hasPorts
        ? { cell: target.id, port: target.portByGroup.left }
        : { cell: target.id };
      x6Edges.push({
        shape: 'edge',
        attrs: { line: { stroke: '#0E6EA7', strokeDasharray: '', strokeDashoffset: '' } },
        id: randomUUID(),
        zIndex: 0,
        source: sourceEndpoint,
        target: targetEndpoint,
      });
    }
  }

  // 3) workflow (formato Maestro) com type por executavel
  const workflowNodes = wf.nodes.map((node) => {
    const shape = built.get(node.code)!.shape;
    if (shape === 'workflow-component') {
      return {
        code: node.code,
        executable: node.executable,
        edges: node.edges ?? [],
        entryBindings: node.entryBindings ?? {},
      };
    }
    return {
      code: node.code,
      executable: node.executable,
      edges: node.edges ?? [],
      entryBindings: node.entryBindings ?? {},
      type: opts.catalog[node.executable]?.type ?? 'activity',
    };
  });

  const workflowJson = {
    code: wf.code,
    status: 0,
    statusInfo: null,
    nodes: workflowNodes,
    notifiers: wf.notifiers ?? [],
    breakNodes: [],
    type: opts.type ?? 0,
  };

  return {
    nodes: JSON.stringify(x6Nodes),
    edges: JSON.stringify(x6Edges),
    workflow: JSON.stringify(workflowJson),
  };
}
