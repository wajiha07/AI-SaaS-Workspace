-- When the "due soon" reminder for the current due date was sent
ALTER TABLE "tasks" ADD COLUMN "dueReminderAt" TIMESTAMP(3);
