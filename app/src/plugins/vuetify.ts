import '@mdi/font/css/materialdesignicons.css'
import 'vuetify/styles'
import { createVuetify } from 'vuetify'

export function createAppVuetify() {
  return createVuetify({
    theme: {
      defaultTheme: 'system',
    },
  })
}

export default createAppVuetify()
