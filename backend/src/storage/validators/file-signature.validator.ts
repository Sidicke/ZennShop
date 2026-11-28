export interface FileInspectionResult {
  valid: boolean;
  detectedMimeType: string | null;
  width?: number;
  height?: number;
  reason?: string;
}

const MAX_IMAGE_DIMENSION = 10_000;

/**
 * Inspecte la signature binaire réelle (magic bytes) d'un fichier téléversé.
 * Rejette explicitement les SVG actifs, HTML, scripts et exécutables,
 * sans jamais faire confiance à l'extension ou au Content-Type déclaré.
 */
export function inspectFileBytes(
  buffer: Buffer,
  allowedMimes: readonly string[],
): FileInspectionResult {
  if (!buffer || buffer.length < 4) {
    return { valid: false, detectedMimeType: null, reason: 'Fichier vide ou corrompu.' };
  }

  // 1. Rejet explicite des exécutables / archives / scripts / SVG / HTML
  if (buffer[0] === 0x4d && buffer[1] === 0x5a) {
    return { valid: false, detectedMimeType: null, reason: 'Exécutable Windows (PE) interdit.' };
  }
  if (buffer[0] === 0x7f && buffer[1] === 0x45 && buffer[2] === 0x4c && buffer[3] === 0x46) {
    return { valid: false, detectedMimeType: null, reason: 'Exécutable ELF interdit.' };
  }
  if (buffer[0] === 0x23 && buffer[1] === 0x21) {
    return { valid: false, detectedMimeType: null, reason: 'Script exécutable interdit.' };
  }
  const headText = buffer.subarray(0, Math.min(512, buffer.length)).toString('utf8').trimStart().toLowerCase();
  if (
    headText.startsWith('<svg') ||
    headText.startsWith('<?xml') ||
    headText.startsWith('<!doctype') ||
    headText.startsWith('<html') ||
    headText.includes('<script')
  ) {
    return { valid: false, detectedMimeType: 'image/svg+xml', reason: 'Les fichiers SVG/HTML/scripts actifs sont interdits.' };
  }

  // 2. Détection réelle des formats autorisés
  let detectedMimeType: string | null = null;
  let dims: { width: number; height: number } | null = null;

  // JPEG : FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    detectedMimeType = 'image/jpeg';
    dims = parseJpegDimensions(buffer);
  }
  // PNG : 89 50 4E 47 0D 0A 1A 0A
  else if (
    buffer.length >= 24 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    detectedMimeType = 'image/png';
    dims = {
      width: buffer.readUInt32BE(16),
      height: buffer.readUInt32BE(20),
    };
  }
  // WebP : RIFF....WEBP
  else if (
    buffer.length >= 30 &&
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  ) {
    detectedMimeType = 'image/webp';
    dims = parseWebpDimensions(buffer);
  }
  // PDF : %PDF-
  else if (buffer.length >= 5 && buffer.toString('ascii', 0, 5) === '%PDF-') {
    detectedMimeType = 'application/pdf';
  }

  if (!detectedMimeType || !allowedMimes.includes(detectedMimeType)) {
    return {
      valid: false,
      detectedMimeType,
      reason: 'Signature de fichier non autorisée ou incompatible avec le type attendu.',
    };
  }

  if (detectedMimeType.startsWith('image/')) {
    if (!dims || dims.width < 1 || dims.height < 1 || dims.width > MAX_IMAGE_DIMENSION || dims.height > MAX_IMAGE_DIMENSION) {
      return {
        valid: false,
        detectedMimeType,
        reason: 'Dimensions de l’image invalides ou hors limites autorisées.',
      };
    }
    return {
      valid: true,
      detectedMimeType,
      width: dims.width,
      height: dims.height,
    };
  }

  return { valid: true, detectedMimeType };
}

function parseJpegDimensions(buf: Buffer): { width: number; height: number } | null {
  let offset = 2;
  while (offset + 4 < buf.length) {
    if (buf[offset] !== 0xff) break;
    const marker = buf[offset + 1];
    if (marker === 0xd8 || marker === 0xd9) {
      offset += 2;
      continue;
    }
    const len = buf.readUInt16BE(offset + 2);
    if (len < 2) break;
    // SOF0..SOF3
    if ((marker >= 0xc0 && marker <= 0xc3) && offset + 9 < buf.length) {
      const height = buf.readUInt16BE(offset + 5);
      const width = buf.readUInt16BE(offset + 7);
      return { width, height };
    }
    offset += 2 + len;
  }
  return null;
}

function parseWebpDimensions(buf: Buffer): { width: number; height: number } | null {
  const chunk = buf.toString('ascii', 12, 16);
  if (chunk === 'VP8X' && buf.length >= 30) {
    const width = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
    const height = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
    return { width, height };
  }
  if (chunk === 'VP8 ' && buf.length >= 30) {
    const width = buf.readUInt16LE(26) & 0x3fff;
    const height = buf.readUInt16LE(28) & 0x3fff;
    return { width, height };
  }
  if (chunk === 'VP8L' && buf.length >= 25) {
    const b0 = buf[21];
    const b1 = buf[22];
    const b2 = buf[23];
    const b3 = buf[24];
    const width = 1 + (((b1 & 0x3f) << 8) | b0);
    const height = 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6));
    return { width, height };
  }
  return null;
}
