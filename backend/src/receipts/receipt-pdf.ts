import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import { existsSync } from 'fs';
import { join } from 'path';

/* ============================================================================
 * IDENTITÉ BOUTIQUE VENDEUSE
 * ==========================================================================*/

export type BoutiqueIdentity = {
  name: string;
  tagline?: string | null;
  email?: string | null;
  phone?: string | null;
  city?: string | null;
  country?: string | null;
  /** URL absolue, data-URL ou chemin public résolu par le service */
  logoImage?: string | null;
};

export type ReceiptSnapshot = {
  receiptNumber: string;
  issuedAt: string;
  orderReference: string;
  storeName: string;
  boutique?: BoutiqueIdentity;
  customerName: string;
  customerEmail?: string | null;
  customerAddress?: string | null;
  customerCity?: string | null;
  customerCountry?: string | null;
  deliveryLabel?: string | null;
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
  boutique?: BoutiqueIdentity;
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
  boutique?: BoutiqueIdentity;
  customerName: string;
  customerEmail?: string | null;
  customerAddress?: string | null;
  customerCity?: string | null;
  customerCountry?: string | null;
  reason: string;
  resolutionText?: string | null;
  amount: string;
  currency: string;
  executionReference: string;
  statusCode: 'COMPLETED';
  statusLabel: string;
  isSpecimen?: boolean;
};

/* ============================================================================
 * PALETTE — noir & blanc strict, style dactylographique
 * ==========================================================================*/

const PALETTE = {
  ink: '#111111',
  inkSoft: '#1C1C1C',
  muted: '#6E6E6E',
  faint: '#8A8A8A',
  line: '#D5D5D5',
  lineSoft: '#E8E8E8',
  panelBg: '#F5F5F5',
  panelBorder: '#DCDCDC',
  zebra: '#FAFAFA',
  white: '#FFFFFF',
  black: '#000000',
} as const;

const PAGE_WIDTH = 595.28; // A4 pt
const PAGE_HEIGHT = 841.89; // A4 pt
const MARGIN = 40;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2; // 515.28 pt

/** Zone réservée au pied de page (bandeau plateforme + mentions légales). */
const FOOTER_RULE_Y = PAGE_HEIGHT - 118;
const FOOTER_BAND_Y = PAGE_HEIGHT - 110;
const FOOTER_LEGAL_Y = PAGE_HEIGHT - 60;
const FOOTER_BOTTOM = PAGE_HEIGHT - 22;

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

function formatDateOnly(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(d);
}

/** Initiales de repli quand la boutique n'a pas de logo exploitable. */
export function boutiqueInitials(name: string): string {
  const words = name
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);
  if (!words.length) return '??';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

function cityLine(city?: string | null, country?: string | null): string {
  return [city, country].filter(Boolean).join(', ');
}

/* ============================================================================
 * POLICES & LOGO
 * ==========================================================================*/

function loadAssets(doc: PDFKit.PDFDocument) {
  const assets = join(__dirname, '../../assets/receipts');
  const monoRegular = join(assets, 'CourierPrime-Regular.ttf');
  const monoBold = join(assets, 'CourierPrime-Bold.ttf');
  const sansRegular = join(assets, 'Sans-Regular.ttf');
  const manrope = join(assets, 'Manrope.ttf');

  // Repli sans linspace si les fichiers dactylographiques manquent.
  doc.registerFont('Mono', existsSync(monoRegular) ? monoRegular : existsSync(sansRegular) ? sansRegular : manrope);
  doc.registerFont(
    'MonoBold',
    existsSync(monoBold) ? monoBold : existsSync(sansRegular) ? sansRegular : manrope,
  );

  return { monoAvailable: existsSync(monoRegular) };
}

/**
 * Charge le logo de la boutique (URL distante ou data-URL).
 * Retourne null si l'image est absente, illisible ou trop volumineuse.
 */
async function loadLogoBuffer(src?: string | null): Promise<Buffer | null> {
  if (!src) return null;
  const value = src.trim();
  if (!value) return null;
  const MAX_BYTES = 2_500_000;

  try {
    if (value.startsWith('data:')) {
      const match = /^data:image\/(png|jpe?g|gif|webp);base64,(.+)$/i.exec(value);
      if (!match) return null;
      const buffer = Buffer.from(match[2], 'base64');
      return buffer.length <= MAX_BYTES ? buffer : null;
    }
    if (!/^https?:\/\//i.test(value)) return null;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const response = await fetch(value, { signal: controller.signal, redirect: 'follow' });
      if (!response.ok) return null;
      const type = response.headers.get('content-type') ?? '';
      if (!type.startsWith('image/')) return null;
      const buffer = Buffer.from(await response.arrayBuffer());
      return buffer.length <= MAX_BYTES ? buffer : null;
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return null;
  }
}

/* ============================================================================
 * BLOCS DE MISE EN PAGE PROFORMA
 * ==========================================================================*/

/** Bandeau SPÉCIMEN — monochrome, watermark gris + cartouche noir. */
function drawSpecimenOverlay(doc: PDFKit.PDFDocument, y: number): number {
  doc.save();
  doc.rotate(-30, { origin: [PAGE_WIDTH / 2, PAGE_HEIGHT / 2] });
  doc
    .font('MonoBold')
    .fontSize(68)
    .fillColor(PALETTE.black)
    .fillOpacity(0.06)
    .text('SPÉCIMEN', 50, PAGE_HEIGHT / 2 - 38, {
      width: PAGE_WIDTH - 100,
      align: 'center',
      lineBreak: false,
    });
  doc.restore();
  doc.fillOpacity(1);

  const label =
    'SPÉCIMEN — DOCUMENT FICTIF DE DÉMONSTRATION · AUCUNE VALEUR CONTRACTUELLE, COMPTABLE OU FISCALE';
  doc.font('MonoBold').fontSize(6.6);
  const textW = doc.widthOfString(label);
  const boxH = 20;
  doc
    .rect(MARGIN, y, CONTENT_WIDTH, boxH)
    .lineWidth(0.9)
    .strokeColor(PALETTE.black)
    .stroke();
  doc
    .fillColor(PALETTE.black)
    .text(label, MARGIN, y + 7, { width: CONTENT_WIDTH, align: 'center', lineBreak: false });
  void textW;
  return y + boxH + 12;
}

/** Bloc émetteur : logo (ou monogramme) + nom + slogan + coordonnées. */
function drawIssuerBlock(
  doc: PDFKit.PDFDocument,
  x: number,
  y: number,
  width: number,
  boutique: BoutiqueIdentity,
  logo: Buffer | null,
): number {
  const logoSize = 30;
  const textX = x + logoSize + 9;
  const textW = Math.max(80, width - logoSize - 9);

  doc.rect(x, y, logoSize, logoSize).fill(PALETTE.black);
  doc
    .font('MonoBold')
    .fontSize(9)
    .fillColor(PALETTE.white)
    .text(boutiqueInitials(boutique.name), x, y + 10.5, {
      width: logoSize,
      align: 'center',
      lineBreak: false,
    });
  if (logo) {
    try {
      doc.image(logo, x, y, { fit: [logoSize, logoSize] });
    } catch {
      /* monogramme conservé en repli */
    }
  }

  doc
    .font('MonoBold')
    .fontSize(10.5)
    .fillColor(PALETTE.ink)
    .text(boutique.name, textX, y + 1.5, { width: textW, lineBreak: false, ellipsis: true });
  if (boutique.tagline) {
    doc
      .font('Mono')
      .fontSize(7)
      .fillColor(PALETTE.muted)
      .text(boutique.tagline, textX, y + 14, { width: textW, lineBreak: false, ellipsis: true });
  }

  const contact = [boutique.email, boutique.phone, cityLine(boutique.city, boutique.country)].filter(
    (line): line is string => Boolean(line),
  );
  const contactY = y + logoSize + 5;
  doc.font('Mono').fontSize(7.4).fillColor(PALETTE.inkSoft);
  contact.forEach((line, index) => {
    doc.text(line, x, contactY + index * 9.6, { width, lineBreak: false, ellipsis: true });
  });
  return contactY + contact.length * 9.6;
}

/** Bloc destinataire : libellé + identité + lignes de contact. */
function drawRecipientBlock(
  doc: PDFKit.PDFDocument,
  x: number,
  y: number,
  width: number,
  opts: { label: string; name: string; lines: string[] },
): number {
  let cursor = y;
  doc
    .font('MonoBold')
    .fontSize(6.3)
    .fillColor(PALETTE.muted)
    .text(opts.label.toUpperCase(), x, cursor, { width, characterSpacing: 1.3, lineBreak: false });
  cursor += 11;
  doc
    .font('MonoBold')
    .fontSize(9)
    .fillColor(PALETTE.ink)
    .text(opts.name, x, cursor, { width, lineBreak: false, ellipsis: true });
  cursor += 12;
  doc.font('Mono').fontSize(7.4).fillColor(PALETTE.inkSoft);
  opts.lines.forEach((line, index) => {
    doc.text(line, x, cursor + index * 9.6, { width, lineBreak: false, ellipsis: true });
  });
  return cursor + opts.lines.length * 9.6;
}

/** Encadré gris d'informations (à gauche) — alignement libellé / valeur. */
function drawInfoBox(
  doc: PDFKit.PDFDocument,
  x: number,
  y: number,
  width: number,
  rows: Array<[string, string]>,
): number {
  const labelW = width * 0.5;
  const valueW = width - labelW - 8;

  doc.font('MonoBold').fontSize(7);
  const heights = rows.map(
    ([, value]) => Math.max(11, doc.heightOfString(value, { width: valueW, lineGap: 1 }) + 2),
  );
  const boxH = heights.reduce((sum, height) => sum + height, 0) + 12;

  doc.rect(x, y, width, boxH).fillAndStroke(PALETTE.panelBg, PALETTE.panelBorder);

  let cursor = y + 7;
  rows.forEach(([label, value], index) => {
    doc
      .font('Mono')
      .fontSize(7)
      .fillColor(PALETTE.muted)
      .text(label, x + 8, cursor, { width: labelW, lineBreak: false, ellipsis: true });
    doc
      .font('MonoBold')
      .fontSize(7)
      .fillColor(PALETTE.ink)
      .text(value, x + labelW, cursor, { width: valueW, align: 'right', lineGap: 1 });
    cursor += heights[index];
  });
  return y + boxH;
}

/** Titre du document à droite + n° + pastille de statut. */
function drawTitleBlock(
  doc: PDFKit.PDFDocument,
  x: number,
  y: number,
  width: number,
  opts: { title: string; number: string; badge: string; badgeTone: 'solid' | 'outline' },
): number {
  let cursor = y;

  // Le corps du titre s'adapte à la largeur disponible (jamais de retour à la ligne).
  const spacing = 1;
  const titleSize = fitMonoSize(doc, opts.title.toUpperCase(), width, 12.5, 8, spacing);
  doc
    .font('MonoBold')
    .fontSize(titleSize)
    .fillColor(PALETTE.ink)
    .text(opts.title.toUpperCase(), x, cursor, {
      width,
      align: 'right',
      characterSpacing: spacing,
      lineBreak: false,
    });
  cursor += titleSize + 4;

  doc
    .font('Mono')
    .fontSize(7.6)
    .fillColor(PALETTE.muted)
    .text(opts.number, x, cursor, { width, align: 'right', characterSpacing: 0.6, lineBreak: false });
  cursor += 14;

  const badgeText = opts.badge.toUpperCase();
  doc.font('MonoBold').fontSize(6.3);
  const badgeW = doc.widthOfString(badgeText) + 16;
  const badgeH = 13;
  const badgeX = x + width - badgeW;
  if (opts.badgeTone === 'solid') {
    doc.rect(badgeX, cursor, badgeW, badgeH).fill(PALETTE.black);
    doc
      .fillColor(PALETTE.white)
      .text(badgeText, badgeX, cursor + 3.4, { width: badgeW, align: 'center', lineBreak: false });
  } else {
    doc
      .rect(badgeX, cursor, badgeW, badgeH)
      .lineWidth(0.7)
      .strokeColor(PALETTE.black)
      .stroke();
    doc
      .fillColor(PALETTE.ink)
      .text(badgeText, badgeX, cursor + 3.4, { width: badgeW, align: 'center', lineBreak: false });
  }
  return cursor + badgeH;
}

type TableColumn = { title: string; width: number; align?: 'left' | 'right' | 'center' };

/** Largeurs communes aux tableaux proforma (total = CONTENT_WIDTH). */
const ITEM_COLUMN_WIDTHS = { desc: 243, qty: 54, unit: 48, price: 84, total: 86.28 } as const;

const ITEM_COLUMNS: TableColumn[] = [
  { title: 'Désignation des produits ou prestations', width: ITEM_COLUMN_WIDTHS.desc },
  { title: 'Quantité', width: ITEM_COLUMN_WIDTHS.qty, align: 'center' },
  { title: 'Unité', width: ITEM_COLUMN_WIDTHS.unit },
  { title: 'Prix unitaire', width: ITEM_COLUMN_WIDTHS.price, align: 'right' },
  { title: 'TOTAL', width: ITEM_COLUMN_WIDTHS.total, align: 'right' },
];

const OPERATION_COLUMNS: TableColumn[] = [
  { title: 'Désignation de l’opération', width: ITEM_COLUMN_WIDTHS.desc },
  { title: 'Quantité', width: ITEM_COLUMN_WIDTHS.qty, align: 'center' },
  { title: 'Unité', width: ITEM_COLUMN_WIDTHS.unit },
  { title: 'Prix unitaire', width: ITEM_COLUMN_WIDTHS.price, align: 'right' },
  { title: 'TOTAL', width: ITEM_COLUMN_WIDTHS.total, align: 'right' },
];

/**
 * Calcule la taille de police telle que le texte tienne sur une seule ligne,
 * en tenant compte de l'espacement inter-caractères (non pris en compte par
 * `widthOfString`).
 */
function fitMonoSize(
  doc: PDFKit.PDFDocument,
  text: string,
  maxWidth: number,
  startSize: number,
  minSize: number,
  spacing: number,
): number {
  let size = startSize;
  doc.font('MonoBold').fontSize(size);
  while (size > minSize) {
    const width = doc.widthOfString(text) + Math.max(0, text.length - 1) * spacing;
    if (width <= maxWidth) break;
    size -= 0.25;
    doc.fontSize(size);
  }
  return size;
}

/** En-tête de tableau : bandeau noir, séparateurs blancs. */
function drawTableHeader(doc: PDFKit.PDFDocument, y: number, columns: TableColumn[]): number {
  const headH = 16;
  doc.rect(MARGIN, y, CONTENT_WIDTH, headH).fill(PALETTE.black);
  let cursorX = MARGIN;
  columns.forEach((column, index) => {
    if (index > 0) {
      doc
        .moveTo(cursorX, y + 3)
        .lineTo(cursorX, y + headH - 3)
        .lineWidth(0.5)
        .strokeColor(PALETTE.white)
        .stroke();
    }
    const title = column.title.toUpperCase();
    const inner = column.width - 12;
    const size = fitMonoSize(doc, title, inner, 6, 4.25, 0.85);
    doc
      .font('MonoBold')
      .fontSize(size)
      .fillColor(PALETTE.white)
      .text(title, cursorX + 6, y + 5.4, {
        width: inner,
        align: column.align ?? 'left',
        characterSpacing: 0.85,
        lineBreak: false,
      });
    cursorX += column.width;
  });
  return y + headH;
}

/** Ligne de tableau avec désignation sur deux niveaux (nom + détail). */
function drawTableRow(
  doc: PDFKit.PDFDocument,
  y: number,
  columns: TableColumn[],
  cells: string[],
  opts: { alt: boolean; detail?: string | null },
): number {
  const detail = opts.detail ?? null;
  doc.font('Mono').fontSize(7.8);
  const descH = doc.heightOfString(cells[0] ?? '', { width: columns[0].width - 12, lineGap: 1 });
  const detailH = detail
    ? doc.heightOfString(detail, { width: columns[0].width - 12, lineGap: 1 }) + 2
    : 0;
  const rowH = Math.max(18, descH + detailH + 11);

  if (opts.alt) doc.rect(MARGIN, y, CONTENT_WIDTH, rowH).fill(PALETTE.zebra);
  doc
    .moveTo(MARGIN, y + rowH)
    .lineTo(MARGIN + CONTENT_WIDTH, y + rowH)
    .lineWidth(0.4)
    .strokeColor(PALETTE.lineSoft)
    .stroke();

  let cursorX = MARGIN;
  cells.forEach((cell, index) => {
    const column = columns[index];
    const isFirst = index === 0;
    doc
      .font(isFirst ? 'Mono' : 'MonoBold')
      .fontSize(isFirst ? 7.8 : 7.8)
      .fillColor(isFirst ? PALETTE.ink : PALETTE.ink)
      .text(cell, cursorX + 6, y + 6, {
        width: column.width - 12,
        align: column.align ?? 'left',
        lineBreak: !isFirst ? false : true,
        lineGap: 1,
      });
    cursorX += column.width;
  });

  if (detail) {
    doc
      .font('Mono')
      .fontSize(6.6)
      .fillColor(PALETTE.muted)
      .text(detail, MARGIN + 6, y + 6 + descH, {
        width: columns[0].width - 12,
        lineGap: 1,
      });
  }

  return y + rowH;
}

/** Bloc totaux à droite : lignes fines + total général sur filet noir. */
function drawTotals(
  doc: PDFKit.PDFDocument,
  x: number,
  y: number,
  width: number,
  rows: Array<{ label: string; value: string }>,
  grand: { label: string; value: string },
): number {
  let cursor = y;
  rows.forEach((row) => {
    doc
      .font('Mono')
      .fontSize(7.6)
      .fillColor(PALETTE.muted)
      .text(row.label, x, cursor, { width: width * 0.58, lineBreak: false, ellipsis: true });
    doc
      .font('MonoBold')
      .fontSize(7.6)
      .fillColor(PALETTE.ink)
      .text(row.value, x + width * 0.58, cursor, {
        width: width * 0.42,
        align: 'right',
        lineBreak: false,
        ellipsis: true,
      });
    cursor += 11;
    doc
      .moveTo(x, cursor - 3)
      .lineTo(x + width, cursor - 3)
      .lineWidth(0.4)
      .strokeColor(PALETTE.lineSoft)
      .stroke();
  });

  cursor += 4;
  doc
    .moveTo(x, cursor)
    .lineTo(x + width, cursor)
    .lineWidth(1.6)
    .strokeColor(PALETTE.ink)
    .stroke();
  cursor += 7;

  doc
    .font('MonoBold')
    .fontSize(6.6)
    .fillColor(PALETTE.ink)
    .text(grand.label.toUpperCase(), x, cursor + 3.4, {
      width: width * 0.52,
      characterSpacing: 0.85,
      lineBreak: false,
    });
  doc
    .font('MonoBold')
    .fontSize(12)
    .fillColor(PALETTE.ink)
    .text(grand.value, x + width * 0.52, cursor, {
      width: width * 0.48,
      align: 'right',
      lineBreak: false,
    });
  return cursor + 17;
}

/** Bloc gauche : mention + ligne de signature. */
function drawSignatureBlock(
  doc: PDFKit.PDFDocument,
  x: number,
  y: number,
  width: number,
  notes: string[],
): number {
  let cursor = y;
  doc.font('Mono').fontSize(7).fillColor(PALETTE.muted);
  notes.forEach((note, index) => {
    doc.text(note, x, cursor + index * 9.6, { width, lineBreak: false, ellipsis: true });
  });
  cursor += notes.length * 9.6 + 16;

  doc.moveTo(x, cursor).lineTo(x + width, cursor).lineWidth(0.8).strokeColor(PALETTE.ink).stroke();
  doc
    .font('Mono')
    .fontSize(6)
    .fillColor(PALETTE.muted)
    .text('SIGNATURE & CACHET DE LA BOUTIQUE', x, cursor + 5, {
      width,
      characterSpacing: 1,
      lineBreak: false,
    });
  return cursor + 17;
}

/**
 * URL de vérification compactée pour tenir sur une seule ligne imprimée
 * (le QR code porte l'URL complète et vérifiable).
 */
function compactVerificationUrl(url: string): string {
  try {
    const parsed = new URL(url);
    const path = parsed.pathname.replace(
      /([0-9a-f]{16,})$/i,
      (_match, token: string) => `…${token.slice(-8)}`,
    );
    return `${parsed.origin}${path}`;
  } catch {
    return url.length > 58 ? `${url.slice(0, 55)}…` : url;
  }
}

/** Encadré d'avertissement encadré d'un filet noir (variante « en attente »). */
function drawNoticeBox(
  doc: PDFKit.PDFDocument,
  x: number,
  y: number,
  width: number,
  text: string,
): number {
  doc.font('MonoBold').fontSize(6.6);
  const boxH = doc.heightOfString(text, { width: width - 20, lineGap: 1.4 }) + 16;
  doc
    .rect(x, y, width, boxH)
    .lineWidth(0.7)
    .strokeColor(PALETTE.ink)
    .stroke();
  doc
    .fillColor(PALETTE.ink)
    .text(text, x + 10, y + 8, { width: width - 20, lineGap: 1.4 });
  return y + boxH;
}

/** Pied de page plateforme : filet noir, mention ZennShop, QR, mentions légales. */
function drawPlatformFooter(
  doc: PDFKit.PDFDocument,
  qr: Buffer,
  opts: { verificationLine: string; subLine: string; legal: string },
): void {
  doc
    .moveTo(MARGIN, FOOTER_RULE_Y)
    .lineTo(PAGE_WIDTH - MARGIN, FOOTER_RULE_Y)
    .lineWidth(0.9)
    .strokeColor(PALETTE.ink)
    .stroke();

  const qrSize = 42;
  doc.image(qr, PAGE_WIDTH - MARGIN - qrSize, FOOTER_BAND_Y, { width: qrSize, height: qrSize });

  const textW = CONTENT_WIDTH - qrSize - 14;
  doc
    .font('MonoBold')
    .fontSize(7)
    .fillColor(PALETTE.ink)
    .text('DOCUMENT GÉNÉRÉ ET AUTHENTIFIÉ PAR ZENNSHOP', MARGIN, FOOTER_BAND_Y, {
      width: textW,
      characterSpacing: 0.55,
      lineBreak: false,
    });
  doc
    .font('Mono')
    .fontSize(6.6)
    .fillColor(PALETTE.muted)
    .text(opts.verificationLine, MARGIN, FOOTER_BAND_Y + 10, {
      width: textW,
      height: 9,
      lineBreak: false,
      ellipsis: true,
    });
  doc
    .font('Mono')
    .fontSize(6.6)
    .fillColor(PALETTE.muted)
    .text(opts.subLine, MARGIN, FOOTER_BAND_Y + 19, {
      width: textW,
      height: 9,
      lineBreak: false,
      ellipsis: true,
    });

  doc
    .font('Mono')
    .fontSize(6.2)
    .fillColor(PALETTE.faint)
    .text(opts.legal, MARGIN, FOOTER_LEGAL_Y, {
      width: CONTENT_WIDTH,
      height: FOOTER_BOTTOM - FOOTER_LEGAL_Y,
      lineGap: 1.1,
      ellipsis: true,
    });
}

/** Ajoute une page si le contenu déborde, et renvoie la nouvelle position Y. */
function ensureRoom(
  doc: PDFKit.PDFDocument,
  y: number,
  needed: number,
  isSpecimen?: boolean,
): number {
  if (y + needed <= FOOTER_RULE_Y - 14) return y;
  doc.addPage();
  if (isSpecimen) {
    doc.save();
    doc.rotate(-30, { origin: [PAGE_WIDTH / 2, PAGE_HEIGHT / 2] });
    doc
      .font('MonoBold')
      .fontSize(68)
      .fillColor(PALETTE.black)
      .fillOpacity(0.06)
      .text('SPÉCIMEN', 50, PAGE_HEIGHT / 2 - 38, {
        width: PAGE_WIDTH - 100,
        align: 'center',
        lineBreak: false,
      });
    doc.restore();
    doc.fillOpacity(1);
  }
  return MARGIN;
}

async function createQrBuffer(verificationUrl: string): Promise<Buffer> {
  return QRCode.toBuffer(verificationUrl, {
    errorCorrectionLevel: 'M',
    margin: 1,
    width: 220,
    color: { dark: PALETTE.ink, light: '#FFFFFF' },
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
 * 1. FACTURE PROFORMA / REÇU DE PAIEMENT DE COMMANDE (PAYDUNYA CONFIRMÉ)
 * ==========================================================================*/

export async function renderReceiptPdf(
  snapshot: ReceiptSnapshot,
  verificationUrl: string,
): Promise<Buffer> {
  const qr = await createQrBuffer(verificationUrl);
  const { doc, done } = createPdfStream(
    snapshot.isSpecimen ? 'SPÉCIMEN — Facture proforma ZennShop' : 'Facture proforma ZennShop',
    new Date(snapshot.issuedAt),
  );
  loadAssets(doc);

  const boutique: BoutiqueIdentity = snapshot.boutique ?? { name: snapshot.storeName };
  const logo = await loadLogoBuffer(boutique.logoImage);

  const issuerW = CONTENT_WIDTH * 0.47;
  const recipientW = CONTENT_WIDTH * 0.41;
  const recipientX = MARGIN + CONTENT_WIDTH - recipientW;

  let y = MARGIN;

  const issuerBottom = drawIssuerBlock(doc, MARGIN, y, issuerW, boutique, logo);
  const recipientLines = [
    snapshot.customerAddress ?? null,
    cityLine(snapshot.customerCity, snapshot.customerCountry),
    snapshot.customerEmail ?? null,
  ].filter((line): line is string => Boolean(line));
  drawRecipientBlock(doc, recipientX, y, recipientW, {
    label: 'Destinataire',
    name: snapshot.customerName,
    lines: recipientLines,
  });
  y = Math.max(issuerBottom, y + 40) + 22;

  if (snapshot.isSpecimen) y = drawSpecimenOverlay(doc, y);

  const infoW = CONTENT_WIDTH * 0.44;
  const infoBottom = drawInfoBox(doc, MARGIN, y, infoW, [
    ['Date d’émission', formatDateOnly(snapshot.issuedAt)],
    ['Émis par', boutique.name],
    ['Commande', snapshot.orderReference],
    ['Délai de livraison', snapshot.deliveryLabel ?? 'Selon boutique'],
    ['Modalité de paiement', snapshot.paymentMethod ?? 'PayDunya (confirmé)'],
  ]);

  const titleBottom = drawTitleBlock(doc, MARGIN + infoW + 26, y, CONTENT_WIDTH - infoW - 26, {
    title: 'Facture Proforma',
    number: `n° ${snapshot.receiptNumber}`,
    badge: 'Paiement confirmé',
    badgeTone: 'solid',
  });

  y = Math.max(infoBottom, titleBottom) + 22;

  const columns: TableColumn[] = ITEM_COLUMNS;

  y = drawTableHeader(doc, y, columns);

  snapshot.items.forEach((item, index) => {
    const label = item.variant ? item.name : item.name;
    const lineTotal = Number(item.unitPrice) * item.quantity;
    doc.font('Mono').fontSize(7.8);
    const rowH = Math.max(
      18,
      doc.heightOfString(label, { width: columns[0].width - 12, lineGap: 1 }) +
        (item.variant ? 10 : 0) +
        11,
    );
    if (y + rowH > FOOTER_RULE_Y - 14) {
      y = ensureRoom(doc, y, rowH, snapshot.isSpecimen);
      y = drawTableHeader(doc, y, columns);
    }
    y = drawTableRow(doc, y, columns, [label, String(item.quantity), 'pce', formatFcfa(item.unitPrice), formatFcfa(lineTotal)], {
      alt: index % 2 === 1,
      detail: item.variant ?? null,
    });
  });

  doc
    .font('Mono')
    .fontSize(6.6)
    .fillColor(PALETTE.muted)
    .text(
      "Montants exprimés en FCFA (XOF). TVA non applicable — aucun montant de TVA n'est ajouté à cette opération.",
      MARGIN,
      y + 8,
      { width: CONTENT_WIDTH, lineBreak: false, ellipsis: true },
    );
  y += 22;

  const hasDiscount = snapshot.discount !== '0.00' && Number(snapshot.discount) > 0;
  const totalsW = CONTENT_WIDTH * 0.44;
  const totalsX = MARGIN + CONTENT_WIDTH - totalsW;
  const footW = CONTENT_WIDTH - totalsW - 26;

  const totalsRows = [
    { label: 'Total articles', value: formatFcfa(snapshot.subtotal) },
    {
      label: 'Frais de livraison',
      value: Number(snapshot.delivery) === 0 ? 'Offerte' : formatFcfa(snapshot.delivery),
    },
  ];
  if (hasDiscount) {
    totalsRows.push({ label: 'Remise fidélité', value: `− ${formatFcfa(snapshot.discount)}` });
  }

  y = ensureRoom(doc, y, 110, snapshot.isSpecimen);

  const signatureBottom = drawSignatureBlock(doc, MARGIN, y, footW, [
    `Offre valable jusqu'au ${formatDateOnly(snapshot.issuedAt)}`,
    `Commande client n° ${snapshot.orderReference}`,
  ]);

  drawTotals(
    doc,
    totalsX,
    y,
    totalsW,
    totalsRows,
    { label: 'Total à payer', value: formatFcfa(snapshot.total) },
  );

  y = Math.max(signatureBottom, y + 76) + 6;

  drawPlatformFooter(doc, qr, {
    verificationLine: `Vérification en ligne : ${compactVerificationUrl(verificationUrl)}`,
    subLine: `Réf. paiement ${snapshot.paymentReference ?? 'confirmée'} · Reçu émis le ${formatUtcDate(snapshot.issuedAt)}`,
    legal:
      "Ce document est un justificatif numérique de plateforme émis après confirmation du prestataire de paiement. Il ne constitue pas une facture fiscale normalisée ni un document certifié e-MECeF. Toute facture fiscale relève des obligations légales de l'émetteur concerné. ZennShop n'est pas un établissement de crédit ; les paiements sont traités par un prestataire de paiement tiers.",
  });

  doc.end();
  return done;
}

/* ============================================================================
 * 2. JUSTIFICATIF / ATTESTATION DE RETRAIT VENDEUR
 * ==========================================================================*/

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
  loadAssets(doc);

  const boutique: BoutiqueIdentity = snapshot.boutique ?? { name: snapshot.boutiqueName };
  const logo = await loadLogoBuffer(boutique.logoImage);

  const issuerW = CONTENT_WIDTH * 0.47;
  const recipientW = CONTENT_WIDTH * 0.41;
  const recipientX = MARGIN + CONTENT_WIDTH - recipientW;

  let y = MARGIN;

  const issuerBottom = drawIssuerBlock(doc, MARGIN, y, issuerW, boutique, logo);
  drawRecipientBlock(doc, recipientX, y, recipientW, {
    label: 'Bénéficiaire du retrait',
    name: snapshot.sellerName,
    lines: [snapshot.paymentDestination, 'Titulaire de la boutique', snapshot.sellerEmail].filter(
      (line): line is string => Boolean(line),
    ),
  });
  y = Math.max(issuerBottom, y + 40) + 22;

  if (snapshot.isSpecimen) y = drawSpecimenOverlay(doc, y);

  const infoW = CONTENT_WIDTH * 0.44;
  const infoBottom = drawInfoBox(doc, MARGIN, y, infoW, [
    ['Date d’émission', formatDateOnly(snapshot.issuedAt)],
    ['Demande créée le', formatUtcDateShort(snapshot.requestedAt)],
    ['Décision admin', formatUtcDateShort(snapshot.processedAt)],
    ['Mode de versement', 'Virement ou Mobile Money'],
    ['Modalité de paiement', 'Solde vendeur'],
  ]);

  const titleBottom = drawTitleBlock(doc, MARGIN + infoW + 26, y, CONTENT_WIDTH - infoW - 26, {
    title,
    number: `n° ${snapshot.voucherNumber}`,
    badge: isExecuted ? 'Retrait exécuté' : 'Approuvé · virement en attente',
    badgeTone: isExecuted ? 'solid' : 'outline',
  });

  y = Math.max(infoBottom, titleBottom) + 22;

  const columns: TableColumn[] = OPERATION_COLUMNS;

  y = drawTableHeader(doc, y, columns);

  const opDesc = isExecuted
    ? 'Décaissement de solde disponible vendeur — virement confirmé'
    : 'Réservation comptable et approbation interne du retrait vendeur';

  y = drawTableRow(
    doc,
    y,
    columns,
    [opDesc, '1', 'Forfait', formatFcfa(snapshot.amount), formatFcfa(snapshot.amount)],
    {
      alt: false,
      detail: 'Réservation comptable et décaissement validés par ZennShop',
    },
  );

  const traceLines = [
    `Référence journal : ${snapshot.journalReference}`,
    snapshot.executionReference ? `Référence d’exécution prestataire : ${snapshot.executionReference}` : null,
  ].filter((line): line is string => Boolean(line));
  doc
    .font('Mono')
    .fontSize(6.6)
    .fillColor(PALETTE.muted)
    .text(traceLines.join('   ·   '), MARGIN, y + 8, {
      width: CONTENT_WIDTH,
      lineBreak: false,
      ellipsis: true,
    });
  y += 26;

  const totalsW = CONTENT_WIDTH * 0.44;
  const totalsX = MARGIN + CONTENT_WIDTH - totalsW;
  const footW = CONTENT_WIDTH - totalsW - 26;

  y = ensureRoom(doc, y, 120, snapshot.isSpecimen);

  const signatureBottom = drawSignatureBlock(doc, MARGIN, y, footW, [
    `Demande n° ${snapshot.withdrawalId}`,
    'Document de traçabilité comptable interne',
  ]);

  drawTotals(
    doc,
    totalsX,
    y,
    totalsW,
    [
      { label: 'Montant demandé', value: formatFcfa(snapshot.amount) },
      { label: 'Frais de traitement', value: '0 FCFA' },
    ],
    {
      label: isExecuted ? 'Montant versé confirmé' : 'Montant approuvé',
      value: formatFcfa(snapshot.amount),
    },
  );

  y = Math.max(signatureBottom, y + 76) + 6;

  if (!isExecuted) {
    y = ensureRoom(doc, y, 52, snapshot.isSpecimen);
    y = drawNoticeBox(
      doc,
      MARGIN,
      y,
      CONTENT_WIDTH,
      "IMPORTANT — EXÉCUTION EXTERNE NON CONFIRMÉE : cette attestation confirme uniquement la validation administrative interne et la réservation du montant dans le journal comptable ZennShop. Elle ne prouve pas le virement effectif tant que la confirmation du prestataire de paiement n'est pas enregistrée.",
    ) + 4;
  }

  drawPlatformFooter(doc, qr, {
    verificationLine: `Vérification en ligne : ${compactVerificationUrl(verificationUrl)}`,
    subLine: 'Portefeuille vendeur — suivi comptable interne, ni compte bancaire ni dépôt réglementé',
    legal:
      "Le portefeuille vendeur ZennShop constitue un outil de suivi comptable interne et ne constitue pas un compte bancaire ni un dépôt réglementé. Ce justificatif de retrait ne remplace pas une facture fiscale normalisée (e-MECeF). TVA non applicable sur les opérations de ce document.",
  });

  doc.end();
  return done;
}

/* ============================================================================
 * 3. JUSTIFICATIF DE REMBOURSEMENT EFFECTUÉ
 * ==========================================================================*/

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
  loadAssets(doc);

  const boutique: BoutiqueIdentity = snapshot.boutique ?? { name: snapshot.boutiqueName };
  const logo = await loadLogoBuffer(boutique.logoImage);

  const issuerW = CONTENT_WIDTH * 0.47;
  const recipientW = CONTENT_WIDTH * 0.41;
  const recipientX = MARGIN + CONTENT_WIDTH - recipientW;

  let y = MARGIN;

  const issuerBottom = drawIssuerBlock(doc, MARGIN, y, issuerW, boutique, logo);
  drawRecipientBlock(doc, recipientX, y, recipientW, {
    label: 'Destinataire du remboursement',
    name: snapshot.customerName,
    lines: [
      snapshot.customerAddress ?? null,
      cityLine(snapshot.customerCity, snapshot.customerCountry),
      snapshot.customerEmail ?? null,
    ].filter((line): line is string => Boolean(line)),
  });
  y = Math.max(issuerBottom, y + 40) + 22;

  if (snapshot.isSpecimen) y = drawSpecimenOverlay(doc, y);

  const infoW = CONTENT_WIDTH * 0.44;
  const infoBottom = drawInfoBox(doc, MARGIN, y, infoW, [
    ['Date d’émission', formatDateOnly(snapshot.issuedAt)],
    ['Émis par', boutique.name],
    ['Commande d’origine', snapshot.orderReference],
    ['Dossier', snapshot.refundId],
    ['Modalité de paiement', 'Remboursement total'],
  ]);

  const titleBottom = drawTitleBlock(doc, MARGIN + infoW + 26, y, CONTENT_WIDTH - infoW - 26, {
    title: 'Justificatif de remboursement',
    number: `n° ${snapshot.voucherNumber}`,
    badge: 'Remboursement exécuté',
    badgeTone: 'solid',
  });

  y = Math.max(infoBottom, titleBottom) + 22;

  const columns: TableColumn[] = OPERATION_COLUMNS;

  y = drawTableHeader(doc, y, columns);

  const decision = snapshot.resolutionText
    ? `Décision : ${snapshot.resolutionText}`
    : `Motif : ${snapshot.reason}`;

  y = drawTableRow(
    doc,
    y,
    columns,
    [
      `Remboursement — ${snapshot.reason}`,
      '1',
      'Forfait',
      formatFcfa(snapshot.amount),
      formatFcfa(snapshot.amount),
    ],
    { alt: false, detail: decision },
  );

  const traceLine = [
    `Paiement initial : ${snapshot.originalPaymentReference}`,
    `Référence d’exécution : ${snapshot.executionReference}`,
  ].join('   ·   ');
  doc
    .font('Mono')
    .fontSize(6.6)
    .fillColor(PALETTE.muted)
    .text(traceLine, MARGIN, y + 8, { width: CONTENT_WIDTH, lineBreak: false, ellipsis: true });
  y += 26;

  const totalsW = CONTENT_WIDTH * 0.44;
  const totalsX = MARGIN + CONTENT_WIDTH - totalsW;
  const footW = CONTENT_WIDTH - totalsW - 26;

  y = ensureRoom(doc, y, 120, snapshot.isSpecimen);

  const signatureBottom = drawSignatureBlock(doc, MARGIN, y, footW, [
    `Motif : ${snapshot.reason}`,
    `Remboursement traité le ${formatUtcDate(snapshot.issuedAt)}`,
  ]);

  drawTotals(
    doc,
    totalsX,
    y,
    totalsW,
    [
      { label: 'Montant de la commande', value: formatFcfa(snapshot.amount) },
      { label: 'Montant restitué', value: formatFcfa(snapshot.amount) },
    ],
    { label: 'Total remboursé', value: formatFcfa(snapshot.amount) },
  );

  y = Math.max(signatureBottom, y + 76) + 6;

  drawPlatformFooter(doc, qr, {
    verificationLine: `Vérification en ligne : ${compactVerificationUrl(verificationUrl)}`,
    subLine: 'Justificatif d’exécution effective enregistrée sur la plateforme',
    legal:
      "Ce justificatif atteste l'exécution effective du remboursement enregistré sur la plateforme ZennShop après confirmation de l'opération financière. Il ne constitue pas un avoir fiscal normalisé (e-MECeF) ; toute régularisation fiscale relève des obligations légales de l'émetteur de la facture initiale. TVA non applicable.",
  });

  doc.end();
  return done;
}
