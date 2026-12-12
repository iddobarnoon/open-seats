/** True only when the site was started or built with `VITE_FIXTURES=1` (see vite.config.ts). */
declare const __FIXTURES__: boolean

interface ImportMetaEnv {
  /** Origin of the Open Seats server when it is not behind this site's `/api` proxy. */
  readonly VITE_API_ORIGIN?: string
}
