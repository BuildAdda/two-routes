// Default message templates. Seeded into the Template collection and editable in
// Admin → Email & WhatsApp Templates. Placeholders use {{name}} syntax.

export interface DefaultTemplate {
  key: string;
  channel: 'email' | 'whatsapp';
  subject?: string;
  body: string;
}

const email = (key: string, subject: string, body: string): DefaultTemplate => ({ key, channel: 'email', subject, body });
const wa = (key: string, body: string): DefaultTemplate => ({ key, channel: 'whatsapp', body });

export const DEFAULT_TEMPLATES: DefaultTemplate[] = [
  email('generic', '{{title}}', 'Hi {{name}},\n\n{{body}}\n\n{{link}}\n\nTeam TwoRoutes'),
  wa('generic', '*{{title}}*\n{{body}}'),

  email('otp', 'Your TwoRoutes code: {{code}}', 'Hi {{name}},\n\nYour verification code is {{code}}. It is valid for {{minutes}} minutes.\nNever share this code with anyone.\n\nTeam TwoRoutes'),
  wa('otp', 'Your TwoRoutes code is *{{code}}*. Valid for {{minutes}} minutes. Do not share it.'),

  email(
    'welcome',
    'Welcome to TwoRoutes — your Suite ID is {{suiteId}}',
    'Hi {{name}},\n\nYour account is ready. Your personal Suite ID is {{suiteId}}.\nOpen "My Indian Address" in your account, copy the address and use it at any Indian online store.\n\nTeam TwoRoutes',
  ),

  email(
    'contact.owner',
    '[Website {{source}}] {{subject}}',
    'New message from the website.\n\nName: {{name}}\nEmail: {{email}}\nPhone: {{phone}}\nSubject: {{subject}}\n\n{{message}}\n\n(Reply to this email to answer the customer directly.)',
  ),
  email(
    'contact.autoreply',
    'We received your message — TwoRoutes',
    'Hi {{name}},\n\nThank you for contacting TwoRoutes. We received your message about "{{subject}}" and will reply within one working day.\n\nTeam TwoRoutes',
  ),

  email('ticket.staff', 'New ticket {{code}}: {{subject}}', 'Customer: {{name}}\n\n{{message}}'),
  email('ticket.reply', 'Reply on your ticket {{code}}', 'Hi {{name}},\n\nOur team replied to ticket {{code}}:\n\n{{message}}\n\nReply from your account: {{link}}'),
  wa('ticket.reply', 'New reply on ticket {{code}}. Open your TwoRoutes account to read it.'),

  email('parcel.received', 'Parcel received: {{description}}', 'Hi {{name}},\n\nWe received "{{description}}" ({{weight}} kg) at our warehouse. It is now in your locker.\n\nTeam TwoRoutes'),
  wa('parcel.received', '📦 We received *{{description}}* ({{weight}} kg). It is in your TwoRoutes locker.'),

  email('shipment.update', 'Shipment {{code}}: {{status}}', 'Hi {{name}},\n\n{{body}}\n\nTrack it here: {{link}}\n\nTeam TwoRoutes'),
  wa('shipment.update', '🚚 Shipment *{{code}}*: {{status}}. {{body}}'),

  email('invoice', 'Invoice {{number}} — TwoRoutes', 'Hi {{name}},\n\nThank you for your payment of ₹{{total}}. Your GST invoice {{number}} is ready to download from Payments & Invoices in your account.\n\nTeam TwoRoutes'),

  email(
    'records.notice',
    'Your old records will be removed on {{removeDate}}',
    'Hi {{name}},\n\n{{count}} of your old records (orders, invoices, chats) will be removed from your account on {{removeDate}}.\nPlease download anything you need from Records & Downloads: {{link}}\n\nTeam TwoRoutes',
  ),
  wa('records.notice', 'Reminder: {{count}} old records will be removed from your TwoRoutes account on {{removeDate}}. Download them from Records & Downloads.'),
];

/** Replaces {{var}} placeholders; unknown placeholders become empty. */
export function renderTemplate(text: string, vars: Record<string, string | number | undefined>): string {
  return text.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_m, key: string) => {
    const value = vars[key];
    return value === undefined || value === null ? '' : String(value);
  });
}
