/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // Slightly darker mid greys so timestamps and labels keep enough contrast on white.
        slate: { 400: '#6B7787', 500: '#4B5667' },
        background: '#F4F5F7',
        card: '#FFFFFF',
        primary: {
          DEFAULT: '#2563EB',
          50: '#EFF6FF',
          100: '#DBEAFE',
          500: '#3B82F6',
          600: '#2563EB',
          700: '#1D4ED8',
        },
        primaryText: '#0F172A',
        secondaryText: '#526071',
        border: '#E2E8F0',
        success: {
          DEFAULT: '#16A34A',
          50: '#F0FDF4',
          100: '#DCFCE7',
          600: '#16A34A',
          700: '#15803D',
        },
        warning: {
          DEFAULT: '#F59E0B',
          50: '#FFFBEB',
          100: '#FEF3C7',
          600: '#D97706',
        },
        error: {
          DEFAULT: '#EF4444',
          50: '#FEF2F2',
          100: '#FEE2E2',
          600: '#DC2626',
        },
      },
      fontFamily: {
        sans: [
          'Inter',
          '-apple-system',
          'BlinkMacSystemFont',
          'Segoe UI',
          'Roboto',
          'Helvetica Neue',
          'Arial',
          'sans-serif',
        ],
      },
      // 12px secondary text, 14px body text (24px page titles use text-2xl)
      fontSize: {
        caption: ['0.75rem', { lineHeight: '1rem' }],
        body: ['0.875rem', { lineHeight: '1.25rem' }],
      },
      // Ordinary panels are flat; real shadows (md and up) are reserved for menus and dialogs.
      boxShadow: {
        sm: 'none',
        subtle: 'none',
        card: 'none',
        hover: 'none',
      },
      // 6-8px corner radii throughout.
      borderRadius: {
        xl: '0.5rem',
        '2xl': '0.5rem',
      }
    },
  },
  plugins: [],
}
