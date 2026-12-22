const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

function fingerprint(invoice) {
  return crypto.createHash('sha256')
    .update(JSON.stringify([
      invoice.sourceHash,
      invoice.rowNumber,
      invoice.cedula,
      invoice.nombre,
      invoice.valorUnitario,
      invoice.referencia,
      invoice.descripcion
    ]))
    .digest('hex');
}

class ProgressStore {
  constructor(filePath) {
    this.filePath = filePath;
    this.data = { version: 1, completed: {} };
    if (fs.existsSync(filePath)) this.data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  }

  has(invoice) {
    return Boolean(this.data.completed[fingerprint(invoice)]);
  }

  markCompleted(invoice) {
    this.data.completed[fingerprint(invoice)] = {
      rowNumber: invoice.rowNumber,
      sourceHash: invoice.sourceHash,
      cedula: invoice.cedula,
      nombre: invoice.nombre,
      valorUnitario: invoice.valorUnitario,
      savedAt: new Date().toISOString()
    };
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    const temporary = `${this.filePath}.tmp`;
    fs.writeFileSync(temporary, `${JSON.stringify(this.data, null, 2)}\n`, 'utf8');
    fs.renameSync(temporary, this.filePath);
  }
}

module.exports = { ProgressStore, fingerprint };
