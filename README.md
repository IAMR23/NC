# Preparación de notas de crédito en Contífico

Automatización Node.js + Playwright que prepara notas de crédito desde las columnas `CEDULA`, `CLIENTE` y `FACT` del Excel.

## Flujo actual

Para cada fila seleccionada:

1. Ingresa a `/sistema/registro/documento/registrar/?de=1`.
2. Conserva **Cliente** y selecciona **Nota de Crédito**.
3. Busca en **Persona** por `CEDULA` y verifica similitud con `CLIENTE`, sin importar el orden. Acepta nombres abreviados de dos, tres o más palabras cuando al menos dos partes tienen suficiente parecido.
4. Selecciona en **Documento relacionado** la factura de la columna `FACT` de esa misma fila.
5. Escribe `DUPLICADO NT` en **Referencia** y **Descripción**.
6. Abre la pestaña **Cuentas** y se detiene sin modificarla.

Los comandos `validar` y `preparar` nunca guardan ni envían. El envío solo se activa con el comando explícito `enviar-sri`.

## Uso

Validar las relaciones `CLIENTE`–`FACT` sin abrir Contífico:

```powershell
npm run validar
```

Preparar únicamente la primera fila (valor predeterminado y más seguro):

```powershell
npm run preparar
```

Preparar una fila concreta:

```powershell
npm run preparar -- --desde-fila 4 --hasta-fila 4
```

Preparar una fila y pulsar **Guardar y enviar al SRI**:

```powershell
npm run enviar-sri -- --desde-fila 690 --hasta-fila 1903
```

Este comando genera el documento y lo envía al SRI. Si no se indica una fila, procesa solamente la primera fila de datos.

Cuando se indica `--desde-fila` y `--hasta-fila`, se procesan consecutivamente todas las filas del rango.
Durante el envío se reutiliza una sola pestaña del navegador para evitar acumulación de pestañas.

Preparar varias filas, cada una en su propia pestaña:

```powershell
npm run preparar -- --desde-fila 4 --hasta-fila 8 --limite 5
```

Al terminar, el navegador queda abierto para revisión hasta presionar Enter en la consola. Por seguridad, el límite predeterminado siempre es una fila.

Chromium se abre maximizado y el formulario usa una escala del 80% para mostrar la mayor parte de la nota de crédito y la pestaña Cuentas en una sola pantalla. Puede ajustar `PAGE_ZOOM` si necesita un tamaño diferente (`0.7` equivale a 70%).

## Configuración

```text
CONTIFICO_URL=https://1721146080001.contifico.com/sistema/registro/documento/registrar/?de=1
INPUT_FILE=./entrada/factura reembolso uphone 567.xlsx
TEXTO_NOTA_CREDITO=DUPLICADO NT
HEADLESS=false
TIMEOUT_MS=120000
RESULT_TIMEOUT_MS=90000
CUENTAS_LOAD_DELAY_MS=3000
PAUSAR_AL_FINAL=true
PAGE_ZOOM=0.8
```

## Pruebas

```powershell
npm test
```
