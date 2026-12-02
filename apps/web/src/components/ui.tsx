import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { api } from '../api';

export function Card({ title, children, actions }: { title: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <section className="card">
      <header className="card-header">
        <h2>{title}</h2>
        {actions}
      </header>
      {children}
    </section>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}

const TONOS: Record<string, string> = {
  APROBADO: 'ok', ACTIVA: 'ok', ACTIVO: 'ok', DESEMBOLSADO: 'ok', PAGADO: 'ok', UP: 'ok', BAJO: 'ok', ENTREGADO: 'ok', CERRADA: 'muted',
  PENDIENTE: 'warn', SOLICITADO: 'warn', MEDIO: 'warn', REDIMIDO: 'muted', ABIERTA: 'warn',
  RECHAZADO: 'bad', BLOQUEADA: 'bad', ALTO: 'bad', DOWN: 'bad', FALLIDO: 'bad',
};

export function Badge({ value }: { value: string | undefined }) {
  return <span className={`badge ${TONOS[value ?? ''] ?? ''}`}>{value ?? '—'}</span>;
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="stat">
      <span className="stat-label">{label}</span>
      <strong className="stat-value">{value}</strong>
      {hint && <span className="stat-hint">{hint}</span>}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="empty">{children}</p>;
}

/** Carga datos de un endpoint GET y permite recargarlos. */
export function useApi<T>(path: string | null, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const reload = useCallback(async () => {
    if (!path) return;
    setLoading(true);
    try {
      setData(await api.get<T>(path));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, ...deps]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { data, error, loading, reload };
}

/** Ejecuta una acción mostrando éxito / error en un banner. */
export function useAction() {
  const [msg, setMsg] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const run = useCallback(async <T,>(fn: () => Promise<T>, exito?: string | ((r: T) => string)): Promise<T | undefined> => {
    setBusy(true);
    setMsg(null);
    try {
      const r = await fn();
      if (exito) setMsg({ tipo: 'ok', texto: typeof exito === 'function' ? exito(r) : exito });
      return r;
    } catch (e) {
      setMsg({ tipo: 'error', texto: (e as Error).message });
      return undefined;
    } finally {
      setBusy(false);
    }
  }, []);

  const banner = msg ? <div className={`banner ${msg.tipo}`}>{msg.texto}</div> : null;
  return { run, busy, banner };
}
