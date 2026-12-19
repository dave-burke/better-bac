import { describe, expect, test } from 'vitest'

import {
  formatAbv,
  formatBac,
  formatDate,
  formatDateTime,
  formatName,
  formatTime,
  formatVol,
} from './formatting'
import legacy from './fixtures/legacy-parity.json'

const timeZone = 'UTC'

type FormattingCase = {
  epoch: number
  time: string
  date: string
  dateWithYear: string
  dateTime: string
}

type ValueFormattingCase = {
  name: string
  formattedName: string
  abv: number
  formattedAbv: string
  vol: number
  units: string
  formattedVol: string
  bac: number
  formattedBac: string
}

const formattingCases = legacy.formatting as unknown as (FormattingCase | ValueFormattingCase)[]

function instant(epoch: number): Temporal.Instant {
  return Temporal.Instant.fromEpochMilliseconds(epoch)
}

describe('formatting', () => {
  describe('date/time formatting', () => {
    test('matches legacy formatting outside the approved midnight change', () => {
      // given
      const cases = formattingCases.filter(
        (entry): entry is FormattingCase => 'epoch' in entry && !entry.time.startsWith('0:'),
      )

      // when / then
      for (const { epoch, time, date, dateWithYear, dateTime } of cases) {
        expect(formatTime(instant(epoch), timeZone)).toBe(time)
        expect(formatDate(instant(epoch), timeZone)).toBe(date)
        expect(formatDate(instant(epoch), timeZone, true)).toBe(dateWithYear)
        expect(formatDateTime(instant(epoch), timeZone)).toBe(dateTime)
      }
    })

    test('renders midnight as 12:xx AM (approved behavior change)', () => {
      // given
      const cases = formattingCases.filter(
        (entry): entry is FormattingCase => 'epoch' in entry && entry.time.startsWith('0:'),
      )
      expect(cases.length).toBeGreaterThan(0)

      // when / then
      for (const { epoch, time, date } of cases) {
        const expectedTime = time.replace(/^0:/, '12:')
        expect(formatTime(instant(epoch), timeZone)).toBe(expectedTime)
        expect(formatDateTime(instant(epoch), timeZone)).toBe(`${date} ${expectedTime}`)
      }
    })
  })

  describe('value formatting', () => {
    test('formats names, ABV, volume, and BAC like legacy', () => {
      // given
      const entry = formattingCases.find(
        (item): item is ValueFormattingCase => 'formattedBac' in item,
      )!

      // when / then
      expect(formatName(entry.name)).toBe(entry.formattedName)
      expect(formatAbv(entry.abv)).toBe(entry.formattedAbv)
      expect(formatVol(entry.vol, entry.units)).toBe(entry.formattedVol)
      expect(formatBac(entry.bac)).toBe(entry.formattedBac)
    })
  })
})
