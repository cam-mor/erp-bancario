import { env } from '@erp/shared';

export type Rol =
  | 'CLIENTE'
  | 'ASESOR'
  | 'CAJERO'
  | 'ANALISTA_CREDITO'
  | 'GERENTE'
  | 'DIRECTOR_FINANCIERO'
  | 'OFICIAL_RIESGOS'
  | 'AUDITOR'
  | 'ADMIN_TI';

export interface Ruta {
  prefijo: string;
  servicio: string;
  destino: string;
  /** Roles autorizados para operaciones de escritura (POST/PATCH/PUT/DELETE). */
  escritura: Rol[];
  /** Roles autorizados para lectura (GET). Vacío = todos los roles autenticados. */
  lectura?: Rol[];
}

export const SERVICIOS = {
  clientes: env('CLIENTES_URL', 'http://localhost:3001'),
  captacion: env('CAPTACION_URL', 'http://localhost:3002'),
  colocacion: env('COLOCACION_URL', 'http://localhost:3003'),
  riesgos: env('RIESGOS_URL', 'http://localhost:3004'),
  contabilidad: env('CONTABILIDAD_URL', 'http://localhost:3005'),
  auditoria: env('AUDITORIA_URL', 'http://localhost:3006'),
  'event-broker': env('BROKER_URL', 'http://localhost:3010'),
};

/**
 * Tabla de enrutamiento y autorización (RBAC) por dominio. Las rutas
 * internas de los servicios (/internal, /events) no se exponen.
 */
export const RUTAS: Ruta[] = [
  { prefijo: '/api/clientes', servicio: 'clientes', destino: SERVICIOS.clientes, escritura: ['ASESOR', 'GERENTE', 'ADMIN_TI'] },
  {
    prefijo: '/api/cuentas',
    servicio: 'captacion',
    destino: SERVICIOS.captacion,
    escritura: ['CLIENTE', 'ASESOR', 'CAJERO', 'GERENTE', 'ADMIN_TI'],
  },
  { prefijo: '/api/cdts', servicio: 'captacion', destino: SERVICIOS.captacion, escritura: ['CLIENTE', 'ASESOR', 'GERENTE'] },
  {
    prefijo: '/api/creditos',
    servicio: 'colocacion',
    destino: SERVICIOS.colocacion,
    escritura: ['CLIENTE', 'ASESOR', 'ANALISTA_CREDITO', 'CAJERO', 'GERENTE'],
  },
  {
    prefijo: '/api/riesgos',
    servicio: 'riesgos',
    destino: SERVICIOS.riesgos,
    escritura: ['OFICIAL_RIESGOS', 'GERENTE'],
    lectura: ['OFICIAL_RIESGOS', 'GERENTE', 'AUDITOR', 'ANALISTA_CREDITO', 'ADMIN_TI'],
  },
  {
    prefijo: '/api/contabilidad',
    servicio: 'contabilidad',
    destino: SERVICIOS.contabilidad,
    escritura: [],
    lectura: ['DIRECTOR_FINANCIERO', 'GERENTE', 'AUDITOR', 'ADMIN_TI'],
  },
  {
    prefijo: '/api/auditoria',
    servicio: 'auditoria',
    destino: SERVICIOS.auditoria,
    escritura: [],
    lectura: ['AUDITOR', 'GERENTE', 'ADMIN_TI'],
  },
  {
    prefijo: '/api/eventos',
    servicio: 'event-broker',
    destino: SERVICIOS['event-broker'],
    escritura: [],
    lectura: ['ADMIN_TI', 'AUDITOR', 'GERENTE'],
  },
];

export function resolverRuta(path: string): Ruta | undefined {
  return RUTAS.find((r) => path === r.prefijo || path.startsWith(`${r.prefijo}/`) || path.startsWith(`${r.prefijo}?`));
}

export function autorizado(ruta: Ruta, metodo: string, rol: string): boolean {
  if (metodo === 'GET' || metodo === 'HEAD') return !ruta.lectura || ruta.lectura.includes(rol as Rol);
  return ruta.escritura.includes(rol as Rol);
}
