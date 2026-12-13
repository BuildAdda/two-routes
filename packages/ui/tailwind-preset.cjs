// Design tokens shared by web + admin — TwoRoutes UI Style Guide v2.2, "Minimalism UI" (client decision).
// Background #FFFFFF · surface #F6F6F7 · hairline #E5E7EB · body #374151 · ink/button #111827 · accent teal #0F766E
// · success #10B981 · warning #F59E0B · error #DC2626. Weights 300 / 400 / 600 only. Buttons are pills.
// Colour names are kept from v2.1 so components did not have to change: "navy" = ink (text, dark buttons,
// dark blocks), "teal" = brand accent, "orange" = warm highlight (badges, offers, warning).
/** @type {import('tailwindcss').Config} */
module.exports = {
  theme: {
    container: { center: true, padding: { DEFAULT: '1rem', md: '1.5rem' }, screens: { '2xl': '1200px' } },
    extend: {
      colors: {
        navy: { DEFAULT: '#111827', 50: '#f6f6f7', 100: '#e5e7eb', 600: '#1f2937', 700: '#111827', 900: '#030712' },
        teal: { DEFAULT: '#0f766e', 50: '#f0fdfa', 100: '#ccfbf1', 600: '#0f766e', 700: '#115e59' },
        orange: { DEFAULT: '#f59e0b', 50: '#fffbeb', 100: '#fef3c7', 600: '#f59e0b', 700: '#b45309' },
        ink: { DEFAULT: '#374151', soft: '#4b5563', mute: '#6b7280' },
        success: '#10b981',
        danger: '#dc2626',
        line: '#e5e7eb',
        surface: '#f6f6f7',
      },
      fontFamily: {
        sans: ['var(--font-inter)', 'Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      // Guide: inputs 8px, cards 12px, buttons pill.
      borderRadius: { lg: '0.5rem', xl: '0.75rem', '2xl': '0.75rem' },
      // Guide: weights 300 / 400 / 600 only — heavier classes map to semibold.
      fontWeight: { bold: '600', extrabold: '600', black: '600' },
      boxShadow: {
        card: '0 1px 2px rgba(16,24,40,.04), 0 1px 3px rgba(16,24,40,.06)',
        pop: '0 12px 32px -8px rgba(17,24,39,.16)',
      },
      keyframes: {
        'fade-in': { from: { opacity: '0', transform: 'translateY(4px)' }, to: { opacity: '1', transform: 'none' } },
      },
      animation: { 'fade-in': 'fade-in .2s ease-out' },
    },
  },
  plugins: [],
};
