import { describe, expect, test } from 'bun:test';
import { canDispute, earliestExit } from './tenancy-rules';

describe('bail', () => {
  test('le préavis tombe sur un jour qui existe', () => {
    const iso = (d: Date) =>
      `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
    expect(iso(earliestExit(3, new Date(2027, 0, 15)))).toBe('2027-4-15');
    expect(iso(earliestExit(3, new Date(2026, 10, 30)))).toBe('2027-2-28');
  });

  test('contester : payé, moins de 30 jours, pas un dépôt rendu', () => {
    const now = Date.parse('2027-01-31T00:00:00Z');
    const paid = { status: 'VALIDATED', createdAt: '2027-01-10T00:00:00Z' };
    expect(canDispute(paid, now)).toBe(true);
    expect(canDispute({ ...paid, isDepositRefund: true }, now)).toBe(false);
    expect(canDispute({ ...paid, status: 'PENDING' }, now)).toBe(false);
    expect(
      canDispute({ ...paid, createdAt: '2026-12-01T00:00:00Z' }, now),
    ).toBe(false);
  });
});
