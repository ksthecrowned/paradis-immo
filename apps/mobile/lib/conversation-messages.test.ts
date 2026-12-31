import { describe, expect, test } from 'bun:test';
import { canDeleteMessage, mergeMessages } from './conversation-messages';

const message = (id: string, createdAt: string, extra = {}) => ({
  id,
  side: 'CLIENT' as const,
  senderName: null,
  mine: true,
  body: id,
  displayBody: id,
  deletedAt: null,
  createdAt,
  ...extra,
});

describe('conversations', () => {
  test('fusionne sans doublon et dans l’ordre', () => {
    const a = message('a', '2026-12-31T10:00:00.000Z');
    const b = message('b', '2026-12-31T10:01:00.000Z');
    const merged = mergeMessages([b], [a, { ...b, displayBody: 'modifié' }]);
    expect(merged.map((m) => m.id)).toEqual(['a', 'b']);
    expect(merged[1]?.displayBody).toBe('modifié');
  });

  test('suppression : seulement le sien, pendant cinq minutes', () => {
    const at = Date.parse('2026-12-31T10:00:00.000Z');
    const mine = message('a', '2026-12-31T10:00:00.000Z');
    expect(canDeleteMessage(mine, at + 60_000)).toBe(true);
    expect(canDeleteMessage(mine, at + 301_000)).toBe(false);
    expect(canDeleteMessage({ ...mine, mine: false }, at)).toBe(false);
  });
});
