import { createTheme } from '@mui/material/styles';

const getTheme = (mode) => createTheme({
  palette: {
    mode,
    ...(mode === 'light' ? {
      primary: { main: '#2563EB', dark: '#1E40AF', light: '#3B82F6' },
      secondary: { main: '#1E40AF' },
      error: { main: '#DC2626' },
      warning: { main: '#D97706' },
      info: { main: '#2563EB' },
      success: { main: '#16A34A' },
      background: { default: '#FAFBFC', paper: '#FFFFFF' },
      text: { primary: '#0F1729', secondary: '#64748B' },
      divider: '#DDE5EF',
    } : {
      primary: { main: '#3B82F6', dark: '#1E40AF', light: '#60A5FA' },
      secondary: { main: '#60A5FA' },
      error: { main: '#EF4444' },
      warning: { main: '#FBBF24' },
      info: { main: '#60A5FA' },
      success: { main: '#4ADE80' },
      background: { default: '#0F1419', paper: '#131A21' },
      text: { primary: '#E6EDF3', secondary: '#8A99A8' },
      divider: '#1F2A33',
    })
  },
  typography: {
    fontFamily: '"Inter", -apple-system, sans-serif',
    h1: { fontSize: '2rem', fontWeight: 600 },
    h2: { fontSize: '1.5rem', fontWeight: 600 },
    h3: { fontSize: '1.25rem', fontWeight: 500 },
    h4: { fontSize: '1.125rem', fontWeight: 500 },
    h5: { fontSize: '1rem', fontWeight: 500 },
    h6: { fontSize: '0.875rem', fontWeight: 500 },
    button: { textTransform: 'none', fontWeight: 500 },
  },
  shape: { borderRadius: 6 },
  components: {
    MuiButton: {
      styleOverrides: {
        root: { textTransform: 'none', fontWeight: 500, boxShadow: 'none' }
      }
    },
    MuiCard: {
      styleOverrides: {
        root: { boxShadow: 'none', border: `1px solid ${mode === 'light' ? '#DDE5EF' : '#1F2A33'}` }
      }
    },
    MuiPaper: {
      styleOverrides: {
        root: { backgroundImage: 'none' }
      }
    }
  }
});

export default getTheme;
