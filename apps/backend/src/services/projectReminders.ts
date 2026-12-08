/**
 * Project Deadline & Milestone Reminders — gentle automatic reminders 24h / 48h
 * before due dates so no student has to "police" their teammates.
 */

import { NotificationType } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import { redisAvailable, redisCommands, redisKey } from "../lib/redis.js";
import { createNotification } from "./notifications.js";

const HOUR_MS = 60 * 60 * 1000;
const DEDUP_TTL_SECONDS = 36 * 60 * 60;
const DB_DEDUP_WINDOW_MS = 30 * 60 * 60 * 1000;

export type ReminderWindow = "24h" | "48h";

/** Pure helper so reminder window classification can be unit-tested cleanly. */
export function classifyReminderWindow(dueDate: Date, now: Date): ReminderWindow | null {
  const diffHours = (dueDate.getTime() - now.getTime()) / HOUR_MS;
  if (diffHours >= 23 && diffHours <= 25) return "24h";
  if (diffHours >= 47 && diffHours <= 49) return "48h";
  return null;
}

async function claimReminderSlot(
  kind: "task" | "milestone",
  entityId: number,
  userId: number,
  window: ReminderWindow,
  now: Date,
): Promise<boolean> {
  if (redisAvailable()) {
    const redis = redisCommands();
    if (redis) {
      try {
        const key = redisKey("project", "reminder", kind, entityId, userId, window);
        const setResult = await redis.set(key, "1", "EX", DEDUP_TTL_SECONDS, "NX");
        if (setResult !== "OK") return false;
      } catch {
        // Fallback to DB dedup
      }
    }
  }

  const cutoff = new Date(now.getTime() - DB_DEDUP_WINDOW_MS);
  const type =
    kind === "task" ? NotificationType.TASK_DEADLINE_REMINDER : NotificationType.MILESTONE_REMINDER;
  const idKey = kind === "task" ? "task_id" : "milestone_id";

  const existing = await prisma.notification.findFirst({
    where: {
      type,
      recipientId: userId,
      createdAt: { gte: cutoff },
      AND: [
        { data: { path: [idKey], equals: String(entityId) } },
        { data: { path: ["window"], equals: window } },
      ],
    },
    select: { id: true },
  });

  return !existing;
}

export async function sendProjectDeadlineReminders(now: Date = new Date()): Promise<{
  taskReminders: number;
  milestoneReminders: number;
}> {
  const windowMin = new Date(now.getTime() + 23 * HOUR_MS);
  const windowMax = new Date(now.getTime() + 49 * HOUR_MS);

  let taskReminders = 0;
  let milestoneReminders = 0;

  try {
    // 1. Task reminders (24h and 48h windows) -> assigned member
    const upcomingTasks = await prisma.task.findMany({
      where: {
        isCompleted: false,
        assignedToId: { not: null },
        dueDate: { gte: windowMin, lte: windowMax },
      },
      select: {
        id: true,
        title: true,
        dueDate: true,
        assignedToId: true,
        sphereId: true,
        sphere: { select: { name: true } },
      },
    });

    for (const task of upcomingTasks) {
      if (!task.dueDate || !task.assignedToId) continue;
      const win = classifyReminderWindow(task.dueDate, now);
      if (!win) continue;

      const claimed = await claimReminderSlot("task", task.id, task.assignedToId, win, now);
      if (!claimed) continue;

      await createNotification({
        type: NotificationType.TASK_DEADLINE_REMINDER,
        title: `Échéance dans ${win} · ${task.sphere.name}`,
        message: `Rappel doux : ta tâche "${task.title}" arrive à échéance dans ${win}.`,
        recipientId: task.assignedToId,
        data: {
          task_id: String(task.id),
          sphere_id: String(task.sphereId),
          window: win,
        },
      });
      taskReminders += 1;
    }

    // 2. Milestone reminders (48h window) -> all active members of the sphere
    const upcomingMilestones = await prisma.sphereMilestone.findMany({
      where: {
        status: { not: "DONE" },
        dueDate: { gte: new Date(now.getTime() + 47 * HOUR_MS), lte: windowMax },
      },
      select: {
        id: true,
        title: true,
        dueDate: true,
        sphereId: true,
        sphere: {
          select: {
            name: true,
            members: {
              where: { status: "ACTIVE" },
              select: { userId: true },
            },
          },
        },
      },
    });

    for (const ms of upcomingMilestones) {
      if (!ms.dueDate) continue;
      const win = classifyReminderWindow(ms.dueDate, now);
      if (win !== "48h") continue;

      for (const m of ms.sphere.members) {
        const claimed = await claimReminderSlot("milestone", ms.id, m.userId, "48h", now);
        if (!claimed) continue;

        await createNotification({
          type: NotificationType.MILESTONE_REMINDER,
          title: `Jalon dans 48h · ${ms.sphere.name}`,
          message: `Le jalon "${ms.title}" arrive à échéance dans 48h. Pensez à vérifier vos tâches !`,
          recipientId: m.userId,
          data: {
            milestone_id: String(ms.id),
            sphere_id: String(ms.sphereId),
            window: "48h",
          },
        });
        milestoneReminders += 1;
      }
    }
  } catch (error) {
    console.error("[projectReminders] Failed to send reminders:", error);
  }

  return { taskReminders, milestoneReminders };
}
