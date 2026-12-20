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
      // v2 redesign (web only, admin keeps the preset): stronger headings, softer radii, brand glow.
      fontWeight: { bold: '700', extrabold: '800', black: '800' },
      borderRadius: { '2xl': '1.25rem', '3xl': '1.75rem' },
      colors: {
        teal: { 300: '#5eead4', 400: '#2dd4bf', 500: '#14b8a6', 800: '#134e4a', 900: '#042f2e' },
        midnight: { DEFAULT: '#06141b', 2: '#0a1f27', 3: '#0f2a33' },
      },
      boxShadow: {
        glow: '0 10px 40px -10px rgba(20,184,166,.55)',
        float: '0 24px 60px -20px rgba(6,20,27,.35)',
        soft: '0 2px 4px rgba(16,24,40,.04), 0 12px 32px -12px rgba(16,24,40,.12)',
      },
      keyframes: {
        'fade-in': { from: { opacity: '0', transform: 'translateY(4px)' }, to: { opacity: '1', transform: 'none' } },
        marquee: { from: { transform: 'translateX(0)' }, to: { transform: 'translateX(-50%)' } },
        floaty: { '0%,100%': { transform: 'translateY(0)' }, '50%': { transform: 'translateY(-8px)' } },
        dash: { to: { strokeDashoffset: '0' } },
        ping2: { '0%': { transform: 'scale(1)', opacity: '.7' }, '100%': { transform: 'scale(2.4)', opacity: '0' } },
      },
      animation: {
        'fade-in': 'fade-in .2s ease-out',
        marquee: 'marquee 45s linear infinite',
        floaty: 'floaty 6s ease-in-out infinite',
        ping2: 'ping2 1.8s cubic-bezier(0,0,.2,1) infinite',
      },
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
