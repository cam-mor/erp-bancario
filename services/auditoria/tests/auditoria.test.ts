import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEvent } from '@erp/shared';
import { CadenaAuditoria, HASH_GENESIS } from '../src/domain/registro';
import { Sha256Hasher } from '../src/infrastructure/adapters';

const cadena = new CadenaAuditoria(new Sha256Hasher());
const ev = (n: number) => createEvent({ source: 'test', type: 'Evento', aggregateId: `a${n}`, payload: { n }, actor: 'auditor' });

test('la cadena de auditoría se enlaza desde el bloque génesis', () => {
  const r1 = cadena.crearRegistro(ev(1), null);
  const r2 = cadena.crearRegistro(ev(2), r1);
  assert.equal(r1.hashAnterior, HASH_GENESIS);
  assert.equal(r2.hashAnterior, r1.hash);
  assert.equal(cadena.verificar([r1, r2]).integra, true);
});

test('alterar un registro rompe la integridad de la cadena', () => {
  const r1 = cadena.crearRegistro(ev(1), null);
  const r2 = cadena.crearRegistro(ev(2), r1);
  const alterado = { ...r1, payload: { n: 999 } };
  const resultado = cadena.verificar([alterado, r2]);
  assert.equal(resultado.integra, false);
  assert.equal(resultado.primerRegistroInvalido, 1);
});
