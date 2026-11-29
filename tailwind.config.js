/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        bordeaux: '#4E0000',
        soleil: '#F3C64F',
        creme: '#E8C98B',
      },
    },
  },
  plugins: [],
};