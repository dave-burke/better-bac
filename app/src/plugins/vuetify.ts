import '@mdi/font/css/materialdesignicons.css'
import 'vuetify/styles'
import { createVuetify } from 'vuetify'

import { darkThemeColors, lightThemeColors } from '../theme/colors'

// Mojo-inspired light and dark palettes. Semantic colors and generated on-*
// colors are adjusted only where WCAG AA contrast requires it.
export function createAppVuetify() {
  return createVuetify({
    theme: {
      defaultTheme: 'system',
      themes: {
        light: { colors: lightThemeColors },
        dark: { colors: darkThemeColors },
      },
    },
  })
}

export default createAppVuetify()
