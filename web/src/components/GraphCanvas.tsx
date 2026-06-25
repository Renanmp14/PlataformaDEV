import { useEffect, useRef } from 'react';
import { Graph } from '@antv/x6';
import type { WorkflowData } from '../types';

/**
 * Canvas visual (AntV X6) que projeta o WorkflowData (fonte da verdade).
 * - Renderiza nos e arestas a partir do workflow.
 * - Criar aresta (arrastando entre portas) adiciona um edge ao no destino.
 * - Selecionar no chama onSelectNode. Delete remove o no selecionado.
 *
 * Posicoes ficam em memoria (o WorkflowData nao carrega x/y).
 */
export default function GraphCanvas({
  workflow,
  selectedNode,
  onSelectNode,
  onChange,
  onPositionsChange,
  initialPositions,
}: {
  workflow: WorkflowData;
  selectedNode: string | null;
  onSelectNode: (code: string | null) => void;
  onChange: (wf: WorkflowData) => void;
  onPositionsChange?: (positions: Record<string, { x: number; y: number }>) => void;
  initialPositions?: Record<string, { x: number; y: number }>;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const graphRef = useRef<Graph | null>(null);
  const posRef = useRef<Map<string, { x: number; y: number }>>(
    new Map(Object.entries(initialPositions ?? {})),
  );
  const wfRef = useRef(workflow);
  wfRef.current = workflow;

  const emitPositions = () => {
    if (onPositionsChange) onPositionsChange(Object.fromEntries(posRef.current));
  };

  // estrutura: muda quando nos/arestas mudam (nao quando so bindings mudam)
  const signature = JSON.stringify(
    workflow.nodes.map((n) => ({
      c: n.code,
      e: n.executable,
      d: (n.edges ?? []).map((x) => x.sourceNode),
    })),
  );

  // cria o grafo uma vez
  useEffect(() => {
    if (!containerRef.current) return;
    const graph = new Graph({
      container: containerRef.current,
      autoResize: true,
      background: { color: '#f7f8fa' },
      grid: { visible: true, size: 10 },
      panning: true,
      mousewheel: { enabled: true, modifiers: ['ctrl', 'meta'] },
      connecting: {
        router: 'manhattan',
        connector: { name: 'rounded' },
        allowBlank: false,
        allowLoop: false,
        allowMulti: false,
        snap: { radius: 20 },
      },
    });
    graphRef.current = graph;

    graph.on('node:click', ({ node }) => onSelectNode(node.id));
    graph.on('blank:click', () => onSelectNode(null));
    graph.on('node:moved', ({ node }) => {
      const p = node.getPosition();
      posRef.current.set(node.id, p);
      emitPositions();
    });

    graph.on('edge:connected', ({ edge }) => {
      const source = edge.getSourceCellId();
      const target = edge.getTargetCellId();
      if (!source || !target || source === target) return;
      const wf = structuredClone(wfRef.current);
      const targetNode = wf.nodes.find((n) => n.code === target);
      if (!targetNode) return;
      targetNode.edges = targetNode.edges ?? [];
      if (!targetNode.edges.some((e) => e.sourceNode === source)) {
        targetNode.edges.push({ sourceNode: source });
        onChange(wf);
      }
    });

    return () => {
      graph.dispose();
      graphRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // reconstroi quando a estrutura muda
  useEffect(() => {
    const graph = graphRef.current;
    if (!graph) return;
    graph.clearCells();

    const nodes = wfRef.current.nodes;
    nodes.forEach((n, i) => {
      const pos =
        posRef.current.get(n.code) ?? { x: 80 + (i % 4) * 220, y: 60 + Math.floor(i / 4) * 130 };
      posRef.current.set(n.code, pos);
      graph.addNode({
        id: n.code,
        x: pos.x,
        y: pos.y,
        width: 170,
        height: 64,
        shape: 'rect',
        attrs: {
          body: {
            rx: 8,
            ry: 8,
            fill: '#ffffff',
            stroke: '#1668dc',
            strokeWidth: 1.5,
          },
          label: {
            text: `${n.code}\n(${n.executable})`,
            fill: '#333',
            fontSize: 12,
            textWrap: { width: 150, height: 50, ellipsis: true },
          },
        },
        ports: {
          groups: {
            in: { position: 'top', attrs: { circle: { r: 5, magnet: true, fill: '#1668dc' } } },
            out: { position: 'bottom', attrs: { circle: { r: 5, magnet: true, fill: '#52c41a' } } },
          },
          items: [
            { id: `${n.code}-in`, group: 'in' },
            { id: `${n.code}-out`, group: 'out' },
          ],
        },
      });
    });

    emitPositions();

    nodes.forEach((n) => {
      (n.edges ?? []).forEach((e) => {
        if (nodes.some((x) => x.code === e.sourceNode)) {
          graph.addEdge({
            source: { cell: e.sourceNode, port: `${e.sourceNode}-out` },
            target: { cell: n.code, port: `${n.code}-in` },
            attrs: {
              line: { stroke: '#8c8c8c', strokeWidth: 1.5, targetMarker: { name: 'block' } },
            },
          });
        }
      });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  // destaca o no selecionado
  useEffect(() => {
    const graph = graphRef.current;
    if (!graph) return;
    graph.getNodes().forEach((node) => {
      node.attr('body/stroke', node.id === selectedNode ? '#fa8c16' : '#1668dc');
      node.attr('body/strokeWidth', node.id === selectedNode ? 2.5 : 1.5);
    });
  }, [selectedNode, signature]);

  return <div ref={containerRef} style={{ width: '100%', height: '100%' }} />;
}
