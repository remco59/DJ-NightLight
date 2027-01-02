import { listPressFiles } from '../../../utils/press-kit'

export default defineEventHandler(async () => ({
  files: await listPressFiles(String(useRuntimeConfig().storageUploads)),
}))
