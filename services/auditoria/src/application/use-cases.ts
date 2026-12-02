import type { DomainEvent } from '@erp/shared';
import type { CadenaAuditoria, RegistroAuditoria } from '../domain/registro';

export interface RegistroRepository {
  agregar(registro: RegistroAuditoria): Promise<void>;
  ultimo(): Promise<RegistroAuditoria | null>;
  todos(): Promise<RegistroAuditoria[]>;
  existeEvento(eventoId: string): Promise<boolean>;
}

/** Registra cada evento del bus en la bitácora inmutable. */
export class RegistrarEventoAuditoria {
  constructor(
    private readonly repo: RegistroRepository,
    private readonly cadena: CadenaAuditoria,
  ) {}

  async execute(evento: DomainEvent) {
    if (await this.repo.existeEvento(evento.id)) return { registrado: false };
    const registro = this.cadena.crearRegistro(evento, await this.repo.ultimo());
    await this.repo.agregar(registro);
    return { registrado: true, secuencia: registro.secuencia };
  }
}

/** UC-019 Consultar trazabilidad por entidad, tipo de evento, actor o servicio. */
export class ConsultarTrazabilidad {
  constructor(private readonly repo: RegistroRepository) {}

  async execute(filtro: { aggregateId?: string; tipo?: string; actor?: string; servicio?: string; limite?: number }) {
    const registros = (await this.repo.todos()).filter(
      (r) =>
        (!filtro.aggregateId || r.aggregateId === filtro.aggregateId) &&
        (!filtro.tipo || r.tipo === filtro.tipo) &&
        (!filtro.actor || r.actor === filtro.actor) &&
        (!filtro.servicio || r.servicio === filtro.servicio),
    );
    return registros.reverse().slice(0, filtro.limite ?? 200);
  }
}

export class VerificarIntegridad {
  constructor(
    private readonly repo: RegistroRepository,
    private readonly cadena: CadenaAuditoria,
  ) {}

  async execute() {
    return { ...this.cadena.verificar(await this.repo.todos()), verificadoEn: new Date().toISOString() };
  }
}
