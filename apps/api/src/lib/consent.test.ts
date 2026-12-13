import { describe, expect, it } from 'vitest';
import { legalConsents, marketingConsents, marketingState, needsReaccept, signupConsents } from './consent';

const v1 = { terms: '2026-12-01', privacy: '2026-12-01' };

describe('consent records', () => {
  it('records terms, privacy and both marketing purposes at signup with ip / agent / source', () => {
    const at = new Date('2026-12-07T10:00:00Z');
    const rows = signupConsents(v1, true, { ip: '1.2.3.4', userAgent: 'UA', at });
    expect(rows.map((r) => r.purpose)).toEqual(['terms', 'privacy', 'marketing_email', 'marketing_whatsapp']);
    expect(rows.every((r) => r.source === 'signup' && r.ip === '1.2.3.4' && r.userAgent === 'UA' && r.at === at)).toBe(true);
    expect(rows[0]).toMatchObject({ granted: true, version: '2026-12-01' });
    expect(signupConsents(v1, false, {}).filter((r) => r.purpose.startsWith('marketing')).every((r) => !r.granted)).toBe(true);
  });

  it('needs re-acceptance when a version changes or nothing was recorded', () => {
    const rows = signupConsents(v1, false, { at: new Date('2026-01-01') });
    expect(needsReaccept(rows, v1)).toBe(false);
    expect(needsReaccept(rows, { ...v1, terms: '2027-01-01' })).toBe(true);
    expect(needsReaccept([], v1)).toBe(true);
    expect(needsReaccept(undefined, v1)).toBe(true);
    const later = legalConsents({ ...v1, terms: '2027-01-01' }, { source: 'reaccept', at: new Date('2027-01-02') });
    expect(needsReaccept([...rows, ...later], { ...v1, terms: '2027-01-01' })).toBe(false);
  });

  it('latest marketing choice wins (append-only log)', () => {
    const first = marketingConsents({ marketing_email: true, marketing_whatsapp: true }, '1', { source: 'signup', at: new Date('2026-01-01') });
    const later = marketingConsents({ marketing_email: false }, '1', { source: 'profile', at: new Date('2026-02-01') });
    expect(later).toHaveLength(1);
    expect(marketingState([...first, ...later])).toEqual({ marketing_email: false, marketing_whatsapp: true });
  });

  it('clips very long user agents', () => {
    expect(legalConsents(v1, { source: 'profile', userAgent: 'x'.repeat(1000) })[0]?.userAgent).toHaveLength(300);
  });
});
