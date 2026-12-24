const fs = require('fs');
const path = require('path');
const { readSheet } = require('read-excel-file/node');

const HEADER_ALIASES = {
  cedula: ['CEDULA', 'CÉDULA', 'IDENTIFICACION', 'IDENTIFICACIÓN', 'RUC', 'CI'],
  cliente: ['CLIENTE', 'NOMBRE', 'PERSONA'],
  factura: ['FACT', 'FACTURA', 'NRO FACTURA', 'NUMERO FACTURA', 'NÚMERO FACTURA']
};

function normalizeHeader(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
}

function normalizeInvoiceNumber(value, rowNumber) {
  if (value === null || value === undefined || String(value).trim() === '') {
    throw new Error(`Fila ${rowNumber}: FACT está vacío.`);
  }
  const raw = String(value).trim().replace(/\.0$/, '');
  const invoiceDigits = raw.replace(/\D/g, '');
  if (!invoiceDigits || invoiceDigits === '0') {
    throw new Error(`Fila ${rowNumber}: FACT debe contener un número de factura válido.`);
  }
  return invoiceDigits;
}

function findColumns(row) {
  const normalized = row.map(normalizeHeader);
  return Object.fromEntries(Object.entries(HEADER_ALIASES).map(([field, aliases]) => [
    field,
    normalized.findIndex((header) => aliases.map(normalizeHeader).includes(header))
  ]));
}

function rowsToCreditNotes(rows) {
  if (!rows.length) throw new Error('El Excel no contiene filas.');
  const headerIndex = rows.slice(0, 25).findIndex((row) => {
    if (!Array.isArray(row)) return false;
    const columns = findColumns(row);
    return columns.cedula >= 0 && columns.cliente >= 0 && columns.factura >= 0;
  });
  if (headerIndex < 0) {
    throw new Error('No se encontró una fila de encabezados con CEDULA, CLIENTE y FACT.');
  }

  const columns = findColumns(rows[headerIndex]);
  const notes = [];
  const seen = new Map();
  for (let index = headerIndex + 1; index < rows.length; index += 1) {
    const row = rows[index];
    const rawCedula = row?.[columns.cedula];
    const rawClient = row?.[columns.cliente];
    const rawInvoice = row?.[columns.factura];
    if (
      (rawCedula === null || rawCedula === undefined || String(rawCedula).trim() === '') &&
      (rawClient === null || rawClient === undefined || String(rawClient).trim() === '') &&
      (rawInvoice === null || rawInvoice === undefined || String(rawInvoice).trim() === '')
    ) continue;

    const rowNumber = index + 1;
    const cedula = String(rawCedula ?? '').replace(/\D/g, '');
    if (!cedula) throw new Error(`Fila ${rowNumber}: CEDULA está vacía o no es válida.`);
    const cliente = String(rawClient ?? '').replace(/\s+/g, ' ').trim();
    if (!cliente) throw new Error(`Fila ${rowNumber}: CLIENTE está vacío.`);
    const factura = normalizeInvoiceNumber(rawInvoice, rowNumber);
    const key = `${cedula}|${normalizeHeader(cliente)}|${factura}`;
    if (seen.has(key)) {
      throw new Error(
        `Relación CLIENTE/FACT duplicada en las filas ${seen.get(key)} y ${rowNumber}: ${cliente} / ${factura}.`
      );
    }
    seen.set(key, rowNumber);
    notes.push({ rowNumber, cedula, cliente, factura });
  }
  if (!notes.length) throw new Error('El Excel no contiene relaciones CLIENTE/FACT.');
  return notes;
}

async function readCreditNotes(filePath, options = {}) {
  if (!fs.existsSync(filePath)) throw new Error(`No existe el archivo: ${filePath}`);
  if (path.extname(filePath).toLowerCase() !== '.xlsx') throw new Error('El archivo debe ser .xlsx.');
  const rows = await readSheet(filePath, options.sheetName || 1);
  return rowsToCreditNotes(rows);
}

module.exports = {
  readCreditNotes,
  rowsToCreditNotes,
  normalizeHeader,
  normalizeInvoiceNumber
};
