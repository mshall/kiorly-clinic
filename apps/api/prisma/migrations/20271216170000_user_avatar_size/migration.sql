-- S02: bill the user avatar upload to the tenant storage byte gauge
ALTER TABLE "User" ADD COLUMN "avatarSizeBytes" INTEGER;
