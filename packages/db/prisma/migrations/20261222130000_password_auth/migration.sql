-- Additive migration: existing users and sessions are preserved.
ALTER TABLE "otp_challenges" ADD COLUMN "purpose" TEXT NOT NULL DEFAULT 'sign_in';
ALTER TABLE "sessions" ADD COLUMN "authMethod" TEXT NOT NULL DEFAULT 'legacy';

CREATE TABLE "password_credentials" (
  "userId" UUID NOT NULL,
  "hash" TEXT NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "password_credentials_pkey" PRIMARY KEY ("userId"),
  CONSTRAINT "password_credentials_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE TABLE "password_rate_buckets" (
  "key" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "password_rate_buckets_pkey" PRIMARY KEY ("key")
);
CREATE INDEX "password_rate_buckets_expiresAt_idx" ON "password_rate_buckets"("expiresAt");
