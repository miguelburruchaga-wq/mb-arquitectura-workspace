const MESES_ES: Record<string, string> = {
  enero: '01',
  febrero: '02',
  marzo: '03',
  abril: '04',
  mayo: '05',
  junio: '06',
  julio: '07',
  agosto: '08',
  septiembre: '09',
  setiembre: '09',
  octubre: '10',
  noviembre: '11',
  diciembre: '12',
};

export interface ItemPresupuestoDetectado {
  id: string;
  cantidad: number;
  unidad: string;
  descripcion: string;
  precioUnitario: number;
  subtotal: number;
}

export interface ImpuestosPresupuestoDetectados {
  iva21: number;
  iva105: number;
  iibb: number;
  retenciones: number;
  otrosImpuestos: number;
}

function parsearMontoFlexible(numStr: string): number {
  const limpio = numStr.trim();
  if (!limpio) return 0;

  const tieneComa = limpio.includes(',');
  const tienePunto = limpio.includes('.');

  let normalizado = limpio;

  if (tieneComa && tienePunto) {
    if (limpio.lastIndexOf(',') > limpio.lastIndexOf('.')) {
      normalizado = limpio.replace(/\./g, '').replace(',', '.');
    } else {
      normalizado = limpio.replace(/,/g, '');
    }
  } else if (tieneComa) {
    const partes = limpio.split(',');
    if (partes[partes.length - 1].length === 2) {
      normalizado = limpio.replace(',', '.');
    } else {
      normalizado = limpio.replace(/,/g, '');
    }
  } else if (tienePunto) {
    const partes = limpio.split('.');
    if (partes[partes.length - 1].length === 2) {
      normalizado = limpio;
    } else {
      normalizado = limpio.replace(/\./g, '');
    }
  }

  const val = parseFloat(normalizado);
  return !isNaN(val) && val > 0 && val < 1000000000 ? val : 0;
}

async function extraerLineasYTextoPdf(
  file: File
): Promise<{ textoPlano: string; lineas: string[] }> {
  if (file.type.startsWith('image/')) {
    const Tesseract = (await import('tesseract.js')).default;
    const { data } = await Tesseract.recognize(file, 'spa');
    const raw = data?.text || '';
    const lineas = raw
      .split(/\r?\n/)
      .map((l) => l.replace(/\s+/g, ' ').trim())
      .filter(Boolean);
    return {
      textoPlano: lineas.join(' '),
      lineas,
    };
  }

  const buffer = await file.arrayBuffer();
  const pdfjsLib = await import('pdfjs-dist');
  pdfjsLib.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjsLib.version}/build/pdf.worker.min.mjs`;

  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
  const pdf = await loadingTask.promise;

  const todasLineas: string[] = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();

    const filasMap = new Map<number, { x: number; str: string }[]>();
    for (const item of content.items as any[]) {
      const str = String(item.str || '').trim();
      if (!str) continue;
      const y = Math.round((item.transform?.[5] || 0) / 4) * 4;
      const x = item.transform?.[4] || 0;
      const arr = filasMap.get(y) || [];
      arr.push({ x, str });
      filasMap.set(y, arr);
    }

    const ysOrdenadas = Array.from(filasMap.keys()).sort((a, b) => b - a);
    for (const y of ysOrdenadas) {
      const celdaOrdenada = (filasMap.get(y) || []).sort((a, b) => a.x - b.x);
      const linea = celdaOrdenada.map((c) => c.str).join(' ').replace(/\s+/g, ' ').trim();
      if (linea) todasLineas.push(linea);
    }
  }

  const textoEmbebido = todasLineas.join(' ').trim();
  if (textoEmbebido.length >= 80) {
    return { textoPlano: textoEmbebido, lineas: todasLineas };
  }

  const lineasOcr: string[] = [];
  const Tesseract = (await import('tesseract.js')).default;

  for (let i = 1; i <= Math.min(pdf.numPages, 3); i++) {
    const page = await pdf.getPage(i);
    const viewport = page.getViewport({ scale: 2.5 });
    const canvas = document.createElement('canvas');
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;

    await page.render({ canvasContext: ctx, viewport, canvas } as any).promise;
    const { data } = await Tesseract.recognize(canvas, 'spa');
    if (data?.text) {
      const ls = data.text
        .split(/\r?\n/)
        .map((l) => l.replace(/\s+/g, ' ').trim())
        .filter(Boolean);
      lineasOcr.push(...ls);
    }
  }

  return {
    textoPlano: lineasOcr.join(' ') || textoEmbebido,
    lineas: lineasOcr.length > 0 ? lineasOcr : todasLineas,
  };
}

export async function extraerDatosFacturaPdf(file: File): Promise<{
  importe: string | null;
  nroFactura: string | null;
  fechaDetectada: string | null;
  cuitDetectado: string | null;
  proveedorSugerido: string | null;
  conceptoSugerido: string | null;
  monedaDetectada: 'ARS' | 'USD' | null;
  textoCompleto: string;
}> {
  try {
    const { textoPlano: textoPdfInterno } = await extraerLineasYTextoPdf(file);
    const nombreArchivo = file.name.replace(/\.[^.]+$/, '');

    let cuitDetectado: string | null = null;
    const todosCuits = [
      ...textoPdfInterno.matchAll(/\b(20|23|24|27|30|33|34)[-\s.]?(\d{8})[-\s.]?(\d)\b/g),
    ].map((m) => `${m[1]}-${m[2]}-${m[3]}`);
    const cuitEmisor = todosCuits.find((c) => c !== '30-71624594-9');
    if (cuitEmisor) {
      cuitDetectado = cuitEmisor;
    }

    let fechaDetectada: string | null = null;

    const matchFechaTexto = textoPdfInterno.match(
      /(?:Fecha\s+de\s+Emisi[oó]n|Fecha\s+Comprobante|Fecha)?[:\s]*(\d{1,2})\s+de\s+(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)\s+de\s+(20\d{2})/i
    );
    if (matchFechaTexto) {
      const dia = matchFechaTexto[1].padStart(2, '0');
      const mes = MESES_ES[matchFechaTexto[2].toLowerCase()];
      const anio = matchFechaTexto[3];
      if (mes && Number(dia) >= 1 && Number(dia) <= 31) {
        fechaDetectada = `${anio}-${mes}-${dia}`;
      }
    }

    if (!fechaDetectada) {
      const matchFechaEtiqueta = textoPdfInterno.match(
        /(?:Fecha\s+de\s+Emisi[oó]n|Fecha\s+Comprobante|Fecha)[^\d]{0,10}(\d{1,2})\s*[\/\-]\s*(\d{1,2})\s*[\/\-]\s*(20\d{2}|\d{2})\b/i
      );
      if (matchFechaEtiqueta) {
        const dia = matchFechaEtiqueta[1].padStart(2, '0');
        const mes = matchFechaEtiqueta[2].padStart(2, '0');
        const anio =
          matchFechaEtiqueta[3].length === 2
            ? `20${matchFechaEtiqueta[3]}`
            : matchFechaEtiqueta[3];
        if (Number(mes) >= 1 && Number(mes) <= 12 && Number(dia) >= 1 && Number(dia) <= 31) {
          fechaDetectada = `${anio}-${mes}-${dia}`;
        }
      }
    }

    if (!fechaDetectada) {
      const encabezado = textoPdfInterno.slice(0, 1000);
      const todasFechas = [
        ...encabezado.matchAll(/\b(\d{1,2})\s*[\/\-]\s*(\d{1,2})\s*[\/\-]\s*(20\d{2}|\d{2})\b/g),
      ];
      const candidatas: string[] = [];

      for (const m of todasFechas) {
        const idx = m.index || 0;
        const previo = encabezado.slice(Math.max(0, idx - 45), idx).toLowerCase();
        const posterior = encabezado
          .slice(idx, Math.min(encabezado.length, idx + 45))
          .toLowerCase();

        if (
          previo.includes('inicio') ||
          previo.includes('actividades') ||
          previo.includes('act.') ||
          previo.includes('cae') ||
          previo.includes('vto') ||
          posterior.includes('inicio') ||
          posterior.includes('actividades')
        ) {
          continue;
        }

        const dia = m[1].padStart(2, '0');
        const mes = m[2].padStart(2, '0');
        const anio = m[3].length === 2 ? `20${m[3]}` : m[3];
        if (Number(mes) >= 1 && Number(mes) <= 12 && Number(dia) >= 1 && Number(dia) <= 31) {
          candidatas.push(`${anio}-${mes}-${dia}`);
        }
      }

      if (candidatas.length > 0) {
        candidatas.sort((a, b) => b.localeCompare(a));
        fechaDetectada = candidatas[0];
      }
    }

    if (!fechaDetectada) {
      const matchNombreFecha = nombreArchivo.match(/(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})/);
      if (matchNombreFecha) {
        const dia = matchNombreFecha[1].padStart(2, '0');
        const mes = matchNombreFecha[2].padStart(2, '0');
        const anio =
          matchNombreFecha[3].length === 2
            ? `20${matchNombreFecha[3]}`
            : matchNombreFecha[3];
        if (Number(mes) >= 1 && Number(mes) <= 12 && Number(dia) >= 1 && Number(dia) <= 31) {
          fechaDetectada = `${anio}-${mes}-${dia}`;
        }
      }
    }

    let nroFactura: string | null = null;
    const cabeceraPdf = textoPdfInterno.slice(0, 1500);

    const matchAfipDirecto = cabeceraPdf.match(
      /Punto\s+de\s+Venta[:\s]*(\d{4,5})[\s\S]{0,120}?Comp\.?\s*Nro\.?[:\s]*(\d{6,8})/i
    );
    if (matchAfipDirecto) {
      nroFactura = `${matchAfipDirecto[1].padStart(5, '0')}-${matchAfipDirecto[2].padStart(8, '0')}`;
    }

    if (!nroFactura) {
      const matchParAfipSeparado = cabeceraPdf.match(/\b(\d{5})\s+(\d{8})\b/);
      if (matchParAfipSeparado) {
        nroFactura = `${matchParAfipSeparado[1]}-${matchParAfipSeparado[2]}`;
      }
    }

    if (!nroFactura) {
      const matchPv = cabeceraPdf.match(/Punto\s+de\s+Venta[:\s]*(\d{4,5})\b/i);
      const matchComp = cabeceraPdf.match(/Comp\.?\s*Nro\.?[:\s]*(\d{6,8})\b/i);
      if (matchPv && matchComp) {
        nroFactura = `${matchPv[1].padStart(5, '0')}-${matchComp[1].padStart(8, '0')}`;
      }
    }

    if (!nroFactura) {
      const matchComprobante = textoPdfInterno.match(
        /(?:Factura\s*[ABC]?\s*(?:N[°ºo.]*)?|Comprobante\s*(?:N[°ºo.]*)?|NRO\.?|N[°ºo.]\s*)[:\s]*(\d{4,5}\s*[-–]\s*\d{6,8})/i
      );
      if (matchComprobante) {
        nroFactura = matchComprobante[1].replace(/\s+/g, '').replace('–', '-');
      } else {
        const matchGenericoPdf = textoPdfInterno.match(/\b(\d{4,5})\s*[-–]\s*(\d{6,8})\b/);
        if (matchGenericoPdf) {
          nroFactura = `${matchGenericoPdf[1].padStart(5, '0')}-${matchGenericoPdf[2].padStart(8, '0')}`;
        }
      }
    }

    if (!nroFactura) {
      const matchNombreOc = nombreArchivo.match(/\b(OC-\d{4}-\d{1,5}|\d{4,5}-\d{6,8})\b/i);
      if (matchNombreOc) nroFactura = matchNombreOc[1];
    }

    let montoDetectado = 0;

    const regexEtiquetaNeto =
      /(?:Importe\s+Neto\s+Gravado|Neto\s+Gravado|Total\s+Neto|Subtotal(?:\s+Neto)?)[:\s]*\$?\s*(\d{1,3}(?:[.,]\d{3})*[.,]\d{2}|\d+[.,]\d{2})/gi;
    const candidatosEtiqueta: number[] = [];
    let mNeto: RegExpExecArray | null;
    while ((mNeto = regexEtiquetaNeto.exec(textoPdfInterno)) !== null) {
      const val = parsearMontoFlexible(mNeto[1]);
      if (val > 0) candidatosEtiqueta.push(val);
    }

    if (candidatosEtiqueta.length > 0) {
      montoDetectado = Math.max(...candidatosEtiqueta);
    }

    if (montoDetectado === 0) {
      const zonaInferior = textoPdfInterno.slice(Math.floor(textoPdfInterno.length * 0.35));
      const regexMontos = /\$?\s*(\d{1,3}(?:[.,]\d{3})*[.,]\d{2}|\d+[.,]\d{2})/g;
      const todosMontos: number[] = [];
      let m: RegExpExecArray | null;
      while ((m = regexMontos.exec(zonaInferior)) !== null) {
        const val = parsearMontoFlexible(m[1]);
        if (val > 0) todosMontos.push(val);
      }

      const tieneDiscriminacionIva = /\b(?:subtotal|neto\s+gravado|total\s+neto|i\.?v\.?a\.?)\b/i.test(
        textoPdfInterno
      );

      if (todosMontos.length > 0) {
        const conteo = new Map<number, number>();
        for (const v of todosMontos) {
          conteo.set(v, (conteo.get(v) || 0) + 1);
        }
        const repetidos = [...conteo.entries()]
          .filter(([, cant]) => cant >= 2)
          .sort((a, b) => b[0] - a[0]);

        const unicosDesc = [...new Set(todosMontos)].sort((a, b) => b - a);
        const totalConIva = unicosDesc[0];

        if (tieneDiscriminacionIva && unicosDesc.length >= 2) {
          if (repetidos.length > 0 && repetidos[0][0] < totalConIva) {
            montoDetectado = repetidos[0][0];
          } else {
            montoDetectado = unicosDesc[1];
          }
        } else {
          montoDetectado = totalConIva;
        }
      }
    }

    const importeFormateado =
      montoDetectado > 0
        ? montoDetectado.toLocaleString('es-AR', {
            minimumFractionDigits: montoDetectado % 1 === 0 ? 0 : 2,
            maximumFractionDigits: 2,
          })
        : null;

    const monedaDetectada: 'ARS' | 'USD' | null =
      /\b(?:USD|U\$S|DOLARES|DÓLARES)\b/i.test(textoPdfInterno) ? 'USD' : null;

    let proveedorSugerido: string | null = null;
    const matchRazonSocial = textoPdfInterno
      .slice(0, 800)
      .match(
        /(?:de\s+)?([A-ZÁÉÍÓÚÑ][A-ZÁÉÍÓÚÑ0-9\s.&]{3,40}\s+(?:S\.?A\.?|S\.?R\.?L\.?|S\.?A\.?S\.?))/
      );
    if (
      matchRazonSocial &&
      !matchRazonSocial[1].toUpperCase().includes('MB ARQUITECTURA')
    ) {
      proveedorSugerido = matchRazonSocial[1].trim();
    }

    if (!proveedorSugerido) {
      proveedorSugerido =
        nombreArchivo
          .replace(/^\d{1,2}[\/\-]\d{1,2}\s*/, '')
          .replace(/[_-]+/g, ' ')
          .trim() || null;
    }

    const nombreLimpio = nombreArchivo.replace(/[_-]+/g, ' ').trim();

    return {
      importe: importeFormateado,
      nroFactura,
      fechaDetectada,
      cuitDetectado,
      proveedorSugerido,
      conceptoSugerido: nombreLimpio.length > 2 ? nombreLimpio : null,
      monedaDetectada,
      textoCompleto: textoPdfInterno,
    };
  } catch {
    return {
      importe: null,
      nroFactura: null,
      fechaDetectada: null,
      cuitDetectado: null,
      proveedorSugerido: null,
      conceptoSugerido: null,
      monedaDetectada: null,
      textoCompleto: '',
    };
  }
}

export async function extraerItemsPresupuestoPdf(file: File): Promise<{
  items: ItemPresupuestoDetectado[];
  impuestos: ImpuestosPresupuestoDetectados;
  cuitDetectado: string | null;
  proveedorSugerido: string | null;
  fechaDetectada: string | null;
  nroPresupuesto: string | null;
  monedaDetectada: 'ARS' | 'USD' | null;
  condicionesPago: string | null;
}> {
  try {
    const base = await extraerDatosFacturaPdf(file);
    const { lineas, textoPlano } = await extraerLineasYTextoPdf(file);

    let nroPresupuesto = base.nroFactura;
    const matchPres = textoPlano.match(
      /(?:Presupuesto|Cotizaci[oó]n|Proforma)\s*(?:N[°ºo.]*)?[:\s#]*([A-Z0-9\-]{2,18})/i
    );
    if (matchPres) {
      nroPresupuesto = matchPres[1].trim();
    }

    let condicionesPago: string | null = null;
    const matchCond = textoPlano.match(
      /(?:Condici[oó]n\s+de\s+pago|Forma\s+de\s+pago|Validez)[:\s]*([^\n.;]{4,70})/i
    );
    if (matchCond) {
      condicionesPago = matchCond[1].trim();
    }

    // Extraer impuestos del pie del presupuesto (IVA 21%, IVA 10.5%, Percepciones IIBB, Retenciones)
    const impuestos: ImpuestosPresupuestoDetectados = {
      iva21: 0,
      iva105: 0,
      iibb: 0,
      retenciones: 0,
      otrosImpuestos: 0,
    };

    const mIva21 = textoPlano.match(
      /I\.?V\.?A\.?\s*21\s*%?\s*[:\s$]*(\d{1,3}(?:[.,]\d{3})*[.,]\d{2}|\d+[.,]\d{2})/i
    );
    if (mIva21) impuestos.iva21 = parsearMontoFlexible(mIva21[1]);

    const mIva105 = textoPlano.match(
      /I\.?V\.?A\.?\s*10[.,]5\s*%?\s*[:\s$]*(\d{1,3}(?:[.,]\d{3})*[.,]\d{2}|\d+[.,]\d{2})/i
    );
    if (mIva105) impuestos.iva105 = parsearMontoFlexible(mIva105[1]);

    const mIibb = textoPlano.match(
      /(?:Percepci[oó]n\s+)?(?:I\.?I\.?B\.?B\.?|Ingresos\s+Brutos)[^\d]{0,12}(\d{1,3}(?:[.,]\d{3})*[.,]\d{2}|\d+[.,]\d{2})/i
    );
    if (mIibb) impuestos.iibb = parsearMontoFlexible(mIibb[1]);

    const mRet = textoPlano.match(
      /(?:Retenci[oó]n(?:es)?|Percepci[oó]n\s+IVA|Impuestos\s+Internos)[^\d]{0,15}(\d{1,3}(?:[.,]\d{3})*[.,]\d{2}|\d+[.,]\d{2})/i
    );
    if (mRet) impuestos.retenciones = parsearMontoFlexible(mRet[1]);

    const palabrasIgnorar =
      /^(?:cant\.?|c[oó]digo|descripci[oó]n|unidad|unit\.?|subtotal|total|i\.?v\.?a\.?|percepci[oó]n|ingresos\s+brutos|retenci[oó]n|descuento|bonificaci[oó]n|neto\s+gravado|cae|vencimiento|vto|cuit|tel[eé]fono|direcci[oó]n|fecha|presupuesto|cotizaci[oó]n|cliente|se[nñ]or)/i;

    const items: ItemPresupuestoDetectado[] = [];

    for (let i = 0; i < lineas.length; i++) {
      const linea = lineas[i];
      if (linea.length < 6 || palabrasIgnorar.test(linea)) continue;

      const montosLinea = [
        ...linea.matchAll(/\$?\s*(\d{1,3}(?:[.,]\d{3})*[.,]\d{2}|\d+[.,]\d{2})/g),
      ]
        .map((m) => ({
          raw: m[0],
          val: parsearMontoFlexible(m[1]),
          index: m.index || 0,
        }))
        .filter((m) => m.val > 0);

      if (montosLinea.length === 0) continue;

      // Detectar cantidad al inicio de la fila
      const matchCantInicio = linea.match(/^\s*(\d+(?:[.,]\d{1,2})?)\s+(.+)$/);

      let cantidad = 1;
      let unidad = 'C/U';
      let textoRestante = linea;

      if (matchCantInicio) {
        const cantParsed = parseFloat(matchCantInicio[1].replace(',', '.'));
        if (!isNaN(cantParsed) && cantParsed > 0 && cantParsed < 100000) {
          cantidad = cantParsed;
          textoRestante = matchCantInicio[2];
        }
      }

      // Detectar unidad en cualquier parte del renglón (ej: C/U, MTS, UN, M2, KG, BOLSA)
      const matchUnidad = textoRestante.match(
        /\b(C\/U|MTS?|M2|M²|M3|M³|ML|UN|U\.|KG|TN|LTS?|BOLSAS?|CAJAS?|ROLLOS?|PLACAS?|BARRAS?|PZA|GL)\b/i
      );
      if (matchUnidad) {
        unidad = matchUnidad[1].toUpperCase();
      }

      // Cortar el texto antes del primer monto numérico para evitar que queden fragmentos como "C/U 2 289"
      const primerMontoIdx = textoRestante.search(/\$?\s*\d{1,3}(?:[.,]\d{3})*[.,]\d{2}|\d+[.,]\d{2}/);
      let descripcionBruta =
        primerMontoIdx > 0 ? textoRestante.slice(0, primerMontoIdx) : textoRestante;

      let descripcion = descripcionBruta
        .replace(/\b(C\/U|MTS?|M2|M²|M3|M³|ML|UN|U\.|KG|TN|LTS?|BOLSAS?|CAJAS?|ROLLOS?|PLACAS?|BARRAS?|PZA|GL)\b/gi, '')
        .replace(/\b(?:U\$S|USD|ARS)\b/gi, '')
        .replace(/\s{2,}/g, ' ')
        .replace(/^[\-\–\•\.\:\s]+|[\-\–\•\.\:\s]+$/g, '')
        .trim();

      if (descripcion.length < 3 || palabrasIgnorar.test(descripcion)) continue;

      let precioUnitario = 0;
      let subtotal = 0;

      if (montosLinea.length >= 2) {
        const ultimo = montosLinea[montosLinea.length - 1].val;
        const anteultimo = montosLinea[montosLinea.length - 2].val;
        if (Math.abs(anteultimo * cantidad - ultimo) <= Math.max(2, ultimo * 0.03)) {
          precioUnitario = anteultimo;
          subtotal = ultimo;
        } else {
          subtotal = ultimo;
          precioUnitario = Math.round((subtotal / cantidad) * 100) / 100;
        }
      } else {
        const unico = montosLinea[0].val;
        if (cantidad > 1) {
          precioUnitario = unico;
          subtotal = Math.round(unico * cantidad * 100) / 100;
        } else {
          precioUnitario = unico;
          subtotal = unico;
        }
      }

      if (subtotal > 0) {
        items.push({
          id: `item-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
          cantidad,
          unidad,
          descripcion,
          precioUnitario,
          subtotal,
        });
      }
    }

    return {
      items,
      impuestos,
      cuitDetectado: base.cuitDetectado,
      proveedorSugerido: base.proveedorSugerido,
      fechaDetectada: base.fechaDetectada,
      nroPresupuesto,
      monedaDetectada: base.monedaDetectada,
      condicionesPago,
    };
  } catch {
    return {
      items: [],
      impuestos: { iva21: 0, iva105: 0, iibb: 0, retenciones: 0, otrosImpuestos: 0 },
      cuitDetectado: null,
      proveedorSugerido: null,
      fechaDetectada: null,
      nroPresupuesto: null,
      monedaDetectada: null,
      condicionesPago: null,
    };
  }
}