import { streamFile } from '../../../utils/file-stream'
import { statPressFile } from '../../../utils/press-kit'

export default defineEventHandler(async (event) => {
  const file = await statPressFile(String(useRuntimeConfig(event).storageUploads), getRouterParam(event, 'file', { decode: true }))
  if (!file) throw createError({ statusCode: 404, statusMessage: 'Bestand niet gevonden' })

  if (getQuery(event).download) setHeader(event, 'content-disposition', `attachment; filename="${file.name}"`)
  // The page links with `?v=<modified>`, so a replaced file gets a new address.
  return streamFile(event, { ...file, cacheControl: 'public, max-age=86400' })
})
