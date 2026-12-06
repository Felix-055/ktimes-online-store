/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#eef7f4',
          100: '#d7ece5',
          500: '#0f766e',
          600: '#0b5f59',
          700: '#084a46',
        },
      },
    },
  },
  plugins: [],
};
