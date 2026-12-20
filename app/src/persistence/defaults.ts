import { createDefaults } from '../domain/defaults'
import type { Clock } from '../domain/clock'
import type { DomainData } from './types'

/** Fresh domain data for a first run or a user-confirmed reset. */
export function createDefaultDomainData(clock: Clock): DomainData {
  return {
    ...createDefaults(clock),
    flags: {},
  }
}
