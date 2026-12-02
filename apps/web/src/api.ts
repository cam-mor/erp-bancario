export interface Usuario {
  actor: string;
  nombre: string;
  rol: string;
}

/** Usuarios de demostración, uno por actor del caso de uso. */
export const USUARIOS: Usuario[] = [
  { actor: 'asesor.bogota', nombre: 'Asesor comercial', rol: 'ASESOR' },
  { actor: 'cajero.medellin', nombre: 'Cajero / Operador', rol: 'CAJERO' },
  { actor: 'analista.credito', nombre: 'Analista de crédito', rol: 'ANALISTA_CREDITO' },
  { actor: 'gerente.oficina', nombre: 'Gerente de oficina', rol: 'GERENTE' },
  { actor: 'director.financiero', nombre: 'Director financiero', rol: 'DIRECTOR_FINANCIERO' },
  { actor: 'oficial.riesgos', nombre: 'Oficial de riesgos', rol: 'OFICIAL_RIESGOS' },
  { actor: 'auditor.interno', nombre: 'Auditor interno', rol: 'AUDITOR' },
  { actor: 'admin.ti', nombre: 'Administrador de TI', rol: 'ADMIN_TI' },
];

let usuarioActual: Usuario = USUARIOS[3]!;

export function setUsuario(u: Usuario): void {
  usuarioActual = u;
}

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
  }
}

/** Modo demo (GitHub Pages): el backend corre dentro del navegador. */
export const MODO_DEMO = import.meta.env.VITE_DEMO === 'true';

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  // Condición literal para que Vite elimine el backend demo del build normal.
  if (import.meta.env.VITE_DEMO === 'true') {
    const { demoRequest } = await import('./demo/backend');
    const r = await demoRequest(method, path, body, { role: usuarioActual.rol, actor: usuarioActual.actor });
    const data = r.data as { error?: { message?: string } } | undefined;
    if (r.status >= 400) throw new ApiError(data?.error?.message ?? `Error ${r.status}`, r.status);
    return r.data as T;
  }
  const res = await fetch(`/api${path}`, {
    method,
    headers: {
      'content-type': 'application/json',
      'x-actor': usuarioActual.actor,
      'x-role': usuarioActual.rol,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : undefined;
  if (!res.ok) throw new ApiError(data?.error?.message ?? `Error ${res.status}`, res.status);
  return data as T;
}

export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, body ?? {}),
  patch: <T>(path: string, body: unknown) => request<T>('PATCH', path, body),
};

export const cop = (n: number | undefined) =>
  new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(n ?? 0);

export const pct = (n: number | undefined) => `${((n ?? 0) * 100).toFixed(2)}%`;

export const fecha = (iso: string | undefined) => (iso ? new Date(iso).toLocaleString('es-CO') : '—');
