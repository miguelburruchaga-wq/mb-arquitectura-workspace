function numATextoArg(n: number): string {
  if (!n) return '0,00';
  return n.toLocaleString('es-AR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function imprimirOrdenCompraDocumento(datos: {
  nroOc: string;
  fecha: string;
  nroPresupuestoRef?: string;
  proyectoTexto?: string;
  razonSocial?: string;
  cuit?: string;
  condicionIva?: string;
  domicilio?: string;
  emailProveedor?: string;
  contactoProveedor?: string;
  moneda: string;
  items: {
    cantidad: number;
    unidad: string;
    descripcion: string;
    precioUnitario: number;
    subtotal: number;
  }[];
  subtotalNeto: number;
  costoFlete?: number;
  impuestos?: {
    iva21?: number;
    iva105?: number;
    iibb?: number;
    retenciones?: number;
    otrosImpuestos?: number;
  };
  totalOrdenCompra: number;
  formaPago?: string;
  validezOferta?: string;
  modalidadFlete?: string;
  lugarEntrega?: string;
  observacionesComerciales?: string;
  solicitadoPor?: string;
  autorizadoPor?: string;
}) {
  const ventana = window.open('', '_blank', 'width=1000,height=850');
  if (!ventana) return;

  const moneda = datos.moneda || 'ARS';
  const imp = datos.impuestos || {};
  const costoFlete = Number(datos.costoFlete || 0);

  const filasItems = (datos.items || [])
    .filter((it) => String(it.descripcion || '').trim())
    .map(
      (it, idx) => `
      <tr style="background:${idx % 2 === 1 ? '#f9fafb' : '#ffffff'};">
        <td style="border-bottom:1px solid #e5e7eb;padding:3px 5px;text-align:center;color:#6b7280;">${
          idx + 1
        }</td>
        <td style="border-bottom:1px solid #e5e7eb;padding:3px 5px;text-align:right;font-weight:700;">${
          it.cantidad
        }</td>
        <td style="border-bottom:1px solid #e5e7eb;padding:3px 6px;">${it.descripcion}</td>
        <td style="border-bottom:1px solid #e5e7eb;padding:3px 5px;text-align:center;color:#374151;">${
          it.unidad
        }</td>
        <td style="border-bottom:1px solid #e5e7eb;padding:3px 5px;text-align:right;">${numATextoArg(
          Number(it.precioUnitario || 0)
        )}</td>
        <td style="border-bottom:1px solid #e5e7eb;padding:3px 5px;text-align:right;font-weight:700;">${numATextoArg(
          Number(it.subtotal || 0)
        )}</td>
      </tr>
    `
    )
    .join('');

  const filasImpuestosHtml = [
    { label: 'Subtotal Neto Materiales', val: Number(datos.subtotalNeto || 0), siempre: true },
    { label: 'Flete / Envío', val: costoFlete, siempre: false },
    { label: 'I.V.A. 21 %', val: Number(imp.iva21 || 0), siempre: false },
    { label: 'I.V.A. 10,5 %', val: Number(imp.iva105 || 0), siempre: false },
    { label: 'Percepciones IIBB', val: Number(imp.iibb || 0), siempre: false },
    { label: 'Retenciones / Perc. IVA', val: Number(imp.retenciones || 0), siempre: false },
    { label: 'Otros Impuestos', val: Number(imp.otrosImpuestos || 0), siempre: false },
  ]
    .filter((f) => f.siempre || f.val > 0)
    .map(
      (f) => `
      <div style="display:flex;justify-content:space-between;padding:2px 0;font-size:9.5px;">
        <span style="font-weight:${f.siempre ? '800' : '600'};color:#111827;">${f.label}</span>
        <span style="font-weight:${f.siempre ? '800' : '600'};color:#111827;">${moneda} $ ${numATextoArg(
        f.val
      )}</span>
      </div>
    `
    )
    .join('');

  const logoMbSvg = `
    <svg width="78" height="62" viewBox="0 0 220 175" xmlns="http://www.w3.org/2000/svg" style="display:block;flex-shrink:0;">
      <rect x="6" y="6" width="13" height="114" fill="#E5D100" />
      <polygon points="19,6 27,6 63,96 99,6 113,6 113,120 100,120 100,32 67,114 58,114 25,32 25,120 19,120" fill="#4A4A48" />
      <rect x="125" y="6" width="13" height="114" fill="#E5D100" />
      <path d="M138,6 H176 C198,6 210,18 210,36 C210,50 202,58 190,62 C205,66 214,76 214,91 C214,110 200,120 177,120 H138 V108 H176 C192,108 200,101 200,90 C200,78 191,71 174,71 H138 V59 H173 C189,59 197,52 197,38 C197,25 189,18 174,18 H138 Z" fill="#4A4A48" />
      <text x="110" y="146" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="21.5" font-weight="300" letter-spacing="1.2" fill="#4A4A48">ARQUITECTURA S.A.</text>
      <text x="110" y="167" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="14.5" font-weight="600" fill="#4A4A48">Diseño y Construcción</text>
    </svg>
  `;

  const fechaFmt = String(datos.fecha || '').includes('-')
    ? datos.fecha.split('-').reverse().join('/')
    : datos.fecha || '—';

  ventana.document.write(`
    <html>
      <head>
        <title></title>
        <style>
          @page {
            size: A4;
            margin: 0;
          }
          html, body {
            margin: 0;
            padding: 0;
            font-family: Arial, Helvetica, sans-serif;
            color: #111827;
            font-size: 9.5px;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          .hoja-a4 {
            box-sizing: border-box;
            width: 210mm;
            min-height: 297mm;
            padding: 11mm 13mm 28mm 13mm;
            position: relative;
            display: flex;
            flex-direction: column;
            justify-content: space-between;
          }
          table {
            width: 100%;
            border-collapse: collapse;
            margin-top: 8px;
          }
          .pie-institucional {
            position: fixed;
            bottom: 10mm;
            left: 10mm;
            right: 10mm;
            background: #9CA3AF;
            color: #F3F4F6;
            border-radius: 6px;
            padding: 7px 14px;
            display: flex;
            justify-content: flex-end;
            align-items: center;
            gap: 28px;
            font-size: 9px;
            font-weight: 700;
            letter-spacing: 0.3px;
          }
        </style>
      </head>
      <body>
        <div class="hoja-a4">
          <div>
            <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:3px solid #E5D100;padding-bottom:8px;">
              <div style="display:flex;align-items:center;gap:14px;">
                ${logoMbSvg}
                <div style="border-left:1.5px solid #e5e7eb;padding-left:12px;">
                  <div style="display:flex;align-items:center;gap:8px;">
                    <h1 style="margin:0;font-size:17px;font-weight:900;letter-spacing:0.4px;color:#4A4A48;">ORDEN DE COMPRA</h1>
                    <span style="background:#FEF9C3;border:1px solid #E5D100;color:#4A4A48;font-size:8px;font-weight:800;padding:1.5px 6px;border-radius:4px;">DOCUMENTO OFICIAL</span>
                  </div>
                  <p style="margin:3px 0 0;font-size:10.5px;font-weight:800;color:#111827;">MB Arquitectura SA</p>
                  <p style="margin:1px 0 0;font-size:8.5px;color:#4b5563;">CUIT: 30-71624594-9 · Berazategui, Buenos Aires</p>
                </div>
              </div>

              <div style="text-align:right;background:#FEFCE8;border:1.5px solid #E5D100;border-radius:8px;padding:6px 10px;">
                <div style="font-size:14px;font-weight:900;color:#4A4A48;">N° ${datos.nroOc}</div>
                <div style="margin-top:2px;font-size:9px;">Fecha: <strong>${fechaFmt}</strong></div>
                ${
                  datos.nroPresupuestoRef
                    ? `<div style="font-size:9px;">Ref. Presupuesto: <strong>${datos.nroPresupuestoRef}</strong></div>`
                    : ''
                }
                <div style="font-size:9px;">Obra: <strong>${
                  datos.proyectoTexto || 'General del Estudio'
                }</strong></div>
              </div>
            </div>

            <div style="margin-top:8px;border:1px solid #d1d5db;border-left:4px solid #E5D100;border-radius:6px;padding:7px 10px;background:#f9fafb;">
              <div style="font-size:8px;font-weight:800;text-transform:uppercase;color:#4A4A48;margin-bottom:4px;letter-spacing:0.5px;">Datos del Proveedor</div>
              <div style="display:grid;grid-template-columns:1.2fr 1fr;gap:2.5px 14px;font-size:9px;">
                <div><strong>Razón Social:</strong> ${datos.razonSocial || '—'}</div>
                <div><strong>CUIT:</strong> ${datos.cuit || '—'}</div>
                <div><strong>Condición IVA:</strong> ${datos.condicionIva || '—'}</div>
                <div><strong>Contacto / Tel.:</strong> ${datos.contactoProveedor || '—'}</div>
                <div><strong>Domicilio:</strong> ${datos.domicilio || '—'}</div>
                <div><strong>E-mail:</strong> ${datos.emailProveedor || '—'}</div>
              </div>
            </div>

            <table>
              <thead>
                <tr style="background:#4A4A48;color:#ffffff;font-size:8.5px;border-bottom:2px solid #E5D100;">
                  <th style="padding:4.5px 5px;width:26px;text-align:center;border-top-left-radius:5px;">#</th>
                  <th style="padding:4.5px 5px;width:48px;text-align:right;">CANT.</th>
                  <th style="padding:4.5px 6px;text-align:left;">DESCRIPCIÓN / MATERIAL</th>
                  <th style="padding:4.5px 5px;width:48px;text-align:center;">UNIDAD</th>
                  <th style="padding:4.5px 5px;width:82px;text-align:right;">UNIT. (${moneda})</th>
                  <th style="padding:4.5px 5px;width:88px;text-align:right;border-top-right-radius:5px;">TOTAL (${moneda})</th>
                </tr>
              </thead>
              <tbody style="font-size:8.5px;">
                ${filasItems}
              </tbody>
            </table>

            <div style="margin-top:10px;display:flex;justify-content:space-between;align-items:flex-start;gap:14px;">
              <div style="flex:1;border:1px solid #e5e7eb;border-radius:6px;padding:7px 9px;background:#f9fafb;font-size:8.5px;color:#1f2937;">
                <div style="font-size:8px;font-weight:800;text-transform:uppercase;color:#4A4A48;margin-bottom:4px;letter-spacing:0.4px;">Condiciones Comerciales Acordadas</div>
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:3px 10px;">
                  <div><strong>Forma de pago:</strong> ${datos.formaPago || '—'}</div>
                  <div><strong>Validez de la oferta:</strong> ${datos.validezOferta || '—'}</div>
                  <div><strong>Costos de flete:</strong> ${datos.modalidadFlete || 'Incluido'}${
    costoFlete > 0 ? ` (${moneda} $${numATextoArg(costoFlete)})` : ''
  }</div>
                  <div><strong>Lugar de entrega:</strong> ${datos.lugarEntrega || 'A coordinar en obra'}</div>
                </div>
                ${
                  datos.observacionesComerciales
                    ? `<div style="margin-top:4px;padding-top:4px;border-top:1px dashed #d1d5db;"><strong>Observaciones:</strong> ${datos.observacionesComerciales}</div>`
                    : ''
                }
              </div>

              <div style="width:255px;border:1.5px solid #4A4A48;border-radius:8px;padding:7px 10px;background:#ffffff;flex-shrink:0;">
                ${filasImpuestosHtml}
                <div style="margin-top:5px;padding-top:5px;border-top:2px solid #E5D100;background:#FEF9C3;margin-left:-10px;margin-right:-10px;margin-bottom:-7px;padding-left:10px;padding-right:10px;padding-bottom:6px;border-bottom-left-radius:6px;border-bottom-right-radius:6px;display:flex;justify-content:space-between;align-items:center;">
                  <span style="font-size:11px;font-weight:900;color:#4A4A48;">TOTAL</span>
                  <span style="font-size:12px;font-weight:900;color:#111827;">${moneda} $ ${numATextoArg(
    Number(datos.totalOrdenCompra || 0)
  )}</span>
                </div>
              </div>
            </div>

            <div style="margin-top:10px;border:1px solid #e5e7eb;border-left:4px solid #4A4A48;border-radius:6px;padding:6px 10px;background:#ffffff;display:grid;grid-template-columns:1fr 1fr;gap:12px;font-size:8.5px;">
              <div>
                <div style="font-size:7.5px;font-weight:800;text-transform:uppercase;color:#6b7280;">Solicitado por</div>
                <div style="font-size:9.5px;font-weight:800;color:#111827;margin-top:2px;">${
                  datos.solicitadoPor || '—'
                }</div>
              </div>
              <div>
                <div style="font-size:7.5px;font-weight:800;text-transform:uppercase;color:#6b7280;">Autorizado por</div>
                <div style="font-size:9.5px;font-weight:800;color:#111827;margin-top:2px;">${
                  datos.autorizadoPor || '—'
                }</div>
              </div>
            </div>
          </div>
        </div>

        <div class="pie-institucional">
          <div>Calle 145 N°636 - Berazategui - Buenos Aires CP 1884</div>
          <div style="text-align:right;line-height:1.35;">
            <div>info@mbarquitectura.com.ar</div>
            <div>(011)20987166</div>
            <div>www.mbarquitectura.com.ar</div>
          </div>
        </div>

        <script>
          window.onload = function() {
            document.title = "";
            window.print();
          };
        </script>
      </body>
    </html>
  `);
  ventana.document.close();
}