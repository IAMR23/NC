const test = require('node:test');
const assert = require('node:assert/strict');
const { firstVisible, selectCreditNoteType } = require('../src/contifico');

test('firstVisible espera a que un campo creado dinámicamente aparezca', async () => {
  let checks = 0;
  const element = { isVisible: async () => true };
  const delayedLocator = {
    count: async () => (++checks >= 3 ? 1 : 0),
    nth: () => element
  };
  const result = await firstVisible([delayedLocator], 200, 5);
  assert.equal(result, element);
  assert.ok(checks >= 3);
});

test('selectCreditNoteType selecciona Cliente y Nota de Crédito', async () => {
  const selected = [];
  const page = {
    locator: (selector) => {
      if (selector === '#trdocrelacionado') return { waitFor: async () => {} };
      if (selector === '#id_tipo_documento option:checked') {
        return { innerText: async () => 'Nota de Crédito' };
      }
      return { selectOption: async (value) => selected.push([selector, value]) };
    }
  };
  await selectCreditNoteType(page);
  assert.deepEqual(selected, [
    ['#id_tipo_registro_documento', 'CLI'],
    ['#id_tipo_documento', 'NCT']
  ]);
});
