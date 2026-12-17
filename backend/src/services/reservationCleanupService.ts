import { ResultSetHeader } from 'mysql2'
import { cleanupDb } from '../config/database'

const CLEANUP_INTERVAL = 1000
const CLEANUP_BATCH_SIZE = 10
const MAX_PENDING_TASKS = 500
const RETRY_INTERVAL = 1000
const CLEANUP_WAIT_TIMEOUT = 5000

type CleanupAction = 'delete' | 'mark'

type CleanupTask = {
  reservationId: string
  action: CleanupAction
  nextAttemptAt: number
}

const pendingTasks = new Map<string, CleanupTask>()

let cleanupRunning = false

export const scheduleReservationCleanup = (
  reservationId: string,
  action: CleanupAction,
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
    nextAttemptAt: Date.now(),
  })

  return true
}

export const markReservationForCleanup = async (
  reservationId: string,
): Promise<boolean> => {
  let timeoutId: ReturnType<typeof setTimeout> | undefined

  try {
    const updatePromise = cleanupDb.execute(
      `UPDATE login_attempt_reservations
       SET cleanup_requested = 1
       WHERE reservation_id = ?`,
      [reservationId],
    )

    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutId = setTimeout(
        () => reject(new Error('Reservation cleanup timed out')),
        CLEANUP_WAIT_TIMEOUT,
      )
    })

    await Promise.race([updatePromise, timeoutPromise])

    return scheduleReservationCleanup(reservationId, 'delete')
  } catch (error) {
    console.error('Failed to mark reservation for cleanup:', error)

    const scheduled = scheduleReservationCleanup(
      reservationId,
      'mark',
    )

    if (!scheduled) {
      console.error(
        'Reservation cleanup queue is full; expiry cleanup will handle eligible reservations.',
      )
    }

    return false
  } finally {
    if (timeoutId) {
      clearTimeout(timeoutId)
    }
  }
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
      const [expiryResult] = await cleanupDb.execute<ResultSetHeader>(
        `DELETE FROM login_attempt_reservations
         WHERE cleanup_requested = 0
           AND time_source = 'database'
           AND expires_at <= CAST(
             UNIX_TIMESTAMP(CURRENT_TIMESTAMP(3)) * 1000
             AS UNSIGNED
           )
         LIMIT ${CLEANUP_BATCH_SIZE}`,
      )

      if (expiryResult.affectedRows > 0) {
        console.log(
          `Cleaned up ${expiryResult.affectedRows} expired login reservation(s).`,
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
