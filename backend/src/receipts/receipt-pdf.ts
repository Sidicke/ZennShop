import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import { existsSync } from 'fs';
import { join } from 'path';

export type ReceiptSnapshot = {
  receiptNumber: string;
  issuedAt: string;
  orderReference: string;
  storeName: string;
  customerName: string;
  paymentMethod?: string;
  paymentReference?: string;
  items: { name: string; variant: string | null; quantity: number; unitPrice: string }[];
  subtotal: string;
  delivery: string;
  discount: string;
  total: string;
  isSpecimen?: boolean;
};

export type WithdrawalVoucherSnapshot = {
  voucherNumber: string;
  issuedAt: string;
  withdrawalId: string;
  boutiqueName: string;
  sellerName: string;
  sellerEmail: string;
  paymentDestination: string;
  amount: string;
  currency: string;
  statusCode: 'APPROVED_PENDING_EXTERNAL' | 'EXECUTED';
  statusLabel: string;
  journalReference: string;
  executionReference?: string | null;
  requestedAt: string;
  processedAt: string;
  isSpecimen?: boolean;
};

export type RefundVoucherSnapshot = {
  voucherNumber: string;
  issuedAt: string;
  refundId: string;
  orderReference: string;
  originalPaymentReference: string;
  boutiqueName: string;
  customerName: string;
  reason: string;
  resolutionText?: string | null;
  amount: string;
  currency: string;
  executionReference: string;
  statusCode: 'COMPLETED';
  statusLabel: string;
  isSpecimen?: boolean;
};

const PALETTE = {
  navy: '#070F1A',
  gold: '#C4B697',
  goldDeep: '#8A6D3B',
  ivory: '#FAF8F3',
  ivoryBorder: '#E5DCC6',
  white: '#FFFFFF',
  ink: '#0F172A',
  muted: '#475569',
  border: '#DCE3EC',
  emeraldBg: '#ECFDF5',
  emeraldText: '#065F46',
  emeraldBorder: '#A7F3D0',
  amberBg: '#FFFBEB',
  amberText: '#92400E',
  amberBorder: '#FCD34D',
  specimenBg: '#FEF2F2',
  specimenBorder: '#FCA5A5',
  specimenText: '#991B1B',
} as const;

const PAGE_WIDTH = 595.28; // A4 pt
const PAGE_HEIGHT = 841.89; // A4 pt
const MARGIN = 40;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2; // 515.28 pt

function formatFcfa(value: string | number): string {
  const num = Number(value);
  if (!Number.isFinite(num)) return `${value} FCFA`;
  const rounded = Math.round(num);
  const formatted = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 })
    .format(rounded)
    .replace(/\u202f|\u00a0/g, ' ');
  return `${formatted} FCFA`;
}

function formatUtcDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'UTC',
  }).format(d)} UTC`;
}

function formatUtcDateShort(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'UTC',
  }).format(d)} UTC`;
}

function loadAssets(doc: PDFKit.PDFDocument) {
  const assets = join(__dirname, '../../assets/receipts');
  const sansRegular = join(assets, 'Sans-Regular.ttf');
  const sansBold = join(assets, 'Sans-Bold.ttf');
  const manrope = join(assets, 'Manrope.ttf');
  const fraunces = join(assets, 'Fraunces.ttf');
  const logoDark = join(assets, 'logo-dark.png');
  const logoFallback = join(assets, 'logo.png');

  doc.registerFont('Body', existsSync(sansRegular) ? sansRegular : manrope);
  doc.registerFont('BodyBold', existsSync(sansBold) ? sansBold : existsSync(sansRegular) ? sansRegular : manrope);
  doc.registerFont('Display', existsSync(fraunces) ? fraunces : existsSync(sansBold) ? sansBold : manrope);

  return {
    logoPath: existsSync(logoDark) ? logoDark : logoFallback,
  };
}

function drawSpecimenWatermark(doc: PDFKit.PDFDocument) {
  doc.save();
  doc.rotate(-30, { origin: [PAGE_WIDTH / 2, PAGE_HEIGHT / 2] });
  doc
    .font('Display')
    .fontSize(74)
    .fillColor('#991B1B')
    .fillOpacity(0.055)
    .text('SPÉCIMEN', 50, PAGE_HEIGHT / 2 - 42, {
      width: PAGE_WIDTH - 100,
      align: 'center',
      lineBreak: false,
    });
  doc.restore();
  doc.fillOpacity(1);
}

function drawHeader(
  doc: PDFKit.PDFDocument,
  logoPath: string,
  opts: {
    eyebrow: string;
    title: string;
    badgeLabel: string;
    badgeTone: 'emerald' | 'amber';
    isSpecimen?: boolean;
  },
): number {
  const headerH = 92;
  doc.rect(0, 0, PAGE_WIDTH, headerH).fill(PALETTE.navy);
  doc.rect(0, headerH, PAGE_WIDTH, 2.5).fill(PALETTE.gold);

  // Logo officiel ZennShop (ivoire & or champagne)
  doc.image(logoPath, MARGIN, 23, { fit: [156, 46] });

  const rightX = 220;
  const rightW = PAGE_WIDTH - MARGIN - rightX;
  doc
    .font('BodyBold')
    .fontSize(7.3)
    .fillColor(PALETTE.gold)
    .text(opts.eyebrow.toUpperCase(), rightX, 18, {
      width: rightW,
      align: 'right',
      characterSpacing: 1.0,
      lineBreak: false,
    });

  doc
    .font('Display')
    .fontSize(16.5)
    .fillColor(PALETTE.white)
    .text(opts.title, rightX, 31, { width: rightW, align: 'right', lineBreak: false });

  // Pastille statut sémantique
  const pillText = opts.badgeLabel.toUpperCase();
  doc.font('BodyBold').fontSize(7.2);
  const pillW = Math.min(rightW, doc.widthOfString(pillText) + 22);
  const pillX = PAGE_WIDTH - MARGIN - pillW;
  const pillY = 61;
  const isAmber = opts.badgeTone === 'amber';
  doc
    .roundedRect(pillX, pillY, pillW, 18, 9)
    .fillAndStroke(
      isAmber ? PALETTE.amberBg : PALETTE.emeraldBg,
      isAmber ? PALETTE.amberBorder : PALETTE.emeraldBorder,
    );
  doc
    .fillColor(isAmber ? PALETTE.amberText : PALETTE.emeraldText)
    .text(pillText, pillX, pillY + 5, { width: pillW, align: 'center', lineBreak: false });

  let y = headerH + 16;

  if (opts.isSpecimen) {
    drawSpecimenWatermark(doc);
    doc
      .roundedRect(MARGIN, y, CONTENT_WIDTH, 24, 5)
      .fillAndStroke(PALETTE.specimenBg, PALETTE.specimenBorder);
    doc
      .font('BodyBold')
      .fontSize(7.6)
      .fillColor(PALETTE.specimenText)
      .text(
        'SPÉCIMEN — DOCUMENT FICTIF DE DÉMONSTRATION · AUCUNE VALEUR CONTRACTUELLE, COMPTABLE OU FISCALE',
        MARGIN + 8,
        y + 8,
        { width: CONTENT_WIDTH - 16, align: 'center', lineBreak: false },
      );
    y += 34;
  }

  return y;
}

function drawMetaStrip(
  doc: PDFKit.PDFDocument,
  y: number,
  cells: Array<{ label: string; value: string; width?: number }>,
): number {
  const stripH = 46;
  doc
    .roundedRect(MARGIN, y, CONTENT_WIDTH, stripH, 6)
    .fillAndStroke(PALETTE.ivory, PALETTE.ivoryBorder);

  const defaultW = CONTENT_WIDTH / cells.length;
  let cursorX = MARGIN;
  cells.forEach((cell, idx) => {
    const colW = cell.width ?? defaultW;
    if (idx > 0) {
      doc
        .moveTo(cursorX, y + 10)
        .lineTo(cursorX, y + stripH - 10)
        .strokeColor(PALETTE.ivoryBorder)
        .lineWidth(0.75)
        .stroke();
    }
    doc
      .font('BodyBold')
      .fontSize(6.8)
      .fillColor(PALETTE.goldDeep)
      .text(cell.label.toUpperCase(), cursorX + 10, y + 10, {
        width: colW - 18,
        characterSpacing: 0.6,
        lineBreak: false,
      });
    doc
      .font('BodyBold')
      .fontSize(8.4)
      .fillColor(PALETTE.navy)
      .text(cell.value, cursorX + 10, y + 24, {
        width: colW - 18,
        ellipsis: true,
        lineBreak: false,
      });
    cursorX += colW;
  });

  return y + stripH + 14;
}

function drawTwoColumnCards(
  doc: PDFKit.PDFDocument,
  y: number,
  left: { title: string; rows: Array<[string, string]> },
  right: { title: string; rows: Array<[string, string]> },
): number {
  const gap = 12;
  const cardW = (CONTENT_WIDTH - gap) / 2;
  const innerW = cardW - 24;

  // Mesure exacte de la hauteur nécessaire pour chaque carte (zéro chevauchement garanti)
  const measureCard = (rows: Array<[string, string]>) => {
    let h = 34;
    doc.font('Body').fontSize(8.2);
    for (const [k, v] of rows) {
      const lineH = doc.heightOfString(`${k} : ${v}`, { width: innerW, lineGap: 1.5 });
      h += Math.max(15, lineH + 4);
    }
    return h + 8;
  };

  const cardH = Math.max(measureCard(left.rows), measureCard(right.rows));

  [
    { x: MARGIN, data: left },
    { x: MARGIN + cardW + gap, data: right },
  ].forEach(({ x, data }) => {
    doc
      .roundedRect(x, y, cardW, cardH, 6)
      .fillAndStroke(PALETTE.white, PALETTE.border);
    doc
      .font('BodyBold')
      .fontSize(7.4)
      .fillColor(PALETTE.goldDeep)
      .text(data.title.toUpperCase(), x + 12, y + 11, {
        width: innerW,
        characterSpacing: 0.75,
        lineBreak: false,
      });
    doc
      .moveTo(x + 12, y + 25)
      .lineTo(x + cardW - 12, y + 25)
      .strokeColor(PALETTE.ivoryBorder)
      .lineWidth(0.75)
      .stroke();

    let rowY = y + 32;
    for (const [k, v] of data.rows) {
      doc.font('Body').fontSize(8.2);
      const lineH = doc.heightOfString(`${k} : ${v}`, { width: innerW, lineGap: 1.5 });
      doc
        .font('Body')
        .fillColor(PALETTE.muted)
        .text(`${k} : `, x + 12, rowY, { continued: true, width: innerW, lineGap: 1.5 });
      doc.font('BodyBold').fillColor(PALETTE.ink).text(v, { width: innerW, lineGap: 1.5 });
      rowY += Math.max(15, lineH + 4);
    }
  });

  return y + cardH + 16;
}

function drawVerificationFooter(
  doc: PDFKit.PDFDocument,
  yStart: number,
  qrBuffer: Buffer,
  opts: {
    documentNumber: string;
    legalDisclaimer: string;
    extraNotice?: string;
    isSpecimen?: boolean;
  },
) {
  let y = yStart;
  let noticeH = 0;
  if (opts.extraNotice) {
    doc.font('Body').fontSize(7.8);
    noticeH = doc.heightOfString(opts.extraNotice, { width: CONTENT_WIDTH - 24, lineGap: 2 }) + 18;
  }

  const boxH = 98;
  const needed = (noticeH ? noticeH + 10 : 0) + boxH;
  if (y + needed > PAGE_HEIGHT - 54) {
    doc.addPage();
    if (opts.isSpecimen) drawSpecimenWatermark(doc);
    y = MARGIN;
  }

  if (opts.extraNotice) {
    doc
      .roundedRect(MARGIN, y, CONTENT_WIDTH, noticeH, 6)
      .fillAndStroke(PALETTE.amberBg, PALETTE.amberBorder);
    doc
      .font('Body')
      .fontSize(7.8)
      .fillColor(PALETTE.amberText)
      .text(opts.extraNotice, MARGIN + 12, y + 9, { width: CONTENT_WIDTH - 24, lineGap: 2 });
    y += noticeH + 10;
  }

  doc
    .roundedRect(MARGIN, y, CONTENT_WIDTH, boxH, 6)
    .fillAndStroke(PALETTE.ivory, PALETTE.ivoryBorder);

  // Cadre QR code
  doc
    .roundedRect(MARGIN + 11, y + 11, 76, 76, 4)
    .fillAndStroke(PALETTE.white, PALETTE.border);
  doc.image(qrBuffer, MARGIN + 14, y + 14, { width: 70, height: 70 });

  const textX = MARGIN + 98;
  const textW = CONTENT_WIDTH - 110;
  doc
    .font('BodyBold')
    .fontSize(7.4)
    .fillColor(PALETTE.goldDeep)
    .text('VÉRIFICATION D’AUTHENTICITÉ & MENTIONS LÉGALES', textX, y + 12, {
      width: textW,
      characterSpacing: 0.65,
      lineBreak: false,
    });
  doc
    .font('BodyBold')
    .fontSize(8)
    .fillColor(PALETTE.navy)
    .text(
      `Scannez le QR code pour vérifier l'existence et le statut du document ${opts.documentNumber} (aucune donnée personnelle client n'est exposée).`,
      textX,
      y + 26,
      { width: textW, lineGap: 1.8 },
    );
  doc
    .font('Body')
    .fontSize(7.5)
    .fillColor(PALETTE.muted)
    .text(opts.legalDisclaimer, textX, y + 54, { width: textW, lineGap: 1.6 });

  // Pied de page institutionnel (strictement dans les marges pour ne jamais déclencher de page 2)
  const footY = PAGE_HEIGHT - 36;
  doc
    .moveTo(MARGIN, footY - 8)
    .lineTo(PAGE_WIDTH - MARGIN, footY - 8)
    .strokeColor(PALETTE.border)
    .lineWidth(0.6)
    .stroke();
  doc
    .font('Body')
    .fontSize(7.2)
    .fillColor(PALETTE.muted)
    .text(
      'ZennShop · Justificatif numérique de plateforme · contact@zennshop.com · Mentions exploitant & conformité e-MECeF en préproduction',
      MARGIN,
      footY - 2,
      { width: CONTENT_WIDTH, align: 'center', lineBreak: false },
    );
}

async function createQrBuffer(verificationUrl: string): Promise<Buffer> {
  return QRCode.toBuffer(verificationUrl, {
    errorCorrectionLevel: 'M',
    margin: 1,
    width: 220,
    color: { dark: PALETTE.navy, light: '#FFFFFF' },
  });
}

function createPdfStream(title: string, creationDate: Date) {
  const doc = new PDFDocument({
    size: 'A4',
    margins: { top: MARGIN, bottom: 20, left: MARGIN, right: MARGIN },
    info: { Title: title, Author: 'ZennShop', CreationDate: creationDate },
  });
  const chunks: Buffer[] = [];
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });
  return { doc, done };
}

/* ============================================================================
 * 1. REÇU DE PAIEMENT DE COMMANDE (PAYDUNYA CONFIRMÉ)
 * ============================================================================ */

export async function renderReceiptPdf(
  snapshot: ReceiptSnapshot,
  verificationUrl: string,
): Promise<Buffer> {
  const qr = await createQrBuffer(verificationUrl);
  const { doc, done } = createPdfStream(
    snapshot.isSpecimen ? 'SPÉCIMEN — Reçu de paiement ZennShop' : 'Reçu de paiement ZennShop',
    new Date(snapshot.issuedAt),
  );
  const { logoPath } = loadAssets(doc);

  let y = drawHeader(doc, logoPath, {
    eyebrow: 'Justificatif numérique de paiement',
    title: 'Reçu de paiement',
    badgeLabel: 'Paiement confirmé',
    badgeTone: 'emerald',
    isSpecimen: snapshot.isSpecimen,
  });

  y = drawMetaStrip(doc, y, [
    { label: 'N° de reçu', value: snapshot.receiptNumber, width: 170 },
    { label: 'Date d’émission', value: formatUtcDateShort(snapshot.issuedAt), width: 126 },
    { label: 'Commande', value: snapshot.orderReference, width: 142 },
    { label: 'Devise', value: 'FCFA (XOF)', width: 77.28 },
  ]);

  y = drawTwoColumnCards(
    doc,
    y,
    {
      title: 'Boutique vendeuse',
      rows: [
        ['Boutique', snapshot.storeName],
        ['Plateforme', 'ZennShop (mise en relation)'],
        ['Statut', 'Paiement vérifié'],
      ],
    },
    {
      title: 'Acheteur & règlement',
      rows: [
        ['Client', snapshot.customerName],
        ['Canal', snapshot.paymentMethod ?? 'PayDunya (confirmé)'],
        ['Réf. paiement', snapshot.paymentReference ?? 'Confirmé prestataire'],
      ],
    },
  );

  // Tableau des articles
  const colDescW = CONTENT_WIDTH - 44 - 96 - 104;
  const colQtyX = MARGIN + colDescW;
  const colUnitX = colQtyX + 44;
  const colLineX = colUnitX + 96;

  doc.roundedRect(MARGIN, y, CONTENT_WIDTH, 24, 4).fill(PALETTE.navy);
  doc.font('BodyBold').fontSize(7.4).fillColor(PALETTE.gold);
  doc.text('ARTICLE / DÉSIGNATION', MARGIN + 10, y + 8, { width: colDescW - 14, lineBreak: false });
  doc.text('QTÉ', colQtyX, y + 8, { width: 40, align: 'center', lineBreak: false });
  doc.text('PRIX UNITAIRE', colUnitX, y + 8, { width: 92, align: 'right', lineBreak: false });
  doc.text('MONTANT', colLineX, y + 8, { width: 94, align: 'right', lineBreak: false });
  y += 26;

  snapshot.items.forEach((item, index) => {
    const label = item.variant ? `${item.name} — ${item.variant}` : item.name;
    const lineTotal = Number(item.unitPrice) * item.quantity;
    doc.font('Body').fontSize(8.5);
    const descH = doc.heightOfString(label, { width: colDescW - 16, lineGap: 1.5 });
    const rowH = Math.max(26, descH + 14);

    if (y + rowH > PAGE_HEIGHT - 175) {
      doc.addPage();
      if (snapshot.isSpecimen) drawSpecimenWatermark(doc);
      y = MARGIN;
    }

    if (index % 2 === 1) {
      doc.rect(MARGIN, y, CONTENT_WIDTH, rowH).fill(PALETTE.ivory);
    }
    doc
      .moveTo(MARGIN, y + rowH)
      .lineTo(MARGIN + CONTENT_WIDTH, y + rowH)
      .strokeColor(PALETTE.border)
      .lineWidth(0.5)
      .stroke();

    doc.font('Body').fontSize(8.5).fillColor(PALETTE.ink);
    doc.text(label, MARGIN + 10, y + 7, { width: colDescW - 16, lineGap: 1.5 });
    doc.text(String(item.quantity), colQtyX, y + 7, { width: 40, align: 'center', lineBreak: false });
    doc.text(formatFcfa(item.unitPrice), colUnitX, y + 7, { width: 92, align: 'right', lineBreak: false });
    doc.font('BodyBold').fillColor(PALETTE.navy).text(formatFcfa(lineTotal), colLineX, y + 7, {
      width: 94,
      align: 'right',
      lineBreak: false,
    });
    y += rowH;
  });

  // Bloc récapitulatif des totaux à droite
  y += 14;
  const hasDiscount = snapshot.discount !== '0.00' && Number(snapshot.discount) > 0;
  const totalsW = 248;
  const totalsX = PAGE_WIDTH - MARGIN - totalsW;
  const totalsH = hasDiscount ? 98 : 82;

  if (y + totalsH > PAGE_HEIGHT - 155) {
    doc.addPage();
    if (snapshot.isSpecimen) drawSpecimenWatermark(doc);
    y = MARGIN;
  }

  doc
    .roundedRect(totalsX, y, totalsW, totalsH, 6)
    .fillAndStroke(PALETTE.ivory, PALETTE.ivoryBorder);

  let ty = y + 11;
  const drawTotalRow = (label: string, val: string, isDiscount = false) => {
    doc.font('Body').fontSize(8.5).fillColor(isDiscount ? PALETTE.emeraldText : PALETTE.muted);
    doc.text(label, totalsX + 12, ty, { width: 118, lineBreak: false });
    doc.font('BodyBold').fillColor(isDiscount ? PALETTE.emeraldText : PALETTE.ink);
    doc.text(val, totalsX + 130, ty, { width: 106, align: 'right', lineBreak: false });
    ty += 16;
  };

  drawTotalRow('Sous-total articles', formatFcfa(snapshot.subtotal));
  drawTotalRow('Frais de livraison', Number(snapshot.delivery) === 0 ? 'Offerte' : formatFcfa(snapshot.delivery));
  if (hasDiscount) {
    drawTotalRow('Points fidélité', `− ${formatFcfa(snapshot.discount)}`, true);
  }

  doc
    .moveTo(totalsX + 12, ty + 2)
    .lineTo(totalsX + totalsW - 12, ty + 2)
    .strokeColor(PALETTE.gold)
    .lineWidth(1)
    .stroke();
  ty += 8;

  doc.font('BodyBold').fontSize(8.5).fillColor(PALETTE.navy).text('TOTAL PAYÉ', totalsX + 12, ty + 4, {
    width: 95,
    lineBreak: false,
  });
  doc
    .font('Display')
    .fontSize(14)
    .fillColor(PALETTE.navy)
    .text(formatFcfa(snapshot.total), totalsX + 105, ty, { width: 131, align: 'right', lineBreak: false });

  y += totalsH + 20;

  drawVerificationFooter(doc, y, qr, {
    documentNumber: snapshot.receiptNumber,
    legalDisclaimer:
      'Ce document est un reçu numérique de paiement émis après confirmation du prestataire de paiement. Il ne constitue pas une facture fiscale normalisée ni un document certifié e-MECeF. Toute facture fiscale relève des obligations légales de l’émetteur concerné.',
    isSpecimen: snapshot.isSpecimen,
  });

  doc.end();
  return done;
}

/* ============================================================================
 * 2. JUSTIFICATIF / ATTESTATION DE RETRAIT VENDEUR
 * ============================================================================ */

export async function renderWithdrawalVoucherPdf(
  snapshot: WithdrawalVoucherSnapshot,
  verificationUrl: string,
): Promise<Buffer> {
  const qr = await createQrBuffer(verificationUrl);
  const isExecuted = snapshot.statusCode === 'EXECUTED';
  const title = isExecuted ? 'Justificatif de retrait' : 'Attestation de retrait approuvé';
  const { doc, done } = createPdfStream(
    snapshot.isSpecimen ? `SPÉCIMEN — ${title} ZennShop` : `${title} ZennShop`,
    new Date(snapshot.issuedAt),
  );
  const { logoPath } = loadAssets(doc);

  let y = drawHeader(doc, logoPath, {
    eyebrow: 'Portefeuille vendeur · Justificatif de retrait',
    title,
    badgeLabel: isExecuted ? 'Retrait exécuté' : 'Approuvé · Virement en attente',
    badgeTone: isExecuted ? 'emerald' : 'amber',
    isSpecimen: snapshot.isSpecimen,
  });

  y = drawMetaStrip(doc, y, [
    { label: 'N° justificatif', value: snapshot.voucherNumber, width: 170 },
    { label: 'Date d’émission', value: formatUtcDateShort(snapshot.issuedAt), width: 126 },
    { label: 'Réf. demande', value: snapshot.withdrawalId, width: 142 },
    { label: 'Devise', value: 'FCFA (XOF)', width: 77.28 },
  ]);

  y = drawTwoColumnCards(
    doc,
    y,
    {
      title: 'Bénéficiaire / Boutique',
      rows: [
        ['Boutique', snapshot.boutiqueName],
        ['Titulaire', snapshot.sellerName],
        ['Contact', snapshot.sellerEmail],
      ],
    },
    {
      title: 'Détails de l’opération',
      rows: [
        ['Destination', snapshot.paymentDestination],
        ['Demande créée', formatUtcDateShort(snapshot.requestedAt)],
        ['Décision admin', formatUtcDateShort(snapshot.processedAt)],
      ],
    },
  );

  // Tableau comptable de l'opération de retrait
  doc.roundedRect(MARGIN, y, CONTENT_WIDTH, 24, 4).fill(PALETTE.navy);
  doc.font('BodyBold').fontSize(7.4).fillColor(PALETTE.gold);
  doc.text('OPÉRATION & TRAÇABILITÉ COMPTABLE', MARGIN + 10, y + 8, { width: 245, lineBreak: false });
  doc.text('RÉFÉRENCE JOURNAL', MARGIN + 260, y + 8, { width: 150, lineBreak: false });
  doc.text('MONTANT', PAGE_WIDTH - MARGIN - 104, y + 8, { width: 94, align: 'right', lineBreak: false });
  y += 26;

  const opDesc = isExecuted
    ? 'Décaissement de solde disponible vendeur — virement confirmé'
    : 'Réservation comptable et approbation interne du retrait vendeur';
  doc.font('Body').fontSize(8.4);
  const opH = Math.max(
    doc.heightOfString(opDesc, { width: 242, lineGap: 1.5 }),
    doc.heightOfString(snapshot.journalReference, { width: 148, lineGap: 1.5 }),
  );
  const rowH = Math.max(34, opH + 16);

  doc.rect(MARGIN, y, CONTENT_WIDTH, rowH).fill(PALETTE.ivory);
  doc
    .moveTo(MARGIN, y + rowH)
    .lineTo(MARGIN + CONTENT_WIDTH, y + rowH)
    .strokeColor(PALETTE.border)
    .lineWidth(0.5)
    .stroke();
  doc.font('Body').fontSize(8.4).fillColor(PALETTE.ink).text(opDesc, MARGIN + 10, y + 9, { width: 242, lineGap: 1.5 });
  doc.font('Body').fontSize(7.9).fillColor(PALETTE.muted).text(snapshot.journalReference, MARGIN + 260, y + 9, {
    width: 148,
    lineGap: 1.5,
  });
  doc
    .font('BodyBold')
    .fontSize(9)
    .fillColor(PALETTE.navy)
    .text(formatFcfa(snapshot.amount), PAGE_WIDTH - MARGIN - 104, y + 10, {
      width: 94,
      align: 'right',
      lineBreak: false,
    });
  y += rowH;

  if (snapshot.executionReference) {
    doc.rect(MARGIN, y, CONTENT_WIDTH, 26).fill(PALETTE.white);
    doc
      .moveTo(MARGIN, y + 26)
      .lineTo(MARGIN + CONTENT_WIDTH, y + 26)
      .strokeColor(PALETTE.border)
      .lineWidth(0.5)
      .stroke();
    doc.font('Body').fontSize(8.2).fillColor(PALETTE.muted);
    doc.text('Référence d’exécution prestataire', MARGIN + 10, y + 8, { width: 242, lineBreak: false });
    doc.font('BodyBold').fillColor(PALETTE.ink).text(snapshot.executionReference, MARGIN + 260, y + 8, {
      width: 240,
      lineBreak: false,
    });
    y += 26;
  }

  // Encadré montant total du retrait + statut à gauche sans chevauchement
  y += 16;
  const totalBoxW = 264;
  const totalBoxX = PAGE_WIDTH - MARGIN - totalBoxW;
  const leftW = CONTENT_WIDTH - totalBoxW - 18;

  doc
    .roundedRect(totalBoxX, y, totalBoxW, 58, 6)
    .fillAndStroke(PALETTE.ivory, PALETTE.ivoryBorder);
  doc
    .font('BodyBold')
    .fontSize(7.2)
    .fillColor(PALETTE.goldDeep)
    .text(
      isExecuted ? 'MONTANT VERSÉ CONFIRMÉ' : 'MONTANT APPROUVÉ (EN ATTENTE VIREMENT)',
      totalBoxX + 12,
      y + 10,
      { width: totalBoxW - 24, characterSpacing: 0.4, lineBreak: false },
    );
  doc
    .font('Display')
    .fontSize(16)
    .fillColor(PALETTE.navy)
    .text(formatFcfa(snapshot.amount), totalBoxX + 12, y + 27, {
      width: totalBoxW - 24,
      align: 'right',
      lineBreak: false,
    });

  // Colonne gauche : statut + date avec hauteur mesurée dynamiquement
  const statusLine = `Statut enregistré : ${snapshot.statusLabel}`;
  doc.font('BodyBold').fontSize(8.2).fillColor(PALETTE.ink).text(statusLine, MARGIN, y + 8, {
    width: leftW,
    lineGap: 2,
  });
  const statusH = doc.heightOfString(statusLine, { width: leftW, lineGap: 2 });
  doc
    .font('Body')
    .fontSize(7.9)
    .fillColor(PALETTE.muted)
    .text(`Émis le ${formatUtcDate(snapshot.issuedAt)}`, MARGIN, y + 12 + statusH, {
      width: leftW,
      lineBreak: false,
    });

  y += Math.max(66, statusH + 34) + 12;

  drawVerificationFooter(doc, y, qr, {
    documentNumber: snapshot.voucherNumber,
    extraNotice: isExecuted
      ? undefined
      : 'IMPORTANT — EXÉCUTION EXTERNE NON CONFIRMÉE : cette attestation confirme uniquement la validation administrative interne et la réservation du montant dans le journal comptable ZennShop. Elle ne prouve pas le virement effectif tant que la confirmation du prestataire de paiement n’est pas enregistrée.',
    legalDisclaimer:
      'Le portefeuille vendeur ZennShop constitue un outil de suivi comptable interne et ne constitue pas un compte bancaire ni un dépôt réglementé. Ce justificatif de retrait ne remplace pas une facture fiscale normalisée (e-MECeF).',
    isSpecimen: snapshot.isSpecimen,
  });

  doc.end();
  return done;
}

/* ============================================================================
 * 3. JUSTIFICATIF DE REMBOURSEMENT EFFECTUÉ
 * ============================================================================ */

export async function renderRefundVoucherPdf(
  snapshot: RefundVoucherSnapshot,
  verificationUrl: string,
): Promise<Buffer> {
  const qr = await createQrBuffer(verificationUrl);
  const { doc, done } = createPdfStream(
    snapshot.isSpecimen
      ? 'SPÉCIMEN — Justificatif de remboursement ZennShop'
      : 'Justificatif de remboursement ZennShop',
    new Date(snapshot.issuedAt),
  );
  const { logoPath } = loadAssets(doc);

  let y = drawHeader(doc, logoPath, {
    eyebrow: 'Justificatif numérique de restitution',
    title: 'Justificatif de remboursement',
    badgeLabel: 'Remboursement exécuté',
    badgeTone: 'emerald',
    isSpecimen: snapshot.isSpecimen,
  });

  y = drawMetaStrip(doc, y, [
    { label: 'N° justificatif', value: snapshot.voucherNumber, width: 170 },
    { label: 'Date d’émission', value: formatUtcDateShort(snapshot.issuedAt), width: 126 },
    { label: 'Commande d’origine', value: snapshot.orderReference, width: 132 },
    { label: 'Dossier', value: snapshot.refundId, width: 87.28 },
  ]);

  y = drawTwoColumnCards(
    doc,
    y,
    {
      title: 'Bénéficiaire du remboursement',
      rows: [
        ['Client', snapshot.customerName],
        ['Boutique', snapshot.boutiqueName],
        ['Statut', snapshot.statusLabel],
      ],
    },
    {
      title: 'Traçabilité financière',
      rows: [
        ['Paiement initial', snapshot.originalPaymentReference],
        ['Réf. exécution', snapshot.executionReference],
        ['Devise', 'FCFA (XOF)'],
      ],
    },
  );

  // Tableau détail du remboursement
  doc.roundedRect(MARGIN, y, CONTENT_WIDTH, 24, 4).fill(PALETTE.navy);
  doc.font('BodyBold').fontSize(7.4).fillColor(PALETTE.gold);
  doc.text('MOTIF & DÉCISION DE REMBOURSEMENT', MARGIN + 10, y + 8, { width: 350, lineBreak: false });
  doc.text('MONTANT RESTITUÉ', PAGE_WIDTH - MARGIN - 124, y + 8, {
    width: 114,
    align: 'right',
    lineBreak: false,
  });
  y += 26;

  const reasonBlock = snapshot.resolutionText
    ? `${snapshot.reason}\nDécision : ${snapshot.resolutionText}`
    : snapshot.reason;
  doc.font('Body').fontSize(8.4);
  const textH = doc.heightOfString(reasonBlock, { width: 355, lineGap: 2 });
  const rowH = Math.max(38, textH + 18);

  doc.rect(MARGIN, y, CONTENT_WIDTH, rowH).fill(PALETTE.ivory);
  doc
    .moveTo(MARGIN, y + rowH)
    .lineTo(MARGIN + CONTENT_WIDTH, y + rowH)
    .strokeColor(PALETTE.border)
    .lineWidth(0.5)
    .stroke();
  doc.font('Body').fontSize(8.4).fillColor(PALETTE.ink).text(reasonBlock, MARGIN + 10, y + 9, {
    width: 355,
    lineGap: 2,
  });
  doc
    .font('BodyBold')
    .fontSize(9.5)
    .fillColor(PALETTE.navy)
    .text(formatFcfa(snapshot.amount), PAGE_WIDTH - MARGIN - 124, y + 11, {
      width: 114,
      align: 'right',
      lineBreak: false,
    });

  y += rowH + 18;

  // Encadré Total remboursé
  const totalBoxW = 252;
  const totalBoxX = PAGE_WIDTH - MARGIN - totalBoxW;
  doc
    .roundedRect(totalBoxX, y, totalBoxW, 58, 6)
    .fillAndStroke(PALETTE.ivory, PALETTE.ivoryBorder);
  doc
    .font('BodyBold')
    .fontSize(7.3)
    .fillColor(PALETTE.goldDeep)
    .text('MONTANT TOTAL REMBOURSÉ', totalBoxX + 12, y + 10, {
      width: totalBoxW - 24,
      characterSpacing: 0.6,
      lineBreak: false,
    });
  doc
    .font('Display')
    .fontSize(16)
    .fillColor(PALETTE.navy)
    .text(formatFcfa(snapshot.amount), totalBoxX + 12, y + 27, {
      width: totalBoxW - 24,
      align: 'right',
      lineBreak: false,
    });

  doc
    .font('BodyBold')
    .fontSize(8.2)
    .fillColor(PALETTE.ink)
    .text('Opération confirmée et rapprochée', MARGIN, y + 10, { width: 235, lineBreak: false });
  doc
    .font('Body')
    .fontSize(7.9)
    .fillColor(PALETTE.muted)
    .text(formatUtcDate(snapshot.issuedAt), MARGIN, y + 26, { width: 235, lineBreak: false });

  y += 78;

  drawVerificationFooter(doc, y, qr, {
    documentNumber: snapshot.voucherNumber,
    legalDisclaimer:
      'Ce justificatif atteste l’exécution effective du remboursement enregistré sur la plateforme ZennShop après confirmation de l’opération financière. Il ne constitue pas un avoir fiscal normalisé (e-MECeF) ; toute régularisation fiscale relève des obligations légales de l’émetteur de la facture initiale.',
    isSpecimen: snapshot.isSpecimen,
  });

  doc.end();
  return done;
}
