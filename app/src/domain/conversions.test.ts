import { describe, expect, test } from 'vitest'

import { conversions, kgToLbsWhole } from './conversions'

describe('conversions', () => {
  describe('volume', () => {
    test('converts ounces to milliliters', () => {
      // when / then
      expect(conversions.ozToMl(0)).toBe(0)
      expect(conversions.ozToMl(0.1)).toBe(3)
      expect(conversions.ozToMl(1.5)).toBe(44.4)
      expect(conversions.ozToMl(12)).toBe(354.9)
      expect(conversions.ozToMl(1000)).toBe(29573.5)
    })

    test('converts milliliters to ounces', () => {
      // when / then
      expect(conversions.mlToOz(0)).toBe(0)
      expect(conversions.mlToOz(0.1)).toBe(0)
      expect(conversions.mlToOz(1.5)).toBe(0.1)
      expect(conversions.mlToOz(500)).toBe(16.9)
      expect(conversions.mlToOz(1000)).toBe(33.8)
    })
  })

  describe('weight', () => {
    test('converts pounds to kilograms', () => {
      // when / then
      expect(conversions.lbsToKg(0)).toBe(0)
      expect(conversions.lbsToKg(0.1)).toBe(0)
      expect(conversions.lbsToKg(1.5)).toBe(0.7)
      expect(conversions.lbsToKg(180)).toBe(81.6)
      expect(conversions.lbsToKg(1000)).toBe(453.6)
    })

    test('converts kilograms to pounds', () => {
      // when / then
      expect(conversions.kgToLbs(0)).toBe(0)
      expect(conversions.kgToLbs(0.1)).toBe(0.2)
      expect(conversions.kgToLbs(1.5)).toBe(3.3)
      expect(conversions.kgToLbs(100)).toBe(220.5)
      expect(conversions.kgToLbs(1000)).toBe(2204.6)
    })

    test('converts kilograms to whole pounds', () => {
      // when / then
      expect(kgToLbsWhole(0)).toBe(0)
      expect(kgToLbsWhole(0.1)).toBe(0)
      expect(kgToLbsWhole(60)).toBe(132)
      expect(kgToLbsWhole(70.5)).toBe(155)
      expect(kgToLbsWhole(82)).toBe(181)
      expect(kgToLbsWhole(1000)).toBe(2205)
    })
  })

  describe('height', () => {
    test('converts inches to centimeters', () => {
      // when / then
      expect(conversions.inToCm(0)).toBe(0)
      expect(conversions.inToCm(0.1)).toBe(0.3)
      expect(conversions.inToCm(1.5)).toBe(3.8)
      expect(conversions.inToCm(12)).toBe(30.5)
      expect(conversions.inToCm(1000)).toBe(2540)
    })

    test('converts centimeters to inches', () => {
      // when / then
      expect(conversions.cmToIn(0)).toBe(0)
      expect(conversions.cmToIn(0.1)).toBe(0)
      expect(conversions.cmToIn(1.5)).toBe(0.6)
      expect(conversions.cmToIn(180)).toBe(70.9)
      expect(conversions.cmToIn(1000)).toBe(393.7)
    })
  })

  describe('round', () => {
    test('rounds values to one decimal place', () => {
      // when / then
      expect(conversions.round(0)).toBe(0)
      expect(conversions.round(1.04)).toBe(1)
      expect(conversions.round(1.05)).toBe(1.1)
      expect(conversions.round(12.34)).toBe(12.3)
      expect(conversions.round(12.35)).toBe(12.4)
      expect(conversions.round(99.99)).toBe(100)
    })

    test('rounds negative values toward the nearest one decimal place', () => {
      // when / then
      expect(conversions.round(-12.34)).toBe(-12.3)
      expect(conversions.round(-1.05)).toBe(-1)
    })
  })
})
