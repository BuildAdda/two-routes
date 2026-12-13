import { describe, expect, it } from 'vitest';
import { brandingSchema, resolveActiveTheme } from './storefront';

const at = (s: string) => new Date(s);

describe('resolveActiveTheme', () => {
  it('defaults when branding is missing or partial', () => {
    expect(resolveActiveTheme(undefined).key).toBe('default');
    expect(resolveActiveTheme({}).key).toBe('default');
    expect(resolveActiveTheme({ theme: { key: 'default' }, themeSchedule: null }).source).toBe('default');
  });

  it('uses the schedule entry covering now', () => {
    const b = { themeSchedule: [{ key: 'diwali' as const, startAt: at('2026-10-25'), endAt: at('2026-11-05'), effects: true, decorateLogo: true }] };
    expect(resolveActiveTheme(b, at('2026-10-30')).key).toBe('diwali');
    expect(resolveActiveTheme(b, at('2026-11-10')).key).toBe('default');
  });

  it('manual theme wins over schedule while within its dates', () => {
    const b = {
      theme: { key: 'holi' as const, endAt: at('2026-12-10') },
      themeSchedule: [{ key: 'christmas' as const, startAt: at('2026-12-01'), endAt: at('2027-01-02') }],
    };
    expect(resolveActiveTheme(b, at('2026-12-05'))).toMatchObject({ key: 'holi', source: 'manual', effects: true });
    expect(resolveActiveTheme(b, at('2026-12-20'))).toMatchObject({ key: 'christmas', source: 'schedule' });
  });

  it('ignores unknown keys and broken dates', () => {
    const b = { themeSchedule: [{ key: 'nope' as never, startAt: at('2026-01-01'), endAt: at('2027-01-01') }, { key: 'winter' as const, startAt: 'bad' as never, endAt: at('2027-01-01') }] };
    expect(resolveActiveTheme(b, at('2026-06-01')).key).toBe('default');
  });

  it('rejects a schedule item ending before it starts', () => {
    const base = { defaultTitle: 'TwoRoutes — Shop India', defaultDescription: 'Ship from India to the world with your own address.' };
    const bad = brandingSchema.safeParse({ ...base, themeSchedule: [{ key: 'diwali', startAt: '2026-11-05', endAt: '2026-10-25' }] });
    expect(bad.success).toBe(false);
    const good = brandingSchema.safeParse(base);
    expect(good.success && good.data.themeSchedule).toEqual([]);
  });
});
