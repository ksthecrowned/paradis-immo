/** Couleurs de la charte « Claustra » utilisées dans les PDF (docs/brand/charte.md). */
export const PDF_BRAND = {
  palmeraie: '#0C4A3A',
  mangue: '#FFB627',
  muted: '#4B6259',
  text: '#000000',
} as const;

const TILES =
  'M0 28A28 28 0 0 1 28 0V28ZM32 0A28 28 0 0 1 60 28H32ZM32 32H60A28 28 0 0 1 32 60ZM0 64H28A28 28 0 0 1 0 92Z';
const LIT_TILE = 'M0 32H28V60H0Z';
const MARK_HEIGHT = 40;

/**
 * En-tête de marque commun à tous les PDF : symbole, nom, filet, puis titre du
 * document. Laisse le curseur à la marge gauche, en Helvetica 11 noir.
 */
export function drawBrandHeader(
  doc: PDFKit.PDFDocument,
  title: string,
  subtitle?: string,
): void {
  const { left, right, top } = doc.page.margins;
  const scale = MARK_HEIGHT / 92;

  doc.save();
  doc.translate(left, top).scale(scale);
  doc.path(TILES).fill(PDF_BRAND.palmeraie);
  doc.path(LIT_TILE).fill(PDF_BRAND.mangue);
  doc.restore();

  doc
    .font('Helvetica-Bold')
    .fontSize(20)
    .fillColor(PDF_BRAND.palmeraie)
    .text('Paradis Immo', left + 38, top + 11, { lineBreak: false });

  const ruleY = top + MARK_HEIGHT + 14;
  doc
    .moveTo(left, ruleY)
    .lineTo(doc.page.width - right, ruleY)
    .lineWidth(1.5)
    .strokeColor(PDF_BRAND.mangue)
    .stroke()
    .lineWidth(1);

  doc.fontSize(16).text(title, left, ruleY + 18);
  if (subtitle) {
    doc
      .moveDown(0.2)
      .font('Helvetica')
      .fontSize(10)
      .fillColor(PDF_BRAND.muted)
      .text(subtitle);
  }
  doc.moveDown(1).font('Helvetica').fontSize(11).fillColor(PDF_BRAND.text);
}
