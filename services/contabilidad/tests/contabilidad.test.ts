import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEvent } from '@erp/shared';
import { Asiento } from '../src/domain/asiento';
import { BalanceComprobacion, ContabilizarEvento } from '../src/application/use-cases';
import { InMemoryAsientoRepository } from '../src/infrastructure/in-memory-asiento-repository';

const ev = (type: string, payload: Record<string, unknown>) => createEvent({ source: 'test', type, aggregateId: 'x', payload });

test('un asiento descuadrado es rechazado', () => {
  assert.throws(
    () =>
      Asiento.crear({
        id: '1',
        numero: 1,
        fecha: '',
        descripcion: '',
        eventoOrigen: { id: 'e', tipo: 't', servicio: 's', aggregateId: 'a' },
        partidas: [
          { cuenta: '1105', debito: 100, credito: 0 },
          { cuenta: '2120', debito: 0, credito: 90 },
        ],
      }),
    /descuadrado/,
  );
});

test('los eventos de negocio generan asientos cuadrados y el balance cuadra', async () => {
  const repo = new InMemoryAsientoRepository();
  const uc = new ContabilizarEvento(repo);
  await uc.execute(ev('CuentaAbierta', { numero: '40-1', tipoCuenta: 'AHORRO', montoInicial: 1_000_000 }));
  await uc.execute(ev('RetiroRealizado', { tipoCuenta: 'CORRIENTE', tipoMovimiento: 'RETIRO', monto: 100_000, gmf: 400, canal: 'CAJA' }));
  await uc.execute(ev('CreditoDesembolsado', { tipo: 'VEHICULAR', monto: 20_000_000, tipoCuenta: 'AHORRO' }));
  await uc.execute(ev('CuotaPagada', { tipo: 'VEHICULAR', numeroCuota: 1, valorCuota: 500_000, interes: 250_000, abonoCapital: 250_000, canal: 'CAJA' }));

  const balance = await new BalanceComprobacion(repo).execute();
  assert.equal(balance.cuadrado, true);
  assert.equal(balance.cuentas.find((c) => c.codigo === '1410')?.saldo, 19_750_000);
  assert.equal(balance.resumen.ingresos, 250_000);
});

test('la contabilización es idempotente', async () => {
  const repo = new InMemoryAsientoRepository();
  const uc = new ContabilizarEvento(repo);
  const e = ev('CuentaAbierta', { numero: '40-1', tipoCuenta: 'AHORRO', montoInicial: 10 });
  await uc.execute(e);
  const r = await uc.execute(e);
  assert.equal(r.contabilizado, false);
  assert.equal((await repo.listar()).length, 1);
});
