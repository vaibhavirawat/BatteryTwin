// Central design tokens for BatteryTwin's dark theme.
export const colors = {
    background: '#0B0D0F', // near-black app background
    surface: '#14181C', // cards and tab bar
    surfaceRaised: '#1B2126',
    border: '#262E35',
    textPrimary: '#F2F5F7',
    textSecondary: '#8A96A3',
    accent: '#22E58B', // electric green: healthy / primary
    accentMuted: 'rgba(34, 229, 139, 0.15)',
    warning: '#FFB020', // amber: at risk
    critical: '#FF4D4F', // red: will fail / critical
    info: '#3BA7FF', // blue: estimated or simulated values
  } as const;
  
  export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
  export const radius = { sm: 8, md: 14, lg: 20, pill: 999 } as const;
  export const fontSize = { caption: 12, body: 15, subtitle: 17, title: 24, display: 44 } as const;