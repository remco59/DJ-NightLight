// The first server render in a fresh process costs ~200 ms locally (more on a small
// host): it loads the page chunks, the icon bundle and opens the database pool. Render
// the home page once after boot so the first visitor does not pay for that.
export default defineNitroPlugin((nitroApp) => {
  if (import.meta.dev || process.env.NODE_ENV !== 'production' || process.env.VITEST) return

  setTimeout(() => {
    nitroApp.localFetch('/', { headers: { accept: 'text/html' } }).catch(() => {
      // Warming is best effort: the database may still be starting.
    })
  }, 500).unref()
})
