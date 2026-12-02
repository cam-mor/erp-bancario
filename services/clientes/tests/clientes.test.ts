import { test } from 'node:test';
import assert from 'node:assert/strict';
import { InMemoryEventPublisher } from '@erp/shared';
import { Cliente } from '../src/domain/cliente';
import { RegistrarCliente, VerificarKyc } from '../src/application/use-cases';
import { InMemoryClienteRepository } from '../src/infrastructure/in-memory-cliente-repository';

const base = {
  tipo: 'PERSONA' as const,
  tipoDocumento: 'CC' as const,
  numeroDocumento: '1020304050',
  nombre: 'Ana Gómez',
  email: 'ana@correo.com',
  telefono: '3001234567',
  ciudad: 'Bogotá' as const,
  ingresosMensuales: 5_000_000,
};

test('una empresa debe identificarse con NIT', () => {
  assert.throws(() => Cliente.registrar({ ...base, id: '1', tipo: 'EMPRESA' }), /NIT/);
});

test('un cliente nuevo queda con KYC pendiente y no habilitado', () => {
  const c = Cliente.registrar({ ...base, id: '1' });
  assert.equal(c.estadoKyc, 'PENDIENTE');
  assert.equal(c.estaHabilitadoParaProductos(), false);
});

test('no se permiten documentos duplicados', async () => {
  const repo = new InMemoryClienteRepository();
  let n = 0;
  const uc = new RegistrarCliente(repo, new InMemoryEventPublisher(), { nuevo: () => String(++n) });
  await uc.execute({ ...base, actor: 'test' });
  await assert.rejects(uc.execute({ ...base, actor: 'test' }), /Ya existe/);
});

test('KYC rechaza clientes en listas restrictivas y publica el evento', async () => {
  const repo = new InMemoryClienteRepository();
  const events = new InMemoryEventPublisher();
  const cliente = await new RegistrarCliente(repo, events, { nuevo: () => 'c1' }).execute({ ...base, actor: 't' });
  const riesgos = { screeningAml: async () => ({ coincidencia: true, nivel: 'ALTO' as const, motivo: 'Lista ONU' }) };
  const r = await new VerificarKyc(repo, riesgos, events).execute({ id: cliente.id, actor: 't' });
  assert.equal(r.estadoKyc, 'RECHAZADO');
  assert.equal(events.events.at(-1)?.type, 'KycVerificado');
});
