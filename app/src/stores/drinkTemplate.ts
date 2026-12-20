import { defineStore } from 'pinia'
import { ref } from 'vue'

import type { DrinkDraft } from '../domain/types'

/** Values handed from a logged drink into the custom drink form. */
export type DrinkTemplate = Pick<DrinkDraft, 'name' | 'abv' | 'vol' | 'units'>

/**
 * Transient handoff for the custom drink form. This store is intentionally
 * outside the persistence envelope so unfinished form values never survive a
 * reload.
 */
export const useDrinkTemplateStore = defineStore('drinkTemplate', () => {
  const template = ref<DrinkTemplate | null>(null)

  function setTemplate(value: DrinkTemplate) {
    template.value = { ...value }
  }

  function consumeTemplate(): DrinkTemplate | null {
    const value = template.value
    template.value = null
    return value ? { ...value } : null
  }

  function clearTemplate() {
    template.value = null
  }

  return { template, setTemplate, consumeTemplate, clearTemplate }
})
