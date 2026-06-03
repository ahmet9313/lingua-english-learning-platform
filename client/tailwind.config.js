/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  safelist: [
    // teacher personality accent colors (constructed dynamically in Assistant)
    'border-emerald-500', 'bg-emerald-50', 'dark:bg-emerald-900/30', 'text-emerald-500', 'text-emerald-600',
    'border-blue-500', 'bg-blue-50', 'dark:bg-blue-900/30', 'text-blue-500', 'text-blue-600',
    'border-red-500', 'bg-red-50', 'dark:bg-red-900/30', 'text-red-500', 'text-red-600',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
