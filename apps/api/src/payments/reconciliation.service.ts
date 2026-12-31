import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PaymentProvider, PaymentStatus, Prisma } from '@prisma/client';
import { AuditLogService } from '../common/audit-log.service';
import { PrismaService } from '../prisma/prisma.service';
import { R2Service } from '../media/r2.service';

export interface ImportReconciliationInput {
  provider: string;
  csv: string;
  periodStart: Date;
  periodEnd: Date;
}

interface ParsedRow {
  providerRef: string;
  amount: Prisma.Decimal;
}

interface RunLine {
  providerRef: string | null;
  paymentId: string | null;
  kind:
    | 'MISSING_IN_DB'
    | 'MISSING_AT_PROVIDER'
    | 'AMOUNT_MISMATCH'
    | 'NOT_VALIDATED';
  amountProvider: Prisma.Decimal | null;
  amountDb: Prisma.Decimal | null;
}

export interface ReconciliationRunPublic {
  id: string;
  provider: string;
  periodStart: string;
  periodEnd: string;
  summary: Record<string, unknown>;
  createdById: string;
  createdAt: string;
  lines: Array<{
    id: string;
    providerRef: string | null;
    paymentId: string | null;
    kind: string;
    amountProvider: string | null;
    amountDb: string | null;
    resolved: boolean;
  }>;
}

/** Statuts où l'argent est bien arrivé chez nous. */
const SETTLED: PaymentStatus[] = [
  PaymentStatus.VALIDATED,
  PaymentStatus.DISPUTED,
  PaymentStatus.REFUNDED,
  PaymentStatus.PARTIALLY_REFUNDED,
];

/** « 1 250,50 », « 1250.5 » → 1250.5. NaN si ce n'est pas un montant. */
function parseAmount(raw: string | undefined): number {
  const clean = (raw ?? '').replace(/["\s\u00a0\u202f]/g, '').replace(',', '.');
  return /^-?\d+(\.\d+)?$/.test(clean) ? Number(clean) : NaN;
}

/**
 * Spec 05 P2 — rapprochement : import d'un relevé fournisseur (CSV
 * `providerRef,amount,date`), mise en regard des paiements de la base et
 * liste des écarts :
 * - `MISSING_IN_DB` : ligne fournisseur sans paiement correspondant ;
 * - `MISSING_AT_PROVIDER` : paiement de la période non présent au relevé ;
 * - `AMOUNT_MISMATCH` : même `providerRef`, montants différents ;
 * - `NOT_VALIDATED` : encaissé par l'opérateur, mais pas validé chez nous.
 */
@Injectable()
export class ReconciliationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly r2: R2Service,
    private readonly audit: AuditLogService,
  ) {}

  /** Public for direct invocation from tests. */
  parseCsv(csv: string): ParsedRow[] {
    const lines = csv
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
    if (lines.length === 0) {
      throw new BadRequestException({
        code: 'EMPTY_CSV',
        message: 'Le relevé est vide.',
      });
    }
    // En-tête d'un export, avec ou sans accents et guillemets.
    const first = lines[0]
      .normalize('NFD')
      .replace(/[\u0300-\u036f"\ufeff]/g, '')
      .toLowerCase();
    if (/^(providerref|ref)/.test(first)) {
      lines.shift();
    }
    if (lines.length === 0) {
      throw new BadRequestException({
        code: 'EMPTY_CSV',
        message: 'Le relevé ne contient aucune opération.',
      });
    }

    // Un tableur français exporte avec des points-virgules.
    const separator = lines[0].includes(';') ? ';' : ',';
    const rows: ParsedRow[] = [];
    lines.forEach((line, i) => {
      const [refRaw, amountRaw] = line.split(separator);
      const providerRef = (refRaw ?? '').replace(/"/g, '').trim();
      const amount = parseAmount(amountRaw);
      if (!providerRef || !Number.isFinite(amount)) {
        throw new BadRequestException({
          code: 'INVALID_CSV',
          message: `Ligne ${i + 1} illisible : référence, montant et date attendus.`,
        });
      }
      rows.push({
        providerRef,
        amount: new Prisma.Decimal(amount),
      });
    });
    return rows;
  }

  async importRun(
    input: ImportReconciliationInput,
    createdById: string,
  ): Promise<ReconciliationRunPublic> {
    if (input.periodEnd < input.periodStart) {
      throw new BadRequestException({
        code: 'INVALID_PERIOD',
        message: 'La fin de la période doit suivre son début.',
      });
    }
    const rows = this.parseCsv(input.csv);

    const select = {
      id: true,
      providerRef: true,
      amount: true,
      status: true,
    } as const;
    const [known, expected] = await Promise.all([
      this.prisma.payment.findMany({
        where: {
          provider: input.provider as PaymentProvider,
          providerRef: { in: rows.map((r) => r.providerRef) },
        },
        select,
      }),
      // Ce que l'opérateur aurait dû lister : le sien, encaissé, sur la période.
      this.prisma.payment.findMany({
        where: {
          provider: input.provider as PaymentProvider,
          providerRef: { not: null },
          status: { in: SETTLED },
          createdAt: { gte: input.periodStart, lte: input.periodEnd },
        },
        select,
      }),
    ]);
    const byRef = new Map(known.map((p) => [p.providerRef as string, p]));

    const lines: RunLine[] = [];
    const matchedRefs = new Set<string>();
    let matched = 0;
    let missingInDb = 0;
    let amountMismatch = 0;
    let notValidated = 0;

    for (const row of rows) {
      const payment = byRef.get(row.providerRef);
      if (!payment) {
        missingInDb += 1;
        lines.push({
          providerRef: row.providerRef,
          paymentId: null,
          kind: 'MISSING_IN_DB',
          amountProvider: row.amount,
          amountDb: null,
        });
        continue;
      }
      matchedRefs.add(row.providerRef);
      if (!payment.amount.eq(row.amount)) {
        amountMismatch += 1;
        lines.push({
          providerRef: row.providerRef,
          paymentId: payment.id,
          kind: 'AMOUNT_MISMATCH',
          amountProvider: row.amount,
          amountDb: payment.amount,
        });
      } else if (!SETTLED.includes(payment.status)) {
        notValidated += 1;
        lines.push({
          providerRef: row.providerRef,
          paymentId: payment.id,
          kind: 'NOT_VALIDATED',
          amountProvider: row.amount,
          amountDb: payment.amount,
        });
      } else {
        matched += 1;
      }
    }

    let missingAtProvider = 0;
    for (const payment of expected) {
      if (!payment.providerRef || matchedRefs.has(payment.providerRef)) {
        continue;
      }
      missingAtProvider += 1;
      lines.push({
        providerRef: payment.providerRef,
        paymentId: payment.id,
        kind: 'MISSING_AT_PROVIDER',
        amountProvider: null,
        amountDb: payment.amount,
      });
    }

    const summary = {
      provider: input.provider,
      rows: rows.length,
      matched,
      missingInDb,
      missingAtProvider,
      amountMismatch,
      notValidated,
      periodStart: input.periodStart.toISOString(),
      periodEnd: input.periodEnd.toISOString(),
    };

    let fileKey = `inline/${randomUUID()}`;
    try {
      const uploaded = await this.r2.uploadPrivateFile({
        folder: 'reconciliation',
        ownerId: createdById,
        filename: `releve-${input.provider.toLowerCase()}.csv`,
        contentType: 'text/csv',
        body: Buffer.from(input.csv, 'utf8'),
      });
      fileKey = uploaded.key;
    } catch {
      // R2 indisponible en local : la clé inline permet au moins de tracer
      // que le fichier n'est pas archivé.
    }

    const run = await this.prisma.reconciliationRun.create({
      data: {
        provider: input.provider,
        fileKey,
        periodStart: input.periodStart,
        periodEnd: input.periodEnd,
        summary: summary,
        createdById,
      },
    });
    if (lines.length > 0) {
      await this.prisma.reconciliationLine.createMany({
        data: lines.map((l) => ({
          runId: run.id,
          providerRef: l.providerRef,
          paymentId: l.paymentId,
          kind: l.kind,
          amountProvider: l.amountProvider,
          amountDb: l.amountDb,
          resolved: false,
        })),
      });
    }

    // Relu en base : chaque écart a besoin de son identifiant pour être réglé.
    return this.getRun(run.id);
  }

  /** GET admin/reconciliation — les relevés importés, du plus récent. */
  async listRuns(): Promise<
    Array<Omit<ReconciliationRunPublic, 'lines'> & { open: number }>
  > {
    const runs = await this.prisma.reconciliationRun.findMany({
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: {
        _count: { select: { lines: { where: { resolved: false } } } },
      },
    });
    return runs.map((run) => {
      const { lines: _lines, ...rest } = this.toPublic(run, []);
      return { ...rest, open: run._count.lines };
    });
  }

  /** PATCH admin/reconciliation/lines/:id — écart réglé ou rouvert. */
  async resolveLine(
    lineId: string,
    resolved: boolean,
    adminId: string,
  ): Promise<{ id: string; resolved: boolean }> {
    const line = await this.prisma.reconciliationLine.findUnique({
      where: { id: lineId },
      select: { resolved: true },
    });
    if (!line) {
      throw new NotFoundException({
        code: 'RECONCILIATION_LINE_NOT_FOUND',
        message: 'Écart introuvable.',
      });
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.reconciliationLine.update({
        where: { id: lineId },
        data: { resolved },
      });
      await this.audit.recordIn(tx, {
        actorId: adminId,
        action: 'reconciliation.line',
        targetType: 'ReconciliationLine',
        targetId: lineId,
        before: { resolved: line.resolved },
        after: { resolved },
      });
    });
    return { id: lineId, resolved };
  }

  async getRun(id: string): Promise<ReconciliationRunPublic> {
    const run = await this.prisma.reconciliationRun.findUnique({
      where: { id },
      include: { lines: { orderBy: { kind: 'asc' }, take: 1000 } },
    });
    if (!run) {
      throw new NotFoundException({
        code: 'RECONCILIATION_RUN_NOT_FOUND',
        message: 'Relevé introuvable.',
      });
    }
    return this.toPublic(run, run.lines);
  }

  private toPublic(
    run: {
      id: string;
      provider: string;
      periodStart: Date;
      periodEnd: Date;
      summary: Prisma.JsonValue;
      createdById: string;
      createdAt: Date;
    },
    lines: Array<{
      id?: string;
      providerRef: string | null;
      paymentId: string | null;
      kind: string;
      amountProvider: Prisma.Decimal | null;
      amountDb: Prisma.Decimal | null;
      resolved?: boolean;
    }>,
  ): ReconciliationRunPublic {
    return {
      id: run.id,
      provider: run.provider,
      periodStart: run.periodStart.toISOString(),
      periodEnd: run.periodEnd.toISOString(),
      summary: (run.summary ?? {}) as Record<string, unknown>,
      createdById: run.createdById,
      createdAt: run.createdAt.toISOString(),
      lines: lines.map((l, i) => ({
        id: l.id ?? `tmp-${i}`,
        providerRef: l.providerRef,
        paymentId: l.paymentId,
        kind: l.kind,
        amountProvider: l.amountProvider?.toString() ?? null,
        amountDb: l.amountDb?.toString() ?? null,
        resolved: l.resolved ?? false,
      })),
    };
  }
}
