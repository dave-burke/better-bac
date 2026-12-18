import '@mdi/font/css/materialdesignicons.css'
import 'vuetify/styles'
import { createVuetify } from 'vuetify'
import { md3 } from 'vuetify/blueprints'

export function createAppVuetify() {
  return createVuetify({
    blueprint: md3,
    theme: {
      defaultTheme: 'system',
    },
  })
}

export default createAppVuetify()
