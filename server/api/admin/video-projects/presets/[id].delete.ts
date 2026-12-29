import { eq } from 'drizzle-orm'
import { videoTemplatePresets } from '../../../../../db/schema'
import { db } from '../../../../utils/db'
import { requireStaff } from '../../../../utils/require-staff'
import { requireUuidParam } from '../../../../utils/route-params'
import { VIDEO_EDITOR_ROLES } from '../../../../utils/video-projects'

export default defineEventHandler(async (event) => {
  await requireStaff(event, VIDEO_EDITOR_ROLES)
  // Graphics made from the preset are copies, so projects are not affected.
  await db.delete(videoTemplatePresets).where(eq(videoTemplatePresets.id, requireUuidParam(event, 'id')))
  return { ok: true }
})
