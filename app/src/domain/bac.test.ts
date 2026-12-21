import { describe, expect, test } from 'vitest'

import { calcBacDecrease, calcBacIncrease, calcTbw, calcTimeTo, roundBac } from './bac'
import type { Prefs } from './types'

const basePrefs: Prefs = {
  gender: 'm',
  height: 68,
  weight: 180,
  age: 25,
  limit: 0.08,
  units: 'imperial',
  calc: 'widmark',
  theme: 'system',
  historyMaxDays: 7,
  historyMaxLength: 30,
  alarms: false,
  customDrinkUrl: '',
  importNew: true,
  importUpdated: true,
}

function makePrefs(overrides: Partial<Prefs>): Prefs {
  return { ...basePrefs, ...overrides }
}

describe('bac', () => {
  describe('calcBacIncrease', () => {
    describe('Widmark', () => {
      test('calculates ounce and milliliter drinks for an imperial male profile', () => {
        // given
        const prefs = makePrefs({
          calc: 'widmark',
          gender: 'm',
          units: 'imperial',
          height: 68,
          weight: 180,
          age: 25,
        })

        // when
        const beerOz = calcBacIncrease(prefs, { abv: 5, vol: 16, units: 'oz' })
        const beerMl = calcBacIncrease(prefs, { abv: 5, vol: 500, units: 'ml' })

        // then
        expect(beerOz).toBe(0.035442483660130725)
        expect(beerMl).toBe(0.03743612336601307)
      })

      test('calculates ounce and milliliter drinks for an imperial female profile', () => {
        // given
        const prefs = makePrefs({
          calc: 'widmark',
          gender: 'f',
          units: 'imperial',
          height: 64,
          weight: 140,
          age: 40,
        })

        // when
        const wineOz = calcBacIncrease(prefs, { abv: 12, vol: 5, units: 'oz' })
        const wineMl = calcBacIncrease(prefs, { abv: 12, vol: 150, units: 'ml' })

        // then
        expect(wineOz).toBe(0.04225480519480519)
        expect(wineMl).toBe(0.043099901298701296)
      })

      test('calculates ounce and milliliter drinks for a metric male profile', () => {
        // given
        const prefs = makePrefs({
          calc: 'widmark',
          gender: 'm',
          units: 'metric',
          height: 175,
          weight: 82,
          age: 25,
        })

        // when
        const cocktailOz = calcBacIncrease(prefs, { abv: 28, vol: 3, units: 'oz' })
        const beerMl = calcBacIncrease(prefs, { abv: 5, vol: 500, units: 'ml' })

        // then
        expect(cocktailOz).toBe(0.03704994143675169)
        expect(beerMl).toBe(0.03727047680244664)
      })

      test('calculates ounce and milliliter drinks for a metric female profile', () => {
        // given
        const prefs = makePrefs({
          calc: 'widmark',
          gender: 'f',
          units: 'metric',
          height: 165,
          weight: 60,
          age: 40,
        })

        // when
        const beerOz = calcBacIncrease(prefs, { abv: 5, vol: 16, units: 'oz' })
        const wineMl = calcBacIncrease(prefs, { abv: 12, vol: 150, units: 'ml' })

        // then
        expect(beerOz).toBe(0.05961877276162989)
        expect(wineMl).toBe(0.04560836116264686)
      })
    })

    describe('Watson', () => {
      test('calculates ounce and milliliter drinks for an imperial male profile', () => {
        // given
        const prefs = makePrefs({
          calc: 'watson',
          gender: 'm',
          units: 'imperial',
          height: 68,
          weight: 180,
          age: 25,
        })

        // when
        const beerOz = calcBacIncrease(prefs, { abv: 5, vol: 16, units: 'oz' })
        const beerMl = calcBacIncrease(prefs, { abv: 5, vol: 500, units: 'ml' })

        // then
        expect(beerOz).toBe(0.03246565139120823)
        expect(beerMl).toBe(0.034291844281963704)
      })

      test('calculates ounce and milliliter drinks for an imperial female profile', () => {
        // given
        const prefs = makePrefs({
          calc: 'watson',
          gender: 'f',
          units: 'imperial',
          height: 64,
          weight: 140,
          age: 40,
        })

        // when
        const wineOz = calcBacIncrease(prefs, { abv: 12, vol: 5, units: 'oz' })
        const wineMl = calcBacIncrease(prefs, { abv: 12, vol: 150, units: 'ml' })

        // then
        expect(wineOz).toBe(0.036235733924852735)
        expect(wineMl).toBe(0.036960448603349794)
      })

      test('calculates ounce and milliliter drinks for a metric male profile', () => {
        // given
        const prefs = makePrefs({
          calc: 'watson',
          gender: 'm',
          units: 'metric',
          height: 175,
          weight: 82,
          age: 25,
        })

        // when
        const cocktailOz = calcBacIncrease(prefs, { abv: 28, vol: 3, units: 'oz' })
        const beerMl = calcBacIncrease(prefs, { abv: 5, vol: 500, units: 'ml' })

        // then
        expect(cocktailOz).toBe(0.03380884487652753)
        expect(beerMl).toBe(0.03401008800079257)
      })

      test('calculates ounce and milliliter drinks for a metric female profile', () => {
        // given
        const prefs = makePrefs({
          calc: 'watson',
          gender: 'f',
          units: 'metric',
          height: 165,
          weight: 60,
          age: 40,
        })

        // when
        const beerOz = calcBacIncrease(prefs, { abv: 5, vol: 16, units: 'oz' })
        const wineMl = calcBacIncrease(prefs, { abv: 12, vol: 150, units: 'ml' })

        // then
        expect(beerOz).toBe(0.049280263700041196)
        expect(wineMl).toBe(0.03769940173053152)
      })

      test('accounts for older ages in the Watson profile', () => {
        // given
        const prefs = makePrefs({
          calc: 'watson',
          gender: 'm',
          units: 'imperial',
          height: 72,
          weight: 220,
          age: 65,
        })

        // when
        const result = calcBacIncrease(prefs, { abv: 5, vol: 16, units: 'oz' })

        // then
        expect(result).toBe(0.030228586702770163)
      })
    })

    test('returns zero when the drink has no alcohol or no volume', () => {
      // given
      const widmark = makePrefs({ calc: 'widmark' })
      const watson = makePrefs({ calc: 'watson', units: 'metric' })

      // when / then
      expect(calcBacIncrease(widmark, { abv: 0, vol: 16, units: 'oz' })).toBe(0)
      expect(calcBacIncrease(watson, { abv: 5, vol: 0, units: 'ml' })).toBe(0)
    })

    test('handles a large pure-alcohol drink', () => {
      // given
      const prefs = makePrefs({ calc: 'widmark', gender: 'm', units: 'imperial' })

      // when
      const result = calcBacIncrease(prefs, { abv: 100, vol: 750, units: 'ml' })

      // then
      expect(result).toBe(1.1252988562091502)
    })
  })

  describe('calcTbw', () => {
    test('calculates total body water for male profiles', () => {
      // when / then
      expect(calcTbw(175, 82, 'm', 25)).toBe(46.4314)
      expect(calcTbw(183, 95, 'm', 65)).toBe(47.8548)
    })

    test('calculates total body water for female profiles', () => {
      // when / then
      expect(calcTbw(165, 60, 'f', 40)).toBe(30.337500000000002)
      expect(calcTbw(152, 50, 'f', 21)).toBe(26.4818)
    })

    test('handles extreme ages and zero measurements', () => {
      // when / then
      expect(calcTbw(170, 70, 'm', 1)).toBe(44.14384)
      expect(calcTbw(170, 70, 'f', 120)).toBe(33.337999999999994)
      expect(calcTbw(0, 0, 'm', 0)).toBe(2.447)
      expect(calcTbw(0, 0, 'f', 0)).toBe(-2.097)
    })
  })

  describe('calcBacDecrease', () => {
    test('returns zero when no time has elapsed', () => {
      // when
      const result = calcBacDecrease(0)

      // then
      expect(result).toBe(0)
    })

    test('decays at 0.015 BAC per hour', () => {
      // when / then
      expect(calcBacDecrease(60_000)).toBe(0.00025)
      expect(calcBacDecrease(900_000)).toBe(0.00375)
      expect(calcBacDecrease(3_600_000)).toBe(0.015)
      expect(calcBacDecrease(5_400_000)).toBe(0.0225)
      expect(calcBacDecrease(86_400_000)).toBe(0.36)
    })

    test('handles sub-second and multi-day durations', () => {
      // when / then
      expect(calcBacDecrease(1)).toBe(4.166666666666667e-9)
      expect(calcBacDecrease(1000)).toBe(0.000004166666666666667)
      expect(calcBacDecrease(172_800_000)).toBe(0.72)
    })
  })

  describe('calcTimeTo', () => {
    test('formats the time until a target BAC as hours and minutes', () => {
      // when / then
      expect(calcTimeTo(0, 0)).toBe('0h0m')
      expect(calcTimeTo(0.01, 0)).toBe('0h40m')
      expect(calcTimeTo(0.08, 0)).toBe('5h20m')
      expect(calcTimeTo(0.2, 0.08)).toBe('8h0m')
      expect(calcTimeTo(0.12345, 0.01)).toBe('7h34m')
    })

    test('returns whole minutes in integer mode', () => {
      // when / then
      expect(calcTimeTo(0, 0, true)).toBe(0)
      expect(calcTimeTo(0.01, 0, true)).toBe(40)
      expect(calcTimeTo(0.08, 0, true)).toBe(320)
      expect(calcTimeTo(0.2, 0.08, true)).toBe(480)
      expect(calcTimeTo(0.12345, 0.01, true)).toBe(454)
    })

    test('returns zero when already at or below the target', () => {
      // when / then
      expect(calcTimeTo(0.08, 0.08)).toBe('0h0m')
      expect(calcTimeTo(0.05, 0.08, true)).toBe(0)
    })

    test('rounds partial minutes and handles very high BAC values', () => {
      // when / then
      expect(calcTimeTo(0.0002, 0, true)).toBe(1)
      expect(calcTimeTo(1, 0, true)).toBe(4000)
      expect(calcTimeTo(1, 0)).toBe('66h40m')
    })
  })

  describe('roundBac', () => {
    test('rounds BAC values to four decimal places', () => {
      // when / then
      expect(roundBac(0.123456)).toBe(0.1235)
      expect(roundBac(0.12345)).toBe(0.1235)
      expect(roundBac(1.23456789)).toBe(1.2346)
      expect(roundBac(123.456789)).toBe(123.4568)
    })

    test('handles zero, sub-precision values, and rounding carry', () => {
      // when / then
      expect(roundBac(0)).toBe(0)
      expect(roundBac(0.00001)).toBe(0)
      expect(roundBac(0.00005)).toBe(0.0001)
      expect(roundBac(0.08)).toBe(0.08)
      expect(roundBac(0.99999)).toBe(1)
    })
  })
})
