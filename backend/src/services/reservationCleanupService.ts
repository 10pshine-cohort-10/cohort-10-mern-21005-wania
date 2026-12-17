import { ResultSetHeader } from 'mysql2'
import { cleanupDb } from '../config/database'

const CLEANUP_INTERVAL = 1000
const CLEANUP_BATCH_SIZE = 10
const MAX_PENDING_TASKS = 500
const RETRY_INTERVAL = 1000

type CleanupAction = 'delete' | 'mark'

type CleanupTask = {
  reservationId: string
  action: CleanupAction
  expiresAt: number
  nextAttemptAt: number
}

const pendingTasks = new Map<string, CleanupTask>()

let cleanupRunning = false

export const scheduleReservationCleanup = (
  reservationId: string,
  action: CleanupAction,
  expiresAt: number,
): boolean => {
  const existingTask = pendingTasks.get(reservationId)

  if (existingTask) {
    if (action === 'delete') {
      existingTask.action = 'delete'
    }

    return true
  }

  if (pendingTasks.size >= MAX_PENDING_TASKS) {
    return false
  }

  pendingTasks.set(reservationId, {
    reservationId,
    action,
    expiresAt,
    nextAttemptAt: Date.now(),
  })

  return true
}

const processReservationCleanup = async (): Promise<void> => {
  if (cleanupRunning) return

  cleanupRunning = true

  try {
    const now = Date.now()

    const tasks = Array.from(pendingTasks.values())
      .filter((task) => task.nextAttemptAt <= now)
      .slice(0, CLEANUP_BATCH_SIZE)

    for (const task of tasks) {
      if (Date.now() >= task.expiresAt) {
        pendingTasks.delete(task.reservationId)
        continue
      }

      try {
        if (task.action === 'delete') {
          await cleanupDb.execute(
            `DELETE FROM login_attempt_reservations
             WHERE reservation_id = ?`,
            [task.reservationId],
          )
        } else {
          await cleanupDb.execute(
            `UPDATE login_attempt_reservations
             SET cleanup_requested = 1
             WHERE reservation_id = ?`,
            [task.reservationId],
          )
        }

        pendingTasks.delete(task.reservationId)
      } catch (error) {
        console.error(
          `Reservation ${task.action} retry failed:`,
          error,
        )

        task.nextAttemptAt = Date.now() + RETRY_INTERVAL
      }
    }

    try {
      const [cleanupResult] = await cleanupDb.execute<ResultSetHeader>(
        `DELETE FROM login_attempt_reservations
         WHERE cleanup_requested = 1
         LIMIT ${CLEANUP_BATCH_SIZE}`,
      )

      if (cleanupResult.affectedRows > 0) {
        console.log(
          `Cleaned up ${cleanupResult.affectedRows} login reservation(s).`,
        )
      }
    } catch (error) {
      console.error('Marked reservation cleanup error:', error)
    }

    try {
      const [expiredResult] = await cleanupDb.execute<ResultSetHeader>(
        `DELETE FROM login_attempt_reservations
         WHERE expires_at <= ?
         LIMIT ${CLEANUP_BATCH_SIZE}`,
        [Date.now()],
      )

      if (expiredResult.affectedRows > 0) {
        console.log(
          `Expired ${expiredResult.affectedRows} login reservation(s).`,
        )
      }
    } catch (error) {
      console.error('Expired reservation cleanup error:', error)
    }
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
