import { describe, expect, test } from 'bun:test';
import { mapScheduleEntry, nextPendingDue } from './lease-rules';

const entry = {
  id: '1',
  leaseId: 'l',
  dueDate: '2027-01-05T00:00:00Z',
  amount: '200000',
  currency: 'XAF',
  status: 'PENDING',
};

describe('échéances du bail', () => {
  test('le dépôt de garantie n’est pas présenté comme un loyer', () => {
    expect(mapScheduleEntry({ ...entry, kind: 'DEPOSIT' }).label).toBe(
      'Dépôt de garantie',
    );
    expect(mapScheduleEntry(entry).label).toBe('Janvier 2027');
  });

  test('une échéance entamée se règle pour le reste seulement', () => {
    const line = mapScheduleEntry({
      ...entry,
      status: 'PARTIAL',
      amountPaid: '50000',
    });
    expect(line.amount).toBe(150000);
    expect(nextPendingDue([line])?.id).toBe('1');
  });
});
