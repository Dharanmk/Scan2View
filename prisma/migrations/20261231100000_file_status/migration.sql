-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_StoredFile" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "status" TEXT NOT NULL,
    "originalName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "storageKey" TEXT NOT NULL,
    "deleteTokenHash" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" DATETIME NOT NULL,
    "draftExpiresAt" DATETIME,
    "deletedAt" DATETIME
);
-- Edited by hand: existing rows get the status that matches their deletedAt value.
INSERT INTO "new_StoredFile" ("id", "status", "originalName", "mimeType", "sizeBytes", "storageKey", "deleteTokenHash", "createdAt", "expiresAt", "deletedAt") SELECT "id", CASE WHEN "deletedAt" IS NULL THEN 'active' ELSE 'deleted' END, "originalName", "mimeType", "sizeBytes", "storageKey", "deleteTokenHash", "createdAt", "expiresAt", "deletedAt" FROM "StoredFile";
DROP TABLE "StoredFile";
ALTER TABLE "new_StoredFile" RENAME TO "StoredFile";
CREATE UNIQUE INDEX "StoredFile_storageKey_key" ON "StoredFile"("storageKey");
CREATE INDEX "StoredFile_status_expiresAt_idx" ON "StoredFile"("status", "expiresAt");
CREATE INDEX "StoredFile_status_draftExpiresAt_idx" ON "StoredFile"("status", "draftExpiresAt");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
