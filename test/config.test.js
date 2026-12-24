const test = require('node:test');
const assert = require('node:assert/strict');
const { parseArgs } = require('../src/config');

test('por seguridad procesa una sola factura si no se indica límite', () => {
  const args = parseArgs([]);
  assert.equal(args.limit, 1);
});

test('parseArgs acepta un rango inclusivo de filas y un límite', () => {
  const args = parseArgs(['--desde-fila', '71', '--hasta-fila', '100', '--limite', '5']);
  assert.equal(args.fromRow, 71);
  assert.equal(args.toRow, 100);
  assert.equal(args.limit, 5);
});

test('un rango explícito procesa todas sus filas sin exigir --limite', () => {
  const args = parseArgs(['--desde-fila', '7', '--hasta-fila', '10']);
  assert.equal(args.limit, 4);
});

test('el envío al SRI requiere una bandera explícita', () => {
  assert.equal(parseArgs([]).saveAndSendSri, false);
  assert.equal(parseArgs(['--guardar-enviar-sri']).saveAndSendSri, true);
});
