import {
  consumeEmailOutbox,
  materializeScheduledEmailJobs,
  processDueEmailJobs,
  reconcileScheduledEmailJobs,
  recoverStuckEmailJobs,
} from '../utils/email-automation'
import { queueDueLeadReminders } from '../utils/owner-notifications'

let running = false

async function tick() {
  if (running) return
  running = true
  try {
    await recoverStuckEmailJobs()
    await queueDueLeadReminders()
    await consumeEmailOutbox()
    await materializeScheduledEmailJobs()
    await reconcileScheduledEmailJobs()
    await processDueEmailJobs(10)
  } catch (error) {
    console.error(JSON.stringify({
      level: 'error',
      event: 'email_worker_failed',
      message: error instanceof Error ? error.message : String(error),
    }))
  } finally {
    running = false
  }
}

export default defineNitroPlugin(() => {
  const startup = setTimeout(() => void tick(), 7_000)
  startup.unref?.()
  const timer = setInterval(() => void tick(), 60_000)
  timer.unref?.()
})
