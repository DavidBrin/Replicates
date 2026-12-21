/**
 * The one read of `NEXT_PUBLIC_CATFISH_DEBUG` (SPEC §11's `__catfishDebug`),
 * in the sibling Risk's strict form.
 *
 * Next inlines a `NEXT_PUBLIC_*` variable at build time **only** when it
 * appears as a literal member access, so it cannot be read through a helper
 * that takes the name as a string. Confining it to one tiny module keeps one
 * place to look and one place to change. There is deliberately no
 * `NODE_ENV` or `?debug=1` escape hatch: a production build exposes the
 * handle only if it was built with the flag, which `playwright.config.ts`
 * pins for the e2e build and nothing else sets.
 */
export function catfishDebugEnabled(): boolean {
  return process.env.NEXT_PUBLIC_CATFISH_DEBUG === "1";
}
