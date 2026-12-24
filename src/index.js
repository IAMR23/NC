const fs = require('fs');
const readline = require('readline/promises');
const { stdin: input, stdout: output } = require('process');
const { loadConfig } = require('./config');
const { readCreditNotes } = require('./input-reader');
const {
  launchContifico,
  navigateToContifico,
  prepareCreditNote,
  saveAndSendToSri,
  screenshot,
  fitPage
} = require('./contifico');

async function pauseForReview() {
  if (!input.isTTY) return;
  const terminal = readline.createInterface({ input, output });
  try {
    await terminal.question('Revise las notas preparadas. Presione Enter para cerrar el navegador...');
  } finally {
    terminal.close();
  }
}

async function main() {
  const config = loadConfig();
  fs.mkdirSync(config.outputDir, { recursive: true });
  const notes = await readCreditNotes(config.inputFile, { sheetName: config.sheetName });
  const selected = notes
    .filter((note) => note.rowNumber >= config.args.fromRow && note.rowNumber <= config.args.toRow)
    .slice(0, config.args.limit);
  if (!selected.length) throw new Error('No hay filas dentro del rango solicitado.');

  console.log(`Excel válido: ${notes.length} relación(es) CEDULA/CLIENTE/FACT.`);
  console.table(selected.map(({ rowNumber, cedula, cliente, factura }) => ({
    fila: rowNumber,
    CEDULA: cedula,
    CLIENTE: cliente,
    FACT: factura
  })));
  if (config.args.validateOnly) return;

  const { context, page: firstPage } = await launchContifico(config);
  try {
    for (let index = 0; index < selected.length; index += 1) {
      const note = selected[index];
      const page = index === 0 || config.args.saveAndSendSri
        ? firstPage
        : await context.newPage();
      if (index > 0) {
        await navigateToContifico(page, config);
        await fitPage(page, config);
      }
      console.log(`[${index + 1}/${selected.length}] Preparando fila ${note.rowNumber}: ${note.cedula} / ${note.cliente} / ${note.factura}`);
      try {
        const result = await prepareCreditNote(page, note, config);
        let sriResult = null;
        if (config.args.saveAndSendSri) {
          console.log('Enviando la nota de crédito al SRI...');
          sriResult = await saveAndSendToSri(page, config);
        }
        const suffix = sriResult ? 'enviada-sri' : 'preparada';
        const file = await screenshot(page, config.outputDir, `nota-credito-fila-${note.rowNumber}-${suffix}.png`);
        console.log(`OK: ${result.personLabel}`);
        console.log(`Documento: ${result.documentLabel}`);
        console.log(`Tipo: ${result.documentType} | Referencia/Descripción: ${config.noteText}`);
        if (sriResult) console.log(`Guardar y enviar al SRI ejecutado. URL final: ${sriResult.url}`);
        console.log(`Captura: ${file}`);
      } catch (error) {
        const file = await screenshot(
          page,
          config.outputDir,
          `error-nota-credito-fila-${note.rowNumber}-${Date.now()}.png`
        ).catch(() => '(no fue posible capturar la pantalla)');
        throw new Error(`Fila ${note.rowNumber}: ${error.message}. Captura: ${file}`);
      }
    }
    if (config.args.saveAndSendSri) {
      console.log('Proceso de Guardar y enviar al SRI terminado.');
    } else {
      console.log('Preparación terminada en la pestaña Cuentas. No se guardó ni se envió ningún documento.');
    }
    if (!config.headless && config.pauseAtEnd) await pauseForReview();
  } finally {
    await context.close();
  }
}

main().catch((error) => {
  console.error(`ERROR: ${error.message}`);
  process.exitCode = 1;
});
