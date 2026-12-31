import PDFDocument from 'pdfkit';
import { drawBrandHeader } from '../documents/brand-pdf';

export interface FormalNoticePdfInput {
  reference: string;
  issuedAt: Date;
  agencyName: string;
  landlordName: string;
  tenantName: string;
  tenantPhone: string;
  propertyAddress: string;
  currency: string;
  /** Unpaid rent, one line per overdue schedule. */
  overdueLines: Array<{
    dueDate: Date;
    amount: string;
    balance: string;
    daysOverdue: number;
  }>;
  totalDue: string;
  /** Extra period granted by the notice, in days. */
  paymentDelayDays: number;
  formalNoticeDocumentUrl?: string;
}

/**
 * Spec 04 — mise en demeure. Formal letter produced by the manager once a
 * rent is 15 days late, listing every overdue schedule before the deadline.
 */
export function renderFormalNoticePdf(
  input: FormalNoticePdfInput,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 50 });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', (err) => reject(err));

    drawBrandHeader(doc, 'Mise en demeure de payer', input.agencyName);

    drawRow(doc, 'Référence', input.reference);
    drawRow(doc, 'Date d’émission', formatDate(input.issuedAt));
    drawRow(doc, 'Destinataire', input.tenantName);
    drawRow(doc, 'Téléphone', input.tenantPhone);
    drawRow(doc, 'Bailleur', input.landlordName);
    drawRow(doc, 'Bien concerné', input.propertyAddress);

    doc.moveDown();
    doc.text(
      `Nous constatons que le règlement du loyer n’a pas été effectué pour le bien ci-dessus. ` +
        `Vous êtes mis en demeure de régulariser la somme de ${input.totalDue} ${input.currency} ` +
        `sous un délai de ${input.paymentDelayDays} jours à compter de la réception de la présente. ` +
        `À défaut, les pénalités contractuelles et les voies de recours seront entreprises.`,
      { align: 'left' },
    );

    doc.moveDown(1.5);
    doc.fontSize(12).font('Helvetica-Bold').text('Détail des impayés');
    doc.moveDown(0.5);
    doc.fontSize(10).font('Helvetica');
    drawTableRow(doc, ['Échéance', 'Montant', 'Solde', 'Retard']);
    doc
      .moveTo(50, doc.y)
      .lineTo(545, doc.y)
      .strokeColor('#DCE8E0')
      .stroke();
    doc.moveDown(0.4);

    for (const line of input.overdueLines) {
      drawTableRow(doc, [
        formatDate(line.dueDate),
        `${line.amount} ${input.currency}`,
        `${line.balance} ${input.currency}`,
        `${line.daysOverdue} j`,
      ]);
    }

    doc.moveDown(2);
    doc
      .fontSize(10)
      .fillColor('#4B6259')
      .text(
        `Document généré automatiquement par Paradis Immo le ${formatDate(
          input.issuedAt,
        )}.`,
        50,
      );

    doc.end();
  });
}

const COLUMNS = [50, 180, 310, 440] as const;

/** Une ligne du tableau : chaque cellule repart de la même ordonnée. */
function drawTableRow(
  doc: PDFKit.PDFDocument,
  cells: [string, string, string, string],
): void {
  if (doc.y > doc.page.height - doc.page.margins.bottom - 20) doc.addPage();
  const y = doc.y;
  cells.forEach((cell, index) => {
    doc.text(cell, COLUMNS[index], y, { width: 120, lineBreak: false });
  });
  doc.x = 50;
  doc.y = y + 18;
}

function drawRow(doc: PDFKit.PDFDocument, label: string, value: string): void {
  doc
    .fontSize(11)
    .font('Helvetica-Bold')
    .text(`${label} : `, { continued: true });
  doc
    .font('Helvetica')
    .fillColor('#000')
    .text(value || '—');
}

function formatDate(date: Date): string {
  return new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
}
