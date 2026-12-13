import { describe, expect, it } from 'vitest';
import { DEFAULT_TEMPLATES, renderTemplate } from '@tworoutes/db';
import { placeholderOrder } from './templates';

describe('message templates', () => {
  it('fills placeholders and blanks unknown ones', () => {
    expect(renderTemplate('Hi {{name}}, code {{ code }}{{missing}}', { name: 'Asha', code: 123456 })).toBe('Hi Asha, code 123456');
  });

  it('lists WhatsApp parameters in order of first use', () => {
    expect(placeholderOrder('{{code}} for {{name}}, again {{code}}')).toEqual(['code', 'name']);
  });

  it('has a generic fallback for both channels', () => {
    expect(DEFAULT_TEMPLATES.some((t) => t.key === 'generic' && t.channel === 'email')).toBe(true);
    expect(DEFAULT_TEMPLATES.some((t) => t.key === 'generic' && t.channel === 'whatsapp')).toBe(true);
  });
});
