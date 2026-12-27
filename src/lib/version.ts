/** From package.json, filled in at build time (next.config.mjs). Don't import data/changelog for this: it is long. */
export const APP_VERSION = process.env.NEXT_PUBLIC_APP_VERSION ?? "dev";
