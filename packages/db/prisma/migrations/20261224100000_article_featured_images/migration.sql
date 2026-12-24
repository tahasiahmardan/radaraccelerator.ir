ALTER TABLE "articles" ADD COLUMN "coverFileId" UUID;
CREATE INDEX "articles_coverFileId_idx" ON "articles"("coverFileId");
