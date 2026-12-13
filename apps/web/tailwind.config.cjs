/** @type {import('tailwindcss').Config} */
module.exports = {
  presets: [require('@tworoutes/ui/tailwind-preset')],
  content: ['./src/**/*.{ts,tsx}', '../../packages/ui/src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      // Mobile readability: "small" text never goes below 14px on the public site.
      fontSize: {
        xs: ['0.875rem', { lineHeight: '1.25rem' }],
        sm: ['0.9375rem', { lineHeight: '1.375rem' }],
        legal: ['0.8125rem', { lineHeight: '1.25rem' }],
      },
      // One z-index scale for everything that floats (see globals.css for notes).
      zIndex: {
        announce: '30',
        header: '40',
        chat: '45',
        cookie: '50',
        menu: '60',
        modal: '70',
        skip: '80',
      },
      screens: { xs: '400px' },
      // Headings: Plus Jakarta Sans, falling back to the body font.
      fontFamily: {
        display: [
          'var(--font-display)',
          'var(--font-inter)',
          'Inter',
          'system-ui',
          '-apple-system',
          'Segoe UI',
          'Roboto',
          'sans-serif',
        ],
      },
    },
  },
};
