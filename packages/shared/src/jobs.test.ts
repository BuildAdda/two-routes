import { describe, expect, it } from 'vitest';
import { emailJobSchema, whatsappJobSchema } from './jobs';
import { checkRestricted } from './pricing';
import { contactSchema, prohibitedSchema, storeSchema } from './schemas';

describe('job payload schemas', () => {
  it('drops invalid / duplicate recipients and non-scalar vars', () => {
    const job = emailJobSchema.parse({ to: [' a@b.co ', 'a@b.co', 'nope', '', null], template: 'otp', vars: { code: 123456, name: 'Asha', x: null, ok: true, o: {} } });
    expect(job.to).toEqual(['a@b.co']);
    expect(job.vars).toEqual({ code: 123456, name: 'Asha', ok: 'yes' });
  });

  it('defaults missing vars and rejects a job without a template', () => {
    expect(emailJobSchema.parse({ to: ['a@b.co'], template: 'otp' }).vars).toEqual({});
    expect(emailJobSchema.safeParse({ to: ['a@b.co'] }).success).toBe(false);
  });

  it('cuts long WhatsApp text instead of rejecting it', () => {
    const job = whatsappJobSchema.parse({ to: '+91 98765 43210', text: 'x'.repeat(5000), chatSessionId: 'abc' });
    expect(job.text?.length).toBe(4096);
    expect(whatsappJobSchema.safeParse({ text: 'hi' }).success).toBe(false);
  });
});

describe('schema tightening keeps real payloads valid', () => {
  it('accepts a normal contact form and lower-cases / trims the email', () => {
    const v = contactSchema.parse({ name: 'Asha', email: ' Asha@Example.COM ', subject: 'Hello there', message: 'A message long enough' });
    expect(v.email).toBe('asha@example.com');
  });

  it('trims store URLs and upper-cases prohibited-item countries', () => {
    expect(storeSchema.parse({ name: 'Amazon', url: ' https://www.amazon.in ', category: 'general', published: true }).url).toBe('https://www.amazon.in');
    expect(prohibitedSchema.parse({ name: 'Lithium', level: 'warn', countries: ['us', '*'] }).countries).toEqual(['US', '*']);
  });
});

describe('checkRestricted', () => {
  it('is null-safe on partial rows and matches country codes case-insensitively', () => {
    const items = [
      { name: 'Battery', keywords: null, countries: ['us'], level: 'warn' as const },
      { name: 'Knife', level: 'block' as const },
    ];
    expect(checkRestricted('spare battery and a knife', 'US', items)).toEqual([
      { level: 'warn', name: 'Battery' },
      { level: 'block', name: 'Knife' },
    ]);
    expect(checkRestricted('', 'US', items)).toEqual([]);
  });
});
