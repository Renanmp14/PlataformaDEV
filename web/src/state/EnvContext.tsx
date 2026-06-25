import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Api } from '../api/client';
import type { EnvironmentsFile } from '../types';

interface EnvState {
  config: EnvironmentsFile | null;
  loading: boolean;
  /** Ambiente atualmente selecionado na UI. */
  selectedEnv: string;
  setSelectedEnv: (env: string) => void;
  reload: () => Promise<void>;
  /** True se o ambiente informado (ou o selecionado) for marcado como producao. */
  isProduction: (env?: string) => boolean;
}

const Ctx = createContext<EnvState | null>(null);

export function EnvProvider({ children }: { children: ReactNode }) {
  const [config, setConfig] = useState<EnvironmentsFile | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedEnv, setSelectedEnv] = useState<string>('');

  async function reload() {
    setLoading(true);
    try {
      const c = await Api.getConfig();
      setConfig(c);
      setSelectedEnv((prev) => prev || c.activeEnvironment);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void reload();
  }, []);

  function isProduction(env?: string): boolean {
    const key = env ?? selectedEnv;
    return Boolean(config?.environments[key]?.isProduction);
  }

  return (
    <Ctx.Provider
      value={{ config, loading, selectedEnv, setSelectedEnv, reload, isProduction }}
    >
      {children}
    </Ctx.Provider>
  );
}

export function useEnv(): EnvState {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useEnv deve ser usado dentro de <EnvProvider>');
  return ctx;
}
