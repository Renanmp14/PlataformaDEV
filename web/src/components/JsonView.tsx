import { useEffect, useRef, useState } from 'react';
import Editor from '@monaco-editor/react';
import { Alert } from 'antd';
import type { WorkflowData } from '../types';

/**
 * Visao de codigo (Monaco). O JSON e a fonte da verdade do workflow.
 * Ao editar um JSON valido, propaga via onChange. Erros de parse ficam visiveis
 * sem quebrar o estado.
 */
export default function JsonView({
  workflow,
  onChange,
}: {
  workflow: WorkflowData;
  onChange: (wf: WorkflowData) => void;
}) {
  const [text, setText] = useState(() => JSON.stringify(workflow, null, 2));
  const [error, setError] = useState<string | null>(null);
  const lastEmitted = useRef(text);

  // sincroniza quando o workflow muda por fora (grafo/form), evitando sobrescrever digitacao
  useEffect(() => {
    const incoming = JSON.stringify(workflow, null, 2);
    if (incoming !== lastEmitted.current) {
      setText(incoming);
      lastEmitted.current = incoming;
      setError(null);
    }
  }, [workflow]);

  function handleChange(value?: string) {
    const v = value ?? '';
    setText(v);
    try {
      const parsed = JSON.parse(v) as WorkflowData;
      setError(null);
      lastEmitted.current = JSON.stringify(parsed, null, 2);
      onChange(parsed);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      {error && (
        <Alert type="error" banner message={`JSON invalido: ${error}`} />
      )}
      <div style={{ flex: 1 }}>
        <Editor
          height="100%"
          defaultLanguage="json"
          value={text}
          onChange={handleChange}
          options={{
            minimap: { enabled: false },
            fontSize: 13,
            scrollBeyondLastLine: false,
            tabSize: 2,
          }}
        />
      </div>
    </div>
  );
}
