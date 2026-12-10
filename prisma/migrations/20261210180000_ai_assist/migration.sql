-- AlterTable
ALTER TABLE `AppUser` ADD COLUMN `aiConsentAt` DATETIME(3) NULL;

-- AlterTable
ALTER TABLE `Request` ADD COLUMN `aiSummary` JSON NULL;

-- AlterTable
ALTER TABLE `MealLog` ADD COLUMN `aiAnalysis` JSON NULL;

-- CreateTable
CREATE TABLE `AiUsage` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `kind` VARCHAR(20) NOT NULL,
    `adminId` INTEGER NULL,
    `model` VARCHAR(60) NOT NULL DEFAULT '',
    `inputTokens` INTEGER NOT NULL DEFAULT 0,
    `outputTokens` INTEGER NOT NULL DEFAULT 0,
    `ok` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `AiUsage_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

