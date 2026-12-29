import { asc } from 'drizzle-orm'
import { videoTemplatePresets } from '../../../../../db/schema'
import { db } from '../../../../utils/db'
import { requireStaff } from '../../../../utils/require-staff'
import { VIDEO_EDITOR_ROLES } from '../../../../utils/video-projects'

export default defineEventHandler(async (event) => {
  await requireStaff(event, VIDEO_EDITOR_ROLES)
  const presets = await db
    .select({ id: videoTemplatePresets.id, name: videoTemplatePresets.name, settings: videoTemplatePresets.settings })
    .from(videoTemplatePresets)
    .orderBy(asc(videoTemplatePresets.name))
  return { presets }
})
