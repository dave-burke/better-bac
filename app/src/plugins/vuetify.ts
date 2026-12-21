import '@mdi/font/css/materialdesignicons.css'
import 'vuetify/styles'
import { createVuetify } from 'vuetify'
import { md3 } from 'vuetify/blueprints'

export function createAppVuetify() {
  return createVuetify({
    blueprint: md3,
    theme: {
      defaultTheme: 'system',
      themes: {
        light: {
          colors: {
            warning: '#9A5300',
          },
          variables: {
            'medium-emphasis-opacity': 0.65,
          },
        },
        dark: {
          colors: {
            error: '#F28B96',
          },
        },
      },
    },
  })
}

export default createAppVuetify()
