import { fireEvent, render, screen, waitFor } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { defineComponent, h } from 'vue'
import { describe, expect, test, vi } from 'vitest'
import { VApp } from 'vuetify/components'

import { calcBacIncrease, calcTimeTo, roundBac } from '../domain/bac'
import type { Clock } from '../domain/clock'
import { createDefaultPrefs } from '../domain/defaults'
import type { DrinkDraft, Prefs } from '../domain/types'
import { createAppVuetify } from '../plugins/vuetify'
import DrinkForm, { type DrinkFormValues } from './DrinkForm.vue'

const TIME_ZONE = 'America/New_York'
const NOW = Temporal.ZonedDateTime.from('2026-01-15T12:00:00-05:00[America/New_York]')
const clock: Clock = () => NOW.toInstant()

function setup({
  initial = null,
  prefs = createDefaultPrefs(),
  onSubmit = vi.fn<(draft: DrinkDraft) => void>(),
  onCancel = vi.fn<() => void>(),
}: {
  initial?: DrinkFormValues | null
  prefs?: Prefs
  onSubmit?: (draft: DrinkDraft) => void
  onCancel?: () => void
} = {}) {
  const user = userEvent.setup()
  const Harness = defineComponent({
    setup: () => () =>
      h(VApp, null, {
        default: () =>
          h(DrinkForm, {
            initial,
            prefs,
            submitLabel: 'Add Drink',
            clock,
            timeZone: TIME_ZONE,
            onSubmit,
            onCancel,
          }),
      }),
  })

  render(Harness, { global: { plugins: [createAppVuetify()] } })
  return { user, onSubmit, onCancel }
}

function nameInput() {
  return screen.getByRole('textbox', { name: 'Name' })
}

function abvInput() {
  return screen.getByRole('textbox', { name: 'A.B.V.' })
}

function volumeInput() {
  return screen.getByRole('textbox', { name: 'Volume' })
}

function timeInput() {
  return screen.getByLabelText('Time')
}

function dateInput() {
  return screen.getByLabelText('Date')
}

describe('DrinkForm', () => {
  test('starts blank with imperial units, current time, and Name focused', async () => {
    // given / when
    setup()

    // then
    expect(nameInput()).toHaveValue('')
    expect(abvInput()).toHaveValue('')
    expect(volumeInput()).toHaveValue('')
    expect(timeInput()).toHaveValue('12:00')
    expect(screen.getByRole('button', { name: 'oz' })).toHaveClass('v-btn--active')
    await waitFor(() => expect(nameInput()).toHaveFocus())
  })

  test('starts blank with metric units', () => {
    // given / when
    setup({ prefs: { ...createDefaultPrefs(), units: 'metric' } })

    // then
    expect(screen.getByRole('button', { name: 'ml' })).toHaveClass('v-btn--active')
    expect(screen.getByRole('button', { name: 'oz' })).not.toHaveClass('v-btn--active')
  })

  test('exposes the volume unit group and announces the live preview politely', async () => {
    // given
    const { user } = setup()

    // then
    const group = screen.getByRole('group', { name: 'Volume units' })
    expect(group).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'oz' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'ml' })).toHaveAttribute('aria-pressed', 'false')

    // when
    await user.type(abvInput(), '5')
    await user.type(volumeInput(), '16')

    // then
    expect(screen.getByRole('status')).toHaveTextContent(/this drink will add .* to your BAC/i)
  })

  test('pre-fills a template and focuses the selected volume', async () => {
    // given / when
    setup({ initial: { name: 'Wine', abv: 12, vol: 150, units: 'ml' } })

    // then
    expect(nameInput()).toHaveValue('Wine')
    expect(abvInput()).toHaveValue('12')
    expect(volumeInput()).toHaveValue('150')
    expect(timeInput()).toHaveValue('12:00')
    expect(screen.getByRole('button', { name: 'ml' })).toHaveClass('v-btn--active')
    await waitFor(() => expect(volumeInput()).toHaveFocus())
    expect(volumeInput()).toHaveProperty('selectionStart', 0)
    expect(volumeInput()).toHaveProperty('selectionEnd', 3)
  })

  test('converts a valid volume when toggling units', async () => {
    // given
    const { user } = setup()
    await user.type(volumeInput(), '10')

    // when
    await user.click(screen.getByRole('button', { name: 'ml' }))

    // then
    expect(volumeInput()).toHaveValue('295.7')

    // when
    await user.click(screen.getByRole('button', { name: 'oz' }))

    // then
    expect(volumeInput()).toHaveValue('10')
  })

  test('clears a blank volume when toggling units', async () => {
    // given
    const { user } = setup()

    // when
    await user.click(screen.getByRole('button', { name: 'ml' }))

    // then
    expect(volumeInput()).toHaveValue('')
  })

  test('clears an invalid volume when toggling units', async () => {
    // given
    const { user } = setup()
    await user.type(volumeInput(), 'abc')

    // when
    await user.click(screen.getByRole('button', { name: 'ml' }))

    // then
    expect(volumeInput()).toHaveValue('')
  })

  test('shows the live BAC and time preview, including at 100% ABV', async () => {
    // given
    const prefs = createDefaultPrefs()
    const { user } = setup({ prefs })
    const expectedBac = roundBac(calcBacIncrease(prefs, { abv: 100, vol: 16, units: 'oz' }))
    const expectedTime = calcTimeTo(expectedBac, 0)

    // when
    await user.type(abvInput(), '100')
    await user.type(volumeInput(), '16')

    // then
    expect(
      screen.getByText(
        `As of the time selected above, this drink will add ${expectedBac} to your BAC, and ${expectedTime} to the time it takes your BAC to reach zero.`,
      ),
    ).toBeInTheDocument()
  })

  test('hides the preview for out-of-range ABV and volume', async () => {
    // given
    const { user } = setup()

    // when
    await user.type(abvInput(), '101')
    await user.type(volumeInput(), '16')

    // then
    expect(screen.queryByText(/As of the time selected above/)).not.toBeInTheDocument()

    // when
    await user.clear(abvInput())
    await user.type(abvInput(), '0')

    // then
    expect(screen.queryByText(/As of the time selected above/)).not.toBeInTheDocument()

    // when
    await user.clear(abvInput())
    await user.type(abvInput(), '5')
    await user.clear(volumeInput())
    await user.type(volumeInput(), '0')

    // then
    expect(screen.queryByText(/As of the time selected above/)).not.toBeInTheDocument()
  })

  test('wraps a future time to yesterday and shows a hint', async () => {
    // given
    const { user, onSubmit } = setup()
    await user.type(nameInput(), 'Beer')
    await user.type(abvInput(), '5')
    await user.type(volumeInput(), '16')

    // when
    await fireEvent.update(timeInput(), '13:00')

    // then
    expect(screen.getByText('Yesterday')).toBeInTheDocument()

    // when
    await user.click(screen.getByRole('button', { name: 'Add Drink' }))

    // then
    expect(onSubmit).toHaveBeenCalledWith({
      name: 'Beer',
      abv: 5,
      vol: 16,
      units: 'oz',
      time: Temporal.ZonedDateTime.from('2026-01-14T13:00:00-05:00[America/New_York]')
        .epochMilliseconds,
    })
  })

  test('does not show the yesterday hint for an earlier time', async () => {
    // given
    setup()

    // when
    await fireEvent.update(timeInput(), '11:00')

    // then
    expect(screen.queryByText('Yesterday')).not.toBeInTheDocument()
  })

  test('blocks submission and shows inline errors for invalid values', async () => {
    // given
    const { user, onSubmit } = setup()

    // when
    await user.click(screen.getByRole('button', { name: 'Add Drink' }))

    // then
    expect(await screen.findByText('Drink name was invalid')).toBeInTheDocument()
    expect(screen.getByText('Drink abv was invalid')).toBeInTheDocument()
    expect(screen.getByText('Drink volume was invalid')).toBeInTheDocument()
    expect(onSubmit).not.toHaveBeenCalled()
    await waitFor(() => expect(nameInput()).toHaveFocus())

    // when
    await user.type(nameInput(), '   ')
    await user.type(abvInput(), '101')
    await user.type(volumeInput(), '0')
    await user.click(screen.getByRole('button', { name: 'Add Drink' }))

    // then
    expect(screen.getByText('Drink name was invalid')).toBeInTheDocument()
    expect(screen.getByText('Drink abv was invalid')).toBeInTheDocument()
    expect(screen.getByText('Drink volume was invalid')).toBeInTheDocument()
    expect(onSubmit).not.toHaveBeenCalled()
    expect(nameInput()).toHaveValue('   ')
    expect(abvInput()).toHaveValue('101')
    expect(volumeInput()).toHaveValue('0')
  })

  test('focuses the first invalid field in visual order', async () => {
    // given
    const { user, onSubmit } = setup()
    await user.type(nameInput(), 'Beer')
    await user.type(abvInput(), '101')
    await user.type(volumeInput(), '16')

    // when
    await user.click(screen.getByRole('button', { name: 'Add Drink' }))

    // then
    expect(onSubmit).not.toHaveBeenCalled()
    await waitFor(() => expect(abvInput()).toHaveFocus())
  })

  test('focuses the time field when the entered time cannot be resolved', async () => {
    // given
    const { user, onSubmit } = setup()
    await user.type(nameInput(), 'Beer')
    await user.type(abvInput(), '5')
    await user.type(volumeInput(), '16')
    await user.clear(timeInput())

    // when
    await user.click(screen.getByRole('button', { name: 'Add Drink' }))

    // then
    expect(onSubmit).not.toHaveBeenCalled()
    await waitFor(() => expect(timeInput()).toHaveFocus())
  })

  test('submits a trimmed valid drink', async () => {
    // given
    const { user, onSubmit } = setup()
    await user.type(nameInput(), '  House Beer  ')
    await user.type(abvInput(), '5')
    await user.type(volumeInput(), '16')

    // when
    await user.click(screen.getByRole('button', { name: 'Add Drink' }))

    // then
    expect(onSubmit).toHaveBeenCalledWith({
      name: 'House Beer',
      abv: 5,
      vol: 16,
      units: 'oz',
      time: NOW.epochMilliseconds,
    })
  })

  test('emits cancel', async () => {
    // given
    const { user, onCancel } = setup()

    // when
    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    // then
    expect(onCancel).toHaveBeenCalledOnce()
  })

  describe('editing a logged drink', () => {
    // Three days old, with seconds that a minute-precision input cannot hold.
    const time = Temporal.ZonedDateTime.from(
      '2026-01-12T21:15:42.123-05:00[America/New_York]',
    ).epochMilliseconds
    const initial: DrinkFormValues = { name: 'Wine', abv: 12, vol: 150, units: 'ml', time }

    function epoch(local: string): number {
      return Temporal.PlainDateTime.from(local).toZonedDateTime(TIME_ZONE).epochMilliseconds
    }

    function save(user: ReturnType<typeof userEvent.setup>) {
      return user.click(screen.getByRole('button', { name: 'Add Drink' }))
    }

    test('pre-fills the date and time and keeps the exact timestamp', async () => {
      // given
      const { user, onSubmit } = setup({ initial })
      expect(dateInput()).toHaveValue('2026-01-12')
      expect(timeInput()).toHaveValue('21:15')

      // when
      await save(user)

      // then
      expect(onSubmit).toHaveBeenCalledWith(initial)
    })

    test('keeps the date when only the time changes, with no Yesterday hint', async () => {
      // given
      const { user, onSubmit } = setup({ initial })

      // when
      await fireEvent.update(timeInput(), '23:30')
      await save(user)

      // then
      expect(screen.queryByText('Yesterday')).not.toBeInTheDocument()
      expect(onSubmit).toHaveBeenCalledWith({ ...initial, time: epoch('2026-01-12T23:30') })
    })

    test.each([
      ['2026-01-16', '09:00', 'Drink date is in the future', dateInput],
      ['2026-01-15', '13:00', 'Drink time is in the future', timeInput],
      ['', '09:00', 'Drink date was invalid', dateInput],
      ['2026-01-12', '', 'Drink time was invalid', timeInput],
    ])('rejects date "%s" and time "%s"', async (date, clockTime, message, field) => {
      // given
      const { user, onSubmit } = setup({ initial })

      // when
      await fireEvent.update(dateInput(), date)
      await fireEvent.update(timeInput(), clockTime)
      await save(user)

      // then
      expect(await screen.findByText(message)).toBeInTheDocument()
      await waitFor(() => expect(field()).toHaveFocus())
      expect(onSubmit).not.toHaveBeenCalled()
    })

    test('clears the future time error once the date is moved back', async () => {
      // given
      setup({ initial })
      await fireEvent.update(dateInput(), '2026-01-15')
      await fireEvent.update(timeInput(), '13:00')
      expect(await screen.findByText('Drink time is in the future')).toBeInTheDocument()

      // when
      await fireEvent.update(dateInput(), '2026-01-14')

      // then
      await waitFor(() =>
        expect(screen.queryByText('Drink time is in the future')).not.toBeInTheDocument(),
      )
    })
  })
})
