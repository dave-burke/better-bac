import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/vue'
import { afterEach, expect } from 'vitest'
import * as axeMatchers from 'vitest-axe/matchers'
import 'vitest-axe/extend-expect'

expect.extend(axeMatchers)

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = ResizeObserverStub
}

if (typeof window.matchMedia !== 'function') {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string): MediaQueryList => ({
      matches: false,
      media: query,
      onchange: null,
      addListener() {},
      removeListener() {},
      addEventListener() {},
      removeEventListener() {},
      dispatchEvent: () => false,
    }),
  })
}

if (typeof globalThis.visualViewport === 'undefined') {
  const visualViewport = {
    width: window.innerWidth,
    height: window.innerHeight,
    offsetLeft: 0,
    offsetTop: 0,
    pageLeft: 0,
    pageTop: 0,
    scale: 1,
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent: () => false,
  } as unknown as VisualViewport
  Object.defineProperty(globalThis, 'visualViewport', {
    writable: true,
    value: visualViewport,
  })
}

// Unovis measures SVG text while rendering axes. jsdom has no SVG layout, so
// provide deterministic approximations for chart rendering in tests.
if (typeof SVGElement !== 'undefined') {
  const svgPrototype = SVGElement.prototype as SVGElement & {
    getComputedTextLength?: () => number
    getBBox?: () => DOMRect
  }
  if (typeof svgPrototype.getComputedTextLength !== 'function') {
    Object.defineProperty(svgPrototype, 'getComputedTextLength', {
      configurable: true,
      value(this: SVGElement) {
        return (this.textContent?.length ?? 0) * 7
      },
    })
  }
  if (typeof svgPrototype.getBBox !== 'function') {
    Object.defineProperty(svgPrototype, 'getBBox', {
      configurable: true,
      value(this: SVGElement) {
        return {
          x: 0,
          y: 0,
          width: (this.textContent?.length ?? 0) * 7,
          height: 14,
        }
      },
    })
  }
}

if (typeof HTMLCanvasElement !== 'undefined') {
  Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
    configurable: true,
    value: () => null,
  })
}

afterEach(() => {
  cleanup()
})
