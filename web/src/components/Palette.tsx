import { useMemo, useState } from 'react';
import { Collapse, Empty, Input, Tag, Tooltip } from 'antd';
import type { ExecutableDescriptor, WorkflowCatalog } from '../types';

/** Paleta de blocos: lista os executaveis do catalogo agrupados por categoria. */
export default function Palette({
  catalog,
  onAdd,
}: {
  catalog: WorkflowCatalog | null;
  onAdd: (exec: ExecutableDescriptor) => void;
}) {
  const [search, setSearch] = useState('');

  const grouped = useMemo(() => {
    const execs = catalog?.executables ?? [];
    const filtered = search
      ? execs.filter(
          (e) =>
            e.code.toLowerCase().includes(search.toLowerCase()) ||
            String(e.label).toLowerCase().includes(search.toLowerCase()),
        )
      : execs;
    const map = new Map<string, ExecutableDescriptor[]>();
    for (const e of filtered) {
      const cat = e.category || 'others';
      if (!map.has(cat)) map.set(cat, []);
      map.get(cat)!.push(e);
    }
    return map;
  }, [catalog, search]);

  if (!catalog || catalog.executables.length === 0) {
    return (
      <div style={{ padding: 16 }}>
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description="Catalogo vazio. Conecte a um ambiente para carregar os blocos."
        />
      </div>
    );
  }

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <div style={{ padding: 8 }}>
        <Input.Search
          placeholder="Buscar bloco..."
          allowClear
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      <div style={{ flex: 1, overflow: 'auto' }}>
        <Collapse
          ghost
          defaultActiveKey={[...grouped.keys()]}
          items={[...grouped.entries()].map(([cat, execs]) => ({
            key: cat,
            label: (
              <span style={{ textTransform: 'capitalize', fontWeight: 600 }}>
                {cat} <Tag>{execs.length}</Tag>
              </span>
            ),
            children: (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {execs.map((e) => (
                  <Tooltip
                    key={e.code}
                    title={
                      e.entriesDescription
                        ? `${Object.keys(e.entriesDescription).length} parametros`
                        : 'Sem parametros'
                    }
                    placement="right"
                  >
                    <div
                      onClick={() => onAdd(e)}
                      style={{
                        padding: '6px 10px',
                        border: '1px solid #e8e8e8',
                        borderRadius: 6,
                        cursor: 'pointer',
                        background: '#fafafa',
                      }}
                    >
                      {e.code}
                    </div>
                  </Tooltip>
                ))}
              </div>
            ),
          }))}
        />
      </div>
    </div>
  );
}
