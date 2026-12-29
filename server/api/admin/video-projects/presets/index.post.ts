import { count } from 'drizzle-orm'
import { z } from 'zod'
import { videoTemplatePresets } from '../../../../../db/schema'
import { MAX_PRESET_NAME, MAX_TEMPLATE_PRESETS, parsePresetSettings, type TemplatePresetSettings } from '../../../../../shared/template-presets'
import { db } from '../../../../utils/db'
import { requireStaff } from '../../../../utils/require-staff'
import { VIDEO_EDITOR_ROLES } from '../../../../utils/video-projects'

const schema = z.object({
  name: z.string().trim().min(1).max(MAX_PRESET_NAME),
  settings: z.unknown(),
})

export default defineEventHandler(async (event) => {
  const user = await requireStaff(event, VIDEO_EDITOR_ROLES)
  const input = await readValidatedBody(event, schema.parse)
  let settings: TemplatePresetSettings
  try {
    settings = parsePresetSettings(input.settings)
  } catch {
    throw createError({ statusCode: 422, statusMessage: 'Deze template kan niet als preset worden bewaard' })
  }
  const [total] = await db.select({ value: count() }).from(videoTemplatePresets)
  if ((total?.value ?? 0) >= MAX_TEMPLATE_PRESETS) {
    throw createError({ statusCode: 409, statusMessage: `Je kunt maximaal ${MAX_TEMPLATE_PRESETS} presets bewaren. Verwijder er eerst een.` })
  }
  const [preset] = await db.insert(videoTemplatePresets).values({ name: input.name, settings, createdByUserId: user.id })
    .returning({ id: videoTemplatePresets.id, name: videoTemplatePresets.name, settings: videoTemplatePresets.settings })
  event.node.res.statusCode = 201
  return { preset }
})
