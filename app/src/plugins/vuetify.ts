import '@mdi/font/css/materialdesignicons.css'
import 'vuetify/styles'
import { createVuetify } from 'vuetify'

// Mojo-inspired light and dark palettes. Semantic colors and generated on-*
// colors are adjusted only where WCAG AA contrast requires it.
const lightColors = {
  background: '#E4E4E2',
  surface: '#F5F5F4',
  primary: '#1F75BF',
  secondary: '#6385B0',
  accent: '#EDC240',
  link: '#1F5592',
  warning: '#8A4B00',
  success: '#1B5E20',
  info: '#0D47A1',
  'on-secondary': '#000000',
}

const darkColors = {
  background: '#121212',
  surface: '#242424',
  primary: '#7AA7D9',
  secondary: '#6385B0',
  accent: '#EDC240',
  link: '#7AA7D9',
  error: '#F28B96',
  info: '#42A5F5',
  'on-primary': '#000000',
  'on-secondary': '#000000',
  'on-link': '#000000',
  'on-error': '#000000',
  'on-warning': '#000000',
  'on-success': '#000000',
  'on-info': '#000000',
}

export function createAppVuetify() {
  return createVuetify({
    theme: {
      defaultTheme: 'system',
      themes: {
        light: { colors: lightColors },
        dark: { colors: darkColors },
      },
    },
  })
}

export default createAppVuetify()
