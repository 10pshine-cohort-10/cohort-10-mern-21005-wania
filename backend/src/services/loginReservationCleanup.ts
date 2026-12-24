
import type { ResultSetHeader } from 'mysql2'
import db from '../config/loginAttemptDatabase'

const CLEANUP_INTERVAL = 24 * 60 * 60 * 1000
const BATCH_SIZE = 1000
const RETENTION_PERIOD = 7 * 24 * 60 * 60 * 1000

let cleanupRunning = false

const cleanOldReservations = async () => {
  if (cleanupRunning) {
    return
  }

  cleanupRunning = true

  try {
    const cutoff = Date.now() - RETENTION_PERIOD
    let totalDeleted = 0

    while (true) {
      const [result] = await db.execute<ResultSetHeader>(
        `DELETE FROM login_attempt_reservations
         WHERE status <> 'pending'
           AND (
             (settled_at IS NOT NULL AND settled_at < ?)
             OR
             (settled_at IS NULL AND expires_at < ?)
           )
         LIMIT ${BATCH_SIZE}`,
        [cutoff, cutoff],
      )

      totalDeleted += result.affectedRows

      if (result.affectedRows < BATCH_SIZE) {
        break
      }

      await new Promise((resolve) => setTimeout(resolve, 100))
    }

    if (totalDeleted > 0) {
      console.log(
        `Cleaned up ${totalDeleted} old login reservation records`,
      )
    }
  } catch (error) {
    console.error('Login reservation cleanup failed:', error)
  } finally {
    cleanupRunning = false
  }
}

export const startLoginReservationCleanup = () => {
  void cleanOldReservations()

  setInterval(() => {
    void cleanOldReservations()
  }, CLEANUP_INTERVAL)
}
