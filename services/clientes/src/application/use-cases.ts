import { ConflictError, NotFoundError, createEvent, type EventPublisher } from '@erp/shared';
import { Cliente, type ClienteProps, type DatosContacto, type DatosRegistro } from '../domain/cliente';
import type { ClienteRepository, FiltroClientes } from '../domain/cliente-repository';
import type { GeneradorId, RiesgosGateway } from './ports';

const SOURCE = 'clientes';

/** UC-001 Registrar cliente (vinculación). */
export class RegistrarCliente {
  constructor(
    private readonly repo: ClienteRepository,
    private readonly events: EventPublisher,
    private readonly ids: GeneradorId,
  ) {}

  async execute(input: Omit<DatosRegistro, 'id'> & { actor: string }): Promise<ClienteProps> {
    const existente = await this.repo.buscarPorDocumento(input.tipoDocumento, input.numeroDocumento);
    if (existente) throw new ConflictError(`Ya existe un cliente con ${input.tipoDocumento} ${input.numeroDocumento}`);

    const { actor, ...datos } = input;
    const cliente = Cliente.registrar({ ...datos, id: this.ids.nuevo() });
    await this.repo.guardar(cliente);
    await this.events.publish(
      createEvent({
        source: SOURCE,
        type: 'ClienteRegistrado',
        aggregateId: cliente.id,
        actor,
        payload: { clienteId: cliente.id, tipo: cliente.tipo, nombre: cliente.nombre, ciudad: cliente.ciudad },
      }),
    );
    return cliente.toJSON();
  }
}

/** UC-001 Actualizar datos de contacto del cliente. */
export class ActualizarCliente {
  constructor(
    private readonly repo: ClienteRepository,
    private readonly events: EventPublisher,
  ) {}

  async execute(input: { id: string; datos: DatosContacto; actor: string }): Promise<ClienteProps> {
    const cliente = await this.repo.buscarPorId(input.id);
    if (!cliente) throw new NotFoundError('Cliente', input.id);
    cliente.actualizarContacto(input.datos);
    await this.repo.guardar(cliente);
    await this.events.publish(
      createEvent({
        source: SOURCE,
        type: 'ClienteActualizado',
        aggregateId: cliente.id,
        actor: input.actor,
        payload: { clienteId: cliente.id, campos: Object.keys(input.datos) },
      }),
    );
    return cliente.toJSON();
  }
}

/** KYC: verificación contra listas restrictivas (AML) a través del dominio de Riesgos. */
export class VerificarKyc {
  constructor(
    private readonly repo: ClienteRepository,
    private readonly riesgos: RiesgosGateway,
    private readonly events: EventPublisher,
  ) {}

  async execute(input: { id: string; actor: string }): Promise<ClienteProps> {
    const cliente = await this.repo.buscarPorId(input.id);
    if (!cliente) throw new NotFoundError('Cliente', input.id);

    const resultado = await this.riesgos.screeningAml({
      tipoDocumento: cliente.tipoDocumento,
      numeroDocumento: cliente.numeroDocumento,
      nombre: cliente.nombre,
    });
    if (resultado.coincidencia) {
      cliente.rechazarKyc(resultado.motivo ?? 'Coincidencia en listas restrictivas');
    } else {
      cliente.aprobarKyc();
    }
    await this.repo.guardar(cliente);
    await this.events.publish(
      createEvent({
        source: SOURCE,
        type: 'KycVerificado',
        aggregateId: cliente.id,
        actor: input.actor,
        payload: { clienteId: cliente.id, resultado: cliente.estadoKyc, nivelRiesgo: resultado.nivel },
      }),
    );
    return cliente.toJSON();
  }
}

export class ConsultarCliente {
  constructor(private readonly repo: ClienteRepository) {}

  async execute(id: string): Promise<ClienteProps> {
    const cliente = await this.repo.buscarPorId(id);
    if (!cliente) throw new NotFoundError('Cliente', id);
    return cliente.toJSON();
  }
}

export class ListarClientes {
  constructor(private readonly repo: ClienteRepository) {}

  async execute(filtro: FiltroClientes): Promise<ClienteProps[]> {
    const clientes = await this.repo.listar(filtro);
    return clientes.map((c) => c.toJSON());
  }
}
