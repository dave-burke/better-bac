/**
 * Registry of User Manual topics shared by the table of contents and entry view.
 */
import type { Component } from 'vue'

import AbvHowtoTopic from './AbvHowtoTopic.vue'
import AccuracyTopic from './AccuracyTopic.vue'
import AddingADrinkTopic from './AddingADrinkTopic.vue'
import CalculationsTopic from './CalculationsTopic.vue'
import GraphingTopic from './GraphingTopic.vue'
import MainScreenTopic from './MainScreenTopic.vue'
import PreferencesTopic from './PreferencesTopic.vue'
import SourceCodeTopic from './SourceCodeTopic.vue'
import WhenToAddTopic from './WhenToAddTopic.vue'

export interface ManualTopic {
  readonly slug: string
  readonly title: string
  readonly component: Component
}

export const MANUAL_TOPICS: readonly ManualTopic[] = [
  {
    slug: 'main-screen',
    title: 'Main screen',
    component: MainScreenTopic,
  },
  {
    slug: 'preferences',
    title: 'Preferences',
    component: PreferencesTopic,
  },
  {
    slug: 'adding-a-drink',
    title: 'Adding a drink',
    component: AddingADrinkTopic,
  },
  {
    slug: 'graphing-your-drinks',
    title: 'Graphing your drinks',
    component: GraphingTopic,
  },
  {
    slug: 'abv-howto',
    title: 'How do I know the ABV of my drink?',
    component: AbvHowtoTopic,
  },
  {
    slug: 'calculations',
    title: 'How is my BAC calculated?',
    component: CalculationsTopic,
  },
  {
    slug: 'accuracy',
    title: 'How accurate is this?',
    component: AccuracyTopic,
  },
  {
    slug: 'when-to-add',
    title: 'When should I add a drink?',
    component: WhenToAddTopic,
  },
  {
    slug: 'source-code',
    title: 'Where can I find the source code?',
    component: SourceCodeTopic,
  },
]

export function findManualTopic(slug: unknown): ManualTopic | undefined {
  if (typeof slug !== 'string') {
    return undefined
  }
  return MANUAL_TOPICS.find((topic) => topic.slug === slug)
}
