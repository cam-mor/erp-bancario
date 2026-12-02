import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Cuenta } from '../src/domain/cuenta';
import { Cdt } from '../src/domain/cdt';

test('una cuenta de ahorro no permite retiros sin fondos', () => {
  const c = Cuenta.abrir({ id: '1', numero: '40-1', clienteId: 'c', tipo: 'AHORRO', montoInicial: 100_000 });
  assert.throws(() => c.debitar(150_000, 'RETIRO', 'x'), /Fondos insuficientes/);
});

test('una cuenta corriente usa el cupo de sobregiro y cobra GMF 4x1000', () => {
  const c = Cuenta.abrir({ id: '1', numero: '60-1', clienteId: 'c', tipo: 'CORRIENTE', montoInicial: 500_000 });
  const { gmf } = c.debitar(1_000_000, 'RETIRO', 'x');
  assert.equal(gmf, 4_000);
  assert.equal(c.saldo, -504_000);
});

test('una cuenta corriente exige depósito mínimo de apertura', () => {
  assert.throws(() => Cuenta.abrir({ id: '1', numero: '60-1', clienteId: 'c', tipo: 'CORRIENTE', montoInicial: 0 }), /mínimo/);
});

test('las cuentas bloqueadas no se pueden operar', () => {
  const c = Cuenta.abrir({ id: '1', numero: '40-1', clienteId: 'c', tipo: 'AHORRO', montoInicial: 100_000 });
  c.bloquear();
  assert.throws(() => c.acreditar(10, 'DEPOSITO', 'x'), /BLOQUEADA/);
});

test('liquidación de intereses de ahorro a 365 días equivale a la tasa EA', () => {
  const c = Cuenta.abrir({ id: '1', numero: '40-1', clienteId: 'c', tipo: 'AHORRO', montoInicial: 1_000_000 });
  assert.equal(c.liquidarIntereses(365), 45_000);
});

test('CDT a 360 días: tasa 10.5% EA y retención del 4%', () => {
  const cdt = Cdt.constituir({ id: '1', numero: 'CDT-1', clienteId: 'c', cuentaOrigenId: 'a', monto: 10_000_000, plazoDias: 360 });
  const liq = cdt.liquidacion;
  assert.equal(cdt.toJSON().tasaEA, 0.105);
  assert.equal(liq.retencion, Math.round(liq.interesBruto * 0.04 * 100) / 100);
  assert.ok(liq.totalAPagar > 10_000_000);
});

test('un CDT no puede redimirse antes de su vencimiento', () => {
  const cdt = Cdt.constituir({ id: '1', numero: 'CDT-1', clienteId: 'c', cuentaOrigenId: 'a', monto: 1_000_000, plazoDias: 90 });
  assert.throws(() => cdt.redimir(new Date()), /antes de su vencimiento/);
});
