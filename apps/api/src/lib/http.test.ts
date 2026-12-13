import { describe, expect, it } from 'vitest';
import { AppError, dateRangeFilter, escapeRegex, listSort, paginated } from './http';

describe('http helpers', () => {
  it('escapes user search text before it reaches a Mongo regex', () => {
    expect(escapeRegex('a.b*(c)')).toBe('a\\.b\\*\\(c\\)');
    expect(new RegExp(escapeRegex('TRS-1+')).test('TRS-1+')).toBe(true);
  });

  it('builds pagination with at least one page', () => {
    expect(paginated([], 0, 1, 20)).toMatchObject({ total: 0, pages: 1 });
    expect(paginated([1, 2], 41, 3, 20).pages).toBe(3);
  });

  it('maps AppError helpers to HTTP statuses', () => {
    expect(AppError.notFound('Shipment')).toMatchObject({ status: 404, message: 'Shipment not found' });
    expect(AppError.forbidden().status).toBe(403);
    expect(AppError.conflict('x').status).toBe(409);
  });

  it('sorts only by allow-listed keys and keeps a stable tie-break', () => {
    const allowed = { kg: 'weightKg', date: 'receivedAt' };
    expect(listSort('kg', allowed, { createdAt: -1 })).toEqual({ weightKg: 1, _id: 1 });
    expect(listSort('-date', allowed, { createdAt: -1 })).toEqual({ receivedAt: -1, _id: -1 });
    expect(listSort('password', allowed, { createdAt: -1 })).toEqual({ createdAt: -1, _id: -1 });
    expect(listSort('__proto__', allowed, { createdAt: -1 })).toEqual({ createdAt: -1, _id: -1 });
    expect(listSort(undefined, allowed, { createdAt: -1 })).toEqual({ createdAt: -1, _id: -1 });
  });

  it('builds a date range from either end and ignores invalid dates', () => {
    const a = new Date('2026-12-01T00:00:00Z');
    const b = new Date('2026-12-09T23:59:59Z');
    expect(dateRangeFilter(a, b)).toEqual({ $gte: a, $lte: b });
    expect(dateRangeFilter(a)).toEqual({ $gte: a });
    expect(dateRangeFilter(undefined, b)).toEqual({ $lte: b });
    expect(dateRangeFilter(new Date('nope'), null)).toBeUndefined();
    expect(dateRangeFilter()).toBeUndefined();
  });
});
