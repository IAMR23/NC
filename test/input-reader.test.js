const test = require('node:test');
const assert = require('node:assert/strict');
const { rowsToCreditNotes, normalizeInvoiceNumber } = require('../src/input-reader');

test('relaciona CLIENTE con FACT conservando la fila del Excel', () => {
  const notes = rowsToCreditNotes([
    [null, null, null],
    ['REEMBOLSOS', null, null],
    ['CEDULA', 'CLIENTE', 'FACT'],
    ['1727150052', 'MISHELL ALEJANDRA BARRETO', 13155],
    ['0202402590', 'JOSE VICENTE RODRIGUEZ GAIBOR', 13157]
  ]);
  assert.deepEqual(notes, [
    { rowNumber: 4, cedula: '1727150052', cliente: 'MISHELL ALEJANDRA BARRETO', factura: '13155' },
    { rowNumber: 5, cedula: '0202402590', cliente: 'JOSE VICENTE RODRIGUEZ GAIBOR', factura: '13157' }
  ]);
});

test('rechaza CLIENTE vacío, FACT inválido y relaciones duplicadas', () => {
  assert.throws(() => normalizeInvoiceNumber('ABC', 7), /Fila 7/);
  assert.throws(() => rowsToCreditNotes([
    ['CEDULA', 'CLIENTE', 'FACT'], ['1727150052', '', 13155]
  ]), /CLIENTE.*vacío/i);
  assert.throws(() => rowsToCreditNotes([
    ['CEDULA', 'CLIENTE', 'FACT'], ['1727150052', 'ANA', 13155], ['1727150052', 'ANA', '13155']
  ]), /duplicada.*filas 2 y 3/i);
});
