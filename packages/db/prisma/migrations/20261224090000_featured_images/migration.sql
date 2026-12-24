ALTER TABLE "programs" ADD COLUMN "coverFileId" UUID;
ALTER TABLE "courses" ADD COLUMN "coverFileId" UUID;
CREATE INDEX "programs_coverFileId_idx" ON "programs"("coverFileId");
CREATE INDEX "courses_coverFileId_idx" ON "courses"("coverFileId");
ALTER TABLE "calendar_events" ADD COLUMN "coverFileId" UUID;
