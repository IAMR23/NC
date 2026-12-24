const test = require('node:test');
const assert = require('node:assert/strict');
const {
  firstVisible,
  selectCreditNoteType,
  personMatches,
  namesLookAlike,
  navigateToContifico
} = require('../src/contifico');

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

test('la coincidencia de persona usa la cédula y no depende del nombre', () => {
  const note = { cedula: '0751129628', cliente: 'YOMIRA SAMANTHA TORRES SALAS' };
  assert.equal(personMatches('0751129628 - YOMIRA SAMANTHA TORRES SALAS', note), true);
  assert.equal(personMatches('0751129628 - OTRA PERSONA', note), true);
  assert.equal(personMatches('0999999999 - YOMIRA SAMANTHA TORRES SALAS', note), false);
});

test('el nombre coincide aunque cambie el orden o tenga una variación pequeña', () => {
  assert.equal(
    namesLookAlike('YOMIRA SAMANTHA TORRES SALAS', 'TORRES SALAS YOMIRA SAMANTHA'),
    true
  );
  assert.equal(
    namesLookAlike('JOSÉ VICENTE RODRÍGUEZ GAIBOR', 'RODRIGUEZ GAIBOR JOSE VISENTE'),
    true
  );
  assert.equal(
    namesLookAlike('YOMIRA SAMANTHA TORRES SALAS', 'MARIA ELENA PEREZ LOPEZ'),
    false
  );
});

test('acepta una persona registrada solo con un nombre y un apellido', () => {
  assert.equal(
    namesLookAlike('YOMIRA SAMANTHA TORRES SALAS', 'YOMIRA TORRES'),
    true
  );
  assert.equal(
    namesLookAlike('YOMIRA SAMANTHA TORRES SALAS', 'TORRES YOMIRA'),
    true
  );
  assert.equal(
    namesLookAlike('YOMIRA SAMANTHA TORRES SALAS', 'YOMIRA PEREZ'),
    false
  );
});

test('acepta variantes de tres palabras si al menos dos se parecen', () => {
  assert.equal(
    namesLookAlike('YOMIRA SAMANTHA TORRES SALAS', 'TORRES YOMIRA SAMANTA'),
    true
  );
  assert.equal(
    namesLookAlike('YOMIRA SAMANTHA TORRES SALAS', 'TORRES YOMIRA PEREZ'),
    true
  );
  assert.equal(
    namesLookAlike('YOMIRA SAMANTHA TORRES SALAS', 'YOMIRA PEREZ LOPEZ'),
    false
  );
});

test('la navegación reintenta una vez si Contífico demora', async () => {
  let attempts = 0;
  const page = {
    goto: async () => {
      attempts += 1;
      if (attempts === 1) throw new Error('Timeout');
    }
  };
  await navigateToContifico(page, { contificoUrl: 'https://contifico.test', timeoutMs: 120000 });
  assert.equal(attempts, 2);
});
