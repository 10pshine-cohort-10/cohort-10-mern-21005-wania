import { ResultSetHeader } from 'mysql2'
import { cleanupDb } from '../config/database'

const CLEANUP_INTERVAL = 5000
const CLEANUP_BATCH_SIZE = 50

let cleanupRunning = false

const processReservationCleanup = async (): Promise<void> => {
  if (cleanupRunning) {
    return
  }

  cleanupRunning = true

  try {
    const [cleanupResult] = await cleanupDb.execute<ResultSetHeader>(
      `DELETE FROM login_attempt_reservations
       WHERE cleanup_requested = 1
       LIMIT ${CLEANUP_BATCH_SIZE}`,
    )

    const [expiredResult] = await cleanupDb.execute<ResultSetHeader>(
      `DELETE FROM login_attempt_reservations
       WHERE expires_at <= ?
       LIMIT ${CLEANUP_BATCH_SIZE}`,
      [Date.now()],
    )

    const totalCleaned =
      cleanupResult.affectedRows + expiredResult.affectedRows

    if (totalCleaned > 0) {
      console.log(
        `Cleaned up ${totalCleaned} login reservation(s).`,
      )
    }
  } catch (error) {
    console.error('Reservation cleanup worker error:', error)
  } finally {
    cleanupRunning = false
  }
}

export const startReservationCleanup = (): void => {
  void processReservationCleanup()

  setInterval(() => {
    void processReservationCleanup()
  }, CLEANUP_INTERVAL)
}
