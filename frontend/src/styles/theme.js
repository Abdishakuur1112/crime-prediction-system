import { createTheme } from '@mui/material/styles';

// ============================================================
//  CRIME INTELLIGENCE PLATFORM — BRAND COLORS
// ============================================================
// Primary navy (sampled from the official SPF logo)
const SPF_NAVY      = '#1B3A6B';
const SPF_NAVY_DARK = '#0F2547';
const SPF_NAVY_DEEP = '#08172E';
const SPF_BLUE      = '#3B5F9C';
const SPF_GOLD      = '#C9A961';
const SPF_GOLD_LIGHT= '#E8C988';

const getTheme = (mode = 'light') => createTheme({
  palette: {
    mode,
    primary: {
      main: SPF_NAVY,
      dark: SPF_NAVY_DARK,
      light: SPF_BLUE,
      contrastText: '#FFFFFF',
    },
    secondary: {
      main: SPF_GOLD,
      dark: '#A8861F',
      light: SPF_GOLD_LIGHT,
      contrastText: SPF_NAVY_DARK,
    },
    error:   { main: '#DC2626', dark: '#991B1B', light: '#FEF2F2' },
    warning: { main: '#D97706', dark: '#9A3412', light: '#FFF7ED' },
    info:    { main: SPF_BLUE,  dark: SPF_NAVY,  light: '#EFF4FB' },
    success: { main: '#16A34A', dark: '#166534', light: '#F0FDF4' },
    background: mode === 'light' ? {
      default: '#F4F7FA',
      paper: '#FFFFFF',
    } : {
      default: '#0A1A2F',
      paper: '#0F2440',
    },
    text: mode === 'light' ? {
      primary: '#0F2547',
      secondary: '#475569',
      disabled: '#94A3B8',
    } : {
      primary: '#E2E8F0',
      secondary: '#94A3B8',
      disabled: '#64748B',
    },
    divider: mode === 'light' ? '#DDE5EF' : '#1E3A5F',
  },
  typography: {
    fontFamily: '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    h1: { fontWeight: 600 },
    h2: { fontWeight: 600 },
    h3: { fontWeight: 600 },
    h4: { fontWeight: 500 },
    h5: { fontWeight: 500 },
    h6: { fontWeight: 500 },
    button: { textTransform: 'none', fontWeight: 500 },
  },
  shape: { borderRadius: 6 },
  components: {
    MuiCard: {
      styleOverrides: {
        root: ({ theme }) => ({
          border: '1px solid',
          borderColor: theme.palette.divider,
          boxShadow: mode === 'light'
            ? '0 1px 2px rgba(15, 37, 71, 0.04)'
            : '0 1px 2px rgba(0, 0, 0, 0.3)',
        }),
      },
    },
    MuiButton: {
      styleOverrides: {
        root: { borderRadius: 6, fontWeight: 500 },
        containedPrimary: {
          background: `linear-gradient(135deg, ${SPF_NAVY} 0%, ${SPF_NAVY_DARK} 100%)`,
          '&:hover': {
            background: `linear-gradient(135deg, ${SPF_NAVY_DARK} 0%, ${SPF_NAVY_DEEP} 100%)`,
          },
        },
      },
    },
    MuiAppBar: {
      styleOverrides: {
        colorPrimary: {
          backgroundColor: SPF_NAVY,
        },
      },
    },
  },
});

export default getTheme;

// Export raw brand colors for use in custom components
export const SPF_COLORS = {
  navy: SPF_NAVY,
  navyDark: SPF_NAVY_DARK,
  navyDeep: SPF_NAVY_DEEP,
  blue: SPF_BLUE,
  gold: SPF_GOLD,
  goldLight: SPF_GOLD_LIGHT,
};
