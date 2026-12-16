import { expect, test as base, type Page } from "@playwright/test";

export { expect };
export type { BrowserContext, Page } from "@playwright/test";

/**
 * Con el streaming de Suspense, React deja por un instante el contenido en un `<div hidden id="S:…">` antes
 * de ponerlo en su lugar. Nadie lo ve, pero los localizadores estrictos encuentran el texto dos veces. Después
 * de cada `goto`, `reload` y `waitForURL`, en cualquier página del test, se espera a que no quede ninguna de esas copias.
 */
const COPIAS_DE_STREAMING = 'div[hidden][id^="S:"]';
const yaPreparados = new WeakSet<object>();

function esperarStreaming(proto: Page) {
  if (yaPreparados.has(proto)) return;
  yaPreparados.add(proto);
  for (const metodo of ["goto", "reload", "waitForURL"] as const) {
    const original = proto[metodo] as unknown as (...args: unknown[]) => Promise<unknown>;
    Object.defineProperty(proto, metodo, {
      configurable: true,
      writable: true,
      value: async function (this: Page, ...args: unknown[]) {
        const respuesta = await original.apply(this, args);
        await expect(this.locator(COPIAS_DE_STREAMING)).toHaveCount(0);
        return respuesta;
      },
    });
  }
}

export const test = base.extend<{ streamingListo: void }>({
  streamingListo: [
    async ({ page }, use) => {
      esperarStreaming(Object.getPrototypeOf(page) as Page);
      await use();
    },
    { auto: true },
  ],
});
