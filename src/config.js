const path = require('path');
const fs = require('fs');
require('dotenv').config();

function booleanEnv(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  return ['1', 'true', 'yes', 'si', 'sí'].includes(raw.trim().toLowerCase());
}

function numberEnv(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`${name} debe ser numérico y no negativo.`);
  }
  return value;
}

function parseArgs(argv) {
  const args = new Set(argv);
  const valueAfter = (flag) => {
    const index = argv.indexOf(flag);
    return index >= 0 ? argv[index + 1] : undefined;
  };
  const fromRow = valueAfter('--desde-fila') === undefined ? 2 : Number(valueAfter('--desde-fila'));
  const toRow = valueAfter('--hasta-fila') === undefined ? Infinity : Number(valueAfter('--hasta-fila'));
  const explicitLimit = valueAfter('--limite');
  return {
    validateOnly: args.has('--solo-validar'),
    saveAndSendSri: args.has('--guardar-enviar-sri'),
    limit: explicitLimit === undefined
      ? (Number.isFinite(toRow) ? toRow - fromRow + 1 : 1)
      : Number(explicitLimit),
    fromRow,
    toRow,
    inputOverride: valueAfter('--archivo')
  };
}

function loadConfig(argv = process.argv.slice(2)) {
  const rootDir = path.resolve(__dirname, '..');
  const args = parseArgs(argv);
  if (!Number.isInteger(args.limit) || args.limit <= 0) {
    throw new Error('--limite debe ser un entero mayor que cero.');
  }
  if (!Number.isInteger(args.fromRow) || args.fromRow < 2) {
    throw new Error('--desde-fila debe ser un entero mayor o igual a 2.');
  }
  if (!Number.isInteger(args.toRow) && args.toRow !== Infinity) {
    throw new Error('--hasta-fila debe ser un entero.');
  }
  if (args.toRow < args.fromRow) {
    throw new Error('--hasta-fila no puede ser menor que --desde-fila.');
  }

  let input = args.inputOverride || process.env.INPUT_FILE || './entrada/facturas.xlsx';
  const configuredPath = path.resolve(rootDir, input);
  if (!fs.existsSync(configuredPath) && !args.inputOverride) {
    const inputDir = path.resolve(rootDir, 'entrada');
    const candidates = fs.existsSync(inputDir)
      ? fs.readdirSync(inputDir).filter((name) => name.toLowerCase().endsWith('.xlsx'))
      : [];
    if (candidates.length === 1) input = path.join('entrada', candidates[0]);
  }

  return {
    rootDir,
    args,
    contificoUrl: process.env.CONTIFICO_URL ||
      'https://1721146080001.contifico.com/sistema/registro/documento/registrar/?de=1',
    inputFile: path.resolve(rootDir, input),
    sheetName: process.env.SHEET_NAME?.trim() || undefined,
    sessionDir: path.resolve(rootDir, '.session'),
    outputDir: path.resolve(rootDir, 'resultados'),
    headless: booleanEnv('HEADLESS', false),
    pauseAtEnd: booleanEnv('PAUSAR_AL_FINAL', true),
    timeoutMs: numberEnv('TIMEOUT_MS', 120000),
    loginTimeoutMs: numberEnv('LOGIN_TIMEOUT_MS', 300000),
    resultTimeoutMs: numberEnv('RESULT_TIMEOUT_MS', 90000),
    stepDelayMs: numberEnv('STEP_DELAY_MS', 800),
    accountsLoadDelayMs: numberEnv('CUENTAS_LOAD_DELAY_MS', 3000),
    pageZoom: numberEnv('PAGE_ZOOM', 0.8),
    loginEmail: process.env.CONTIFICO_EMAIL?.trim() || '',
    loginPassword: process.env.CONTIFICO_PASSWORD || '',
    noteText: process.env.TEXTO_NOTA_CREDITO?.trim() || 'DUPLICADO NT'
  };
}

module.exports = { loadConfig, parseArgs };
