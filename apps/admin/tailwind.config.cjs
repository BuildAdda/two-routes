/** @type {import('tailwindcss').Config} */
module.exports = {
  presets: [require('@tworoutes/ui/tailwind-preset')],
  content: ['./src/**/*.{ts,tsx}', '../../packages/ui/src/**/*.{ts,tsx}'],
};
