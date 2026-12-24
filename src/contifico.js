const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const clean = (value) => String(value ?? '').replace(/\s+/g, ' ').trim();
const comparable = (value) => clean(value)
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toUpperCase();
const digits = (value) => clean(value).replace(/\D/g, '');

const NAME_PARTICLES = new Set(['DE', 'DEL', 'LA', 'LAS', 'LOS', 'Y']);

function nameTokens(value) {
  return comparable(value)
    .replace(/[^A-Z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((token) => token && !NAME_PARTICLES.has(token) && !/^\d+$/.test(token));
}

function editDistance(left, right) {
  const previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let leftIndex = 1; leftIndex <= left.length; leftIndex += 1) {
    const current = [leftIndex];
    for (let rightIndex = 1; rightIndex <= right.length; rightIndex += 1) {
      current[rightIndex] = Math.min(
        current[rightIndex - 1] + 1,
        previous[rightIndex] + 1,
        previous[rightIndex - 1] + (left[leftIndex - 1] === right[rightIndex - 1] ? 0 : 1)
      );
    }
    previous.splice(0, previous.length, ...current);
  }
  return previous[right.length];
}

function tokenLooksLike(expected, actual) {
  if (expected === actual) return true;
  if (Math.min(expected.length, actual.length) < 4) return false;
  const similarity = 1 - editDistance(expected, actual) / Math.max(expected.length, actual.length);
  return similarity >= 0.8;
}

function namesLookAlike(expectedName, actualLabel) {
  const expected = nameTokens(expectedName);
  const available = nameTokens(actualLabel);
  if (!expected.length || !available.length) return false;
  const actualTokenCount = available.length;

  let matches = 0;
  for (const expectedToken of expected) {
    const matchIndex = available.findIndex((actualToken) => tokenLooksLike(expectedToken, actualToken));
    if (matchIndex >= 0) {
      matches += 1;
      available.splice(matchIndex, 1);
    }
  }
  const shorterNameLength = Math.min(expected.length, actualTokenCount);
  return matches >= 2 && matches >= Math.ceil(shorterNameLength * 0.6);
}

function personMatches(label, note) {
  const cedula = digits(note.cedula);
  return Boolean(cedula) && digits(label).includes(cedula);
}

async function firstVisible(candidates, timeoutMs = 0, pollIntervalMs = 250) {
  const deadline = Date.now() + timeoutMs;
  do {
    for (const candidate of candidates) {
      try {
        const count = Math.min(await candidate.count(), 30);
        for (let index = 0; index < count; index += 1) {
          const element = candidate.nth(index);
          if (await element.isVisible()) return element;
        }
      } catch (_) {}
    }
    if (Date.now() >= deadline) break;
    await new Promise((resolve) => setTimeout(resolve, Math.min(pollIntervalMs, deadline - Date.now())));
  } while (Date.now() <= deadline);
  return null;
}

async function waitForLogin(page, config) {
  if (!/\/accounts\/login\//i.test(page.url())) return;
  if (config.loginEmail && config.loginPassword) {
    await page.locator('#username, input[name="username"]').first().fill(config.loginEmail);
    await page.locator('#password, input[name="password"]').first().fill(config.loginPassword);
    await page.locator('#btn_submit, button[type="submit"]').first().click();
  } else if (config.headless) {
    throw new Error('La sesión expiró. Ejecute con HEADLESS=false para iniciar sesión.');
  } else {
    console.log('Inicie sesión manualmente en Contífico.');
  }
  if (!config.headless) console.log('Si Contífico solicita OTP, ingréselo manualmente.');
  await page.waitForURL((url) => !/\/accounts\/login\//i.test(url.href), {
    timeout: config.loginTimeoutMs
  });
  await navigateToContifico(page, config);
}

async function navigateToContifico(page, config, attempts = 2) {
  let lastError;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      await page.goto(config.contificoUrl, {
        waitUntil: 'domcontentloaded',
        timeout: config.timeoutMs
      });
      return;
    } catch (error) {
      lastError = error;
      if (attempt < attempts) {
        console.warn(`Contífico demoró en cargar. Reintentando navegación (${attempt + 1}/${attempts})...`);
      }
    }
  }
  throw lastError;
}

async function fitPage(page, config) {
  const zoom = config.pageZoom || 0.8;
  await page.evaluate((value) => {
    document.documentElement.style.zoom = String(value);
  }, zoom);
}

async function launchContifico(config) {
  fs.mkdirSync(config.sessionDir, { recursive: true });
  const context = await chromium.launchPersistentContext(config.sessionDir, {
    headless: config.headless,
    viewport: null,
    args: ['--start-maximized']
  });
  context.setDefaultTimeout(config.timeoutMs);
  const page = context.pages()[0] || await context.newPage();
  await navigateToContifico(page, config);
  await waitForLogin(page, config);
  await fitPage(page, config);
  return { context, page };
}

async function selectAutocomplete(page, input, query, matches, fieldName, timeoutMs) {
  await input.click();
  await input.fill('');
  await input.pressSequentially(query, { delay: 35 });

  const deadline = Date.now() + timeoutMs;
  do {
    const options = page.locator('.ui-autocomplete:visible li:visible');
    const count = Math.min(await options.count(), 50);
    for (let index = 0; index < count; index += 1) {
      const option = options.nth(index);
      const label = clean(await option.innerText().catch(() => ''));
      if (matches(label)) {
        await option.click();
        return label;
      }
    }
    await page.waitForTimeout(Math.min(300, Math.max(0, deadline - Date.now())));
  } while (Date.now() < deadline);
  throw new Error(`No apareció una opción válida para ${fieldName}: ${query}.`);
}

async function selectCreditNoteType(page) {
  await page.locator('#id_tipo_registro_documento').selectOption('CLI');
  await page.locator('#id_tipo_documento').selectOption('NCT');
  await page.locator('#trdocrelacionado').waitFor({ state: 'visible' });
  const selected = await page.locator('#id_tipo_documento option:checked').innerText();
  if (!/nota de cr[eé]dito/i.test(selected)) {
    throw new Error(`El tipo seleccionado no es Nota de Crédito: ${selected}.`);
  }
}

async function selectPerson(page, note, config) {
  const input = page.locator('#trpersona input.object-description:visible').first();
  const selectedLabel = await selectAutocomplete(
    page,
    input,
    note.cedula,
    (label) => Boolean(clean(label)),
    'Persona',
    config.resultTimeoutMs
  );
  await page.waitForFunction(
    () => Boolean(document.querySelector('#id_persona_id')?.value),
    null,
    { timeout: config.timeoutMs }
  );
  if (!await page.locator('#id_persona_id').inputValue()) {
    throw new Error(`Persona no quedó seleccionada: ${selectedLabel}.`);
  }
  return selectedLabel;
}

async function selectRelatedDocument(page, note, config) {
  const input = page.locator('#trdocrelacionado input.object-description:visible').first();
  const selectedLabel = await selectAutocomplete(
    page,
    input,
    note.factura,
    (label) => /^FAC\b/i.test(label) && digits(label).includes(note.factura),
    'Documento relacionado',
    config.resultTimeoutMs
  );
  await page.waitForFunction(
    () => Boolean(document.querySelector('#id_documento_relacionado_id')?.value),
    null,
    { timeout: config.timeoutMs }
  );
  if (!await page.locator('#id_documento_relacionado_id').inputValue()) {
    throw new Error(`Documento relacionado no quedó seleccionado: ${selectedLabel}.`);
  }
  return selectedLabel;
}

async function openAccountsTab(page) {
  const accounts = await firstVisible([
    page.locator('a[href="#cuentas"]'),
    page.getByText('Cuentas', { exact: true })
  ], 10000);
  if (!accounts) throw new Error('No se encontró la pestaña Cuentas.');
  await accounts.click();
  const panel = page.locator('#cuentas');
  if (await panel.count()) await panel.waitFor({ state: 'visible' });
}

async function prepareCreditNote(page, note, config) {
  await selectCreditNoteType(page);
  if (config.stepDelayMs) await page.waitForTimeout(config.stepDelayMs);
  const personLabel = await selectPerson(page, note, config);
  if (config.stepDelayMs) await page.waitForTimeout(config.stepDelayMs);
  const documentLabel = await selectRelatedDocument(page, note, config);
  if (config.accountsLoadDelayMs) await page.waitForTimeout(config.accountsLoadDelayMs);
  await page.locator('#id_referencia').fill(config.noteText);
  await page.locator('#id_descripcion').fill(config.noteText);
  await openAccountsTab(page);

  return {
    personLabel,
    documentLabel,
    documentType: await page.locator('#id_tipo_documento option:checked').innerText(),
    reference: await page.locator('#id_referencia').inputValue(),
    description: await page.locator('#id_descripcion').inputValue()
  };
}

async function saveAndSendToSri(page, config) {
  const button = await firstVisible([
    page.getByRole('button', { name: /guardar\s+y\s+enviar\s+al\s+sri/i }),
    page.locator('input[value*="Guardar y enviar al SRI" i]'),
    page.locator('button, a').filter({ hasText: /guardar\s+y\s+enviar\s+al\s+sri/i })
  ], config.timeoutMs);
  if (!button) throw new Error('No se encontró el botón Guardar y enviar al SRI.');

  const documentType = clean(await page.locator('#id_tipo_documento option:checked').innerText());
  const personId = await page.locator('#id_persona_id').inputValue();
  const relatedDocumentId = await page.locator('#id_documento_relacionado_id').inputValue();
  if (!/nota de cr[eé]dito/i.test(documentType) || !personId || !relatedDocumentId) {
    throw new Error('La nota no está completa; se canceló el envío al SRI.');
  }

  let dialogMessage = '';
  const acceptDialog = async (dialog) => {
    dialogMessage = clean(dialog.message());
    await dialog.accept();
  };
  page.once('dialog', acceptDialog);
  try {
    await button.click();
    await page.waitForLoadState('domcontentloaded', { timeout: config.resultTimeoutMs }).catch(() => {});
    await page.waitForTimeout(Math.min(config.stepDelayMs || 800, 2000));
  } finally {
    page.removeListener('dialog', acceptDialog);
  }

  return { dialogMessage, url: page.url() };
}

async function screenshot(page, outputDir, name) {
  fs.mkdirSync(outputDir, { recursive: true });
  const file = path.join(outputDir, name);
  await page.screenshot({ path: file, fullPage: true });
  return file;
}

module.exports = {
  launchContifico,
  navigateToContifico,
  prepareCreditNote,
  saveAndSendToSri,
  screenshot,
  fitPage,
  firstVisible,
  selectAutocomplete,
  selectCreditNoteType,
  personMatches,
  namesLookAlike
};
