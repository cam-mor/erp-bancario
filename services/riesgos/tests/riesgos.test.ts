import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEvent } from '@erp/shared';
import { calcularScore } from '../src/domain/scoring';
import { screening } from '../src/domain/aml';
import { evaluarEvento } from '../src/domain/alerta';

const base = { tipoCredito: 'VEHICULAR', monto: 50_000_000, plazoMeses: 60, cuotaMensual: 1_000_000, ingresosMensuales: 8_000_000, alertasAbiertas: 0 };

test('buena capacidad de pago produce riesgo BAJO', () => {
  const r = calcularScore(base);
  assert.equal(r.nivelRiesgo, 'BAJO');
  assert.ok(r.score >= 750);
});

test('cuota excesiva produce riesgo ALTO', () => {
  const r = calcularScore({ ...base, ingresosMensuales: 1_200_000 });
  assert.equal(r.nivelRiesgo, 'ALTO');
});

test('las alertas abiertas reducen el score', () => {
  assert.ok(calcularScore({ ...base, alertasAbiertas: 1 }).score < calcularScore(base).score);
});

test('screening detecta documentos en lista restrictiva', () => {
  const lista = [{ numeroDocumento: '99999999', nombre: 'X', lista: 'ONU' }];
  assert.equal(screening({ numeroDocumento: '99999999', nombre: 'Otro' }, lista).coincidencia, true);
  assert.equal(screening({ numeroDocumento: '123', nombre: 'Otro' }, lista).coincidencia, false);
});

test('depósito en efectivo ≥ 10M genera alerta AML para reporte UIAF', () => {
  const ev = createEvent({ source: 't', type: 'DepositoRealizado', aggregateId: 'a', payload: { monto: 12_000_000, tipoMovimiento: 'DEPOSITO' } });
  const [alerta] = evaluarEvento(ev);
  assert.equal(alerta?.tipo, 'AML');
  assert.equal(alerta?.nivel, 'MEDIO');
});

test('los desembolsos de crédito no generan alerta de efectivo', () => {
  const ev = createEvent({ source: 't', type: 'DepositoRealizado', aggregateId: 'a', payload: { monto: 90_000_000, tipoMovimiento: 'DESEMBOLSO_CREDITO' } });
  assert.equal(evaluarEvento(ev).length, 0);
});
