import { BusinessRuleError, ValidationError, guard } from '@erp/shared';

export const CIUDADES = ['Bogotá', 'Medellín', 'Cali', 'Barranquilla', 'Bucaramanga'] as const;
export type Ciudad = (typeof CIUDADES)[number];

export const TIPOS_CLIENTE = ['PERSONA', 'EMPRESA'] as const;
export type TipoCliente = (typeof TIPOS_CLIENTE)[number];

export const TIPOS_DOCUMENTO = ['CC', 'CE', 'PASAPORTE', 'NIT'] as const;
export type TipoDocumento = (typeof TIPOS_DOCUMENTO)[number];

export type EstadoKyc = 'PENDIENTE' | 'APROBADO' | 'RECHAZADO';

export interface ClienteProps {
  id: string;
  tipo: TipoCliente;
  tipoDocumento: TipoDocumento;
  numeroDocumento: string;
  nombre: string;
  email: string;
  telefono: string;
  ciudad: Ciudad;
  ingresosMensuales: number;
  estadoKyc: EstadoKyc;
  observacionKyc?: string;
  fechaRegistro: string;
  fechaActualizacion: string;
}

export type DatosRegistro = Omit<ClienteProps, 'estadoKyc' | 'observacionKyc' | 'fechaRegistro' | 'fechaActualizacion'>;
export type DatosContacto = Partial<Pick<ClienteProps, 'email' | 'telefono' | 'ciudad' | 'ingresosMensuales'>>;

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DOCUMENTO_REGEX = /^[0-9-]{5,15}$/;

/**
 * Entidad Cliente (persona natural o empresa). Contiene las reglas de
 * vinculación: coherencia tipo/documento, datos de contacto y estado KYC.
 */
export class Cliente {
  private constructor(private props: ClienteProps) {}

  static registrar(datos: DatosRegistro): Cliente {
    guard.oneOf(datos.tipo, TIPOS_CLIENTE, 'tipo');
    guard.oneOf(datos.tipoDocumento, TIPOS_DOCUMENTO, 'tipoDocumento');
    if (datos.tipo === 'EMPRESA' && datos.tipoDocumento !== 'NIT') {
      throw new ValidationError('Un cliente corporativo debe identificarse con NIT');
    }
    if (datos.tipo === 'PERSONA' && datos.tipoDocumento === 'NIT') {
      throw new ValidationError('Una persona natural no puede identificarse con NIT');
    }
    if (!DOCUMENTO_REGEX.test(String(datos.numeroDocumento ?? ''))) {
      throw new ValidationError('Número de documento inválido (5 a 15 dígitos)');
    }
    if (!datos.nombre || datos.nombre.trim().length < 3) {
      throw new ValidationError('El nombre debe tener al menos 3 caracteres');
    }
    const ahora = new Date().toISOString();
    const cliente = new Cliente({
      ...datos,
      nombre: datos.nombre.trim(),
      estadoKyc: 'PENDIENTE',
      fechaRegistro: ahora,
      fechaActualizacion: ahora,
    });
    cliente.validarContacto();
    return cliente;
  }

  get id(): string {
    return this.props.id;
  }
  get estadoKyc(): EstadoKyc {
    return this.props.estadoKyc;
  }
  get tipoDocumento(): TipoDocumento {
    return this.props.tipoDocumento;
  }
  get numeroDocumento(): string {
    return this.props.numeroDocumento;
  }
  get nombre(): string {
    return this.props.nombre;
  }
  get ciudad(): Ciudad {
    return this.props.ciudad;
  }
  get tipo(): TipoCliente {
    return this.props.tipo;
  }

  actualizarContacto(datos: DatosContacto): void {
    this.props = { ...this.props, ...definidos(datos), fechaActualizacion: new Date().toISOString() };
    this.validarContacto();
  }

  aprobarKyc(): void {
    if (this.props.estadoKyc === 'APROBADO') throw new BusinessRuleError('El cliente ya tiene KYC aprobado');
    this.props.estadoKyc = 'APROBADO';
    this.props.observacionKyc = 'Sin coincidencias en listas restrictivas';
    this.props.fechaActualizacion = new Date().toISOString();
  }

  rechazarKyc(motivo: string): void {
    this.props.estadoKyc = 'RECHAZADO';
    this.props.observacionKyc = motivo;
    this.props.fechaActualizacion = new Date().toISOString();
  }

  /** Un cliente solo puede adquirir productos financieros con KYC aprobado. */
  estaHabilitadoParaProductos(): boolean {
    return this.props.estadoKyc === 'APROBADO';
  }

  toJSON(): ClienteProps {
    return { ...this.props };
  }

  private validarContacto(): void {
    if (!EMAIL_REGEX.test(this.props.email ?? '')) throw new ValidationError('Email inválido');
    guard.required(this.props.telefono, 'telefono');
    guard.oneOf(this.props.ciudad, CIUDADES, 'ciudad');
    guard.nonNegative(this.props.ingresosMensuales, 'ingresosMensuales');
  }
}

function definidos<T extends object>(obj: T): Partial<T> {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined)) as Partial<T>;
}
