import { and, desc, eq, isNotNull, ne } from 'drizzle-orm'
import { gigReviews } from '../../../../db/schema'
import { publicReviewAuthor } from '../../../../shared/reviews'
import { db } from '../../../utils/db'
import { requireStaff } from '../../../utils/require-staff'
import { VIDEO_EDITOR_ROLES } from '../../../utils/video-projects'

/** Reviews for the Review template: only from clients who allowed showing them, with their first name. */
export default defineEventHandler(async (event) => {
  await requireStaff(event, VIDEO_EDITOR_ROLES)
  const rows = await db
    .select({ id: gigReviews.id, rating: gigReviews.rating, comment: gigReviews.comment, authorName: gigReviews.authorName })
    .from(gigReviews)
    .where(and(eq(gigReviews.publicConsent, true), isNotNull(gigReviews.comment), ne(gigReviews.comment, '')))
    .orderBy(desc(gigReviews.createdAt))
    .limit(100)
  return {
    reviews: rows.map(row => ({ id: row.id, rating: row.rating, comment: row.comment ?? '', author: publicReviewAuthor(row.authorName) })),
  }
})
