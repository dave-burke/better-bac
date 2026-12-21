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

const timeZone = 'UTC'

function instant(iso: string): Temporal.Instant {
  return Temporal.Instant.from(iso)
}

describe('formatting', () => {
  describe('time formatting', () => {
    test('formats morning and evening hours with AM/PM', () => {
      expect(formatTime(instant('2024-01-15T01:02:00Z'), timeZone)).toBe('1:02 AM')
      expect(formatTime(instant('2024-01-15T11:59:00Z'), timeZone)).toBe('11:59 AM')
      expect(formatTime(instant('2024-01-15T13:09:00Z'), timeZone)).toBe('1:09 PM')
      expect(formatTime(instant('2024-01-15T23:59:00Z'), timeZone)).toBe('11:59 PM')
    })

    test('formats noon as 12 PM', () => {
      expect(formatTime(instant('2024-01-15T12:00:00Z'), timeZone)).toBe('12:00 PM')
      expect(formatTime(instant('2024-01-15T12:05:00Z'), timeZone)).toBe('12:05 PM')
    })

    test('formats the midnight hour as 12 AM', () => {
      expect(formatTime(instant('2024-01-15T00:00:00Z'), timeZone)).toBe('12:00 AM')
      expect(formatTime(instant('2024-01-15T00:59:00Z'), timeZone)).toBe('12:59 AM')
    })
  })

  describe('date formatting', () => {
    test('formats single-digit month and day with and without year', () => {
      // given
      const value = instant('2024-01-05T12:00:00Z')

      // when / then
      expect(formatDate(value, timeZone)).toBe('1/5')
      expect(formatDate(value, timeZone, true)).toBe('1/5/2024')
    })

    test('formats double-digit month and day with and without year', () => {
      // given
      const value = instant('2023-12-31T12:00:00Z')

      // when / then
      expect(formatDate(value, timeZone)).toBe('12/31')
      expect(formatDate(value, timeZone, true)).toBe('12/31/2023')
    })

    test('combines date and time', () => {
      expect(formatDateTime(instant('2024-01-15T13:09:00Z'), timeZone)).toBe('1/15 1:09 PM')
      expect(formatDateTime(instant('2024-01-15T00:05:00Z'), timeZone)).toBe('1/15 12:05 AM')
    })

    test('uses the requested timezone', () => {
      // given
      const value = instant('2024-01-15T00:05:00Z')

      // when / then
      expect(formatDateTime(value, 'UTC')).toBe('1/15 12:05 AM')
      expect(formatDateTime(value, 'America/Los_Angeles')).toBe('1/14 4:05 PM')
    })
  })

  describe('value formatting', () => {
    test('returns drink names unchanged', () => {
      expect(formatName('Rum & Cola')).toBe('Rum & Cola')
    })

    test('formats ABV as a percentage', () => {
      expect(formatAbv(5)).toBe('5%')
      expect(formatAbv(12.5)).toBe('12.5%')
    })

    test('formats volume with its units', () => {
      expect(formatVol(355, 'ml')).toBe('355ml')
      expect(formatVol(1.5, 'oz')).toBe('1.5oz')
      expect(formatVol(12, { units: 'oz' })).toBe('12oz')
    })

    test('rounds BAC to four decimal places', () => {
      expect(formatBac(0.123456)).toBe('0.1235')
      expect(formatBac(0.08)).toBe('0.08')
    })
  })
})
