-- AlterTable
ALTER TABLE `AppUser` ADD COLUMN `coachId` INTEGER NULL,
    ADD COLUMN `coachSince` DATETIME(3) NULL;

-- AlterTable
ALTER TABLE `Subscription` ADD COLUMN `pausedFrom` DATETIME(3) NULL,
    ADD COLUMN `pausedUntil` DATETIME(3) NULL;

-- AlterTable
ALTER TABLE `Request` ADD COLUMN `assignedToId` INTEGER NULL,
    ADD COLUMN `attachmentUrl` VARCHAR(500) NOT NULL DEFAULT '',
    ADD COLUMN `data` JSON NULL,
    ADD COLUMN `reply` VARCHAR(1000) NOT NULL DEFAULT '',
    ADD COLUMN `resolvedAt` DATETIME(3) NULL,
    MODIFY `type` ENUM('CALLBACK', 'WHATSAPP', 'CONSULTATION', 'LIVE_CLASS', 'HEALTH_TEST', 'ASSESSMENT', 'WEIGHT_UPDATE', 'PAUSE_PLAN', 'MEDICAL_REPORT', 'SUPPORT') NOT NULL,
    MODIFY `status` ENUM('NEW', 'CONTACTED', 'IN_PROGRESS', 'APPROVED', 'REJECTED', 'CLOSED') NOT NULL DEFAULT 'NEW';

-- AlterTable
ALTER TABLE `Dietitian` ADD COLUMN `adminId` INTEGER NULL;

-- CreateTable
CREATE TABLE `AppSession` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `userId` INTEGER NOT NULL,
    `tokenHash` VARCHAR(64) NOT NULL,
    `lastSeenAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `AppSession_tokenHash_key`(`tokenHash`),
    INDEX `AppSession_userId_idx`(`userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ChatMessage` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `userId` INTEGER NOT NULL,
    `fromUser` BOOLEAN NOT NULL,
    `senderId` INTEGER NULL,
    `body` TEXT NOT NULL,
    `imageUrl` VARCHAR(500) NOT NULL DEFAULT '',
    `readAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ChatMessage_userId_id_idx`(`userId`, `id`),
    INDEX `ChatMessage_fromUser_readAt_idx`(`fromUser`, `readAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `DietPlan` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `userId` INTEGER NOT NULL,
    `createdById` INTEGER NULL,
    `title` VARCHAR(191) NOT NULL DEFAULT 'Diet plan',
    `notes` TEXT NOT NULL,
    `meals` JSON NOT NULL,
    `startsOn` DATE NOT NULL,
    `endsOn` DATE NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `DietPlan_userId_isActive_idx`(`userId`, `isActive`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `MealLog` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `userId` INTEGER NOT NULL,
    `day` DATE NOT NULL,
    `meal` ENUM('BREAKFAST', 'MID_MORNING', 'LUNCH', 'EVENING_SNACK', 'DINNER', 'OTHER') NOT NULL,
    `description` VARCHAR(500) NOT NULL,
    `photoUrl` VARCHAR(500) NOT NULL DEFAULT '',
    `calories` INTEGER NULL,
    `feedback` VARCHAR(1000) NOT NULL DEFAULT '',
    `rating` VARCHAR(16) NOT NULL DEFAULT '',
    `reviewedById` INTEGER NULL,
    `reviewedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `MealLog_userId_day_idx`(`userId`, `day`),
    INDEX `MealLog_reviewedAt_idx`(`reviewedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `LiveSession` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `title` VARCHAR(191) NOT NULL,
    `description` TEXT NOT NULL,
    `hostName` VARCHAR(191) NOT NULL DEFAULT '',
    `image` VARCHAR(191) NOT NULL DEFAULT '',
    `startsAt` DATETIME(3) NOT NULL,
    `durationMins` INTEGER NOT NULL DEFAULT 45,
    `joinUrl` VARCHAR(500) NOT NULL,
    `membersOnly` BOOLEAN NOT NULL DEFAULT false,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `LiveSession_startsAt_idx`(`startsAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `AppUser_coachId_idx` ON `AppUser`(`coachId`);

-- CreateIndex
CREATE INDEX `Request_assignedToId_idx` ON `Request`(`assignedToId`);

-- CreateIndex
CREATE INDEX `Request_type_status_idx` ON `Request`(`type`, `status`);

-- CreateIndex
CREATE UNIQUE INDEX `Dietitian_adminId_key` ON `Dietitian`(`adminId`);

-- AddForeignKey
ALTER TABLE `AppUser` ADD CONSTRAINT `AppUser_coachId_fkey` FOREIGN KEY (`coachId`) REFERENCES `Admin`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Request` ADD CONSTRAINT `Request_assignedToId_fkey` FOREIGN KEY (`assignedToId`) REFERENCES `Admin`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Dietitian` ADD CONSTRAINT `Dietitian_adminId_fkey` FOREIGN KEY (`adminId`) REFERENCES `Admin`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `AppSession` ADD CONSTRAINT `AppSession_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `AppUser`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ChatMessage` ADD CONSTRAINT `ChatMessage_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `AppUser`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ChatMessage` ADD CONSTRAINT `ChatMessage_senderId_fkey` FOREIGN KEY (`senderId`) REFERENCES `Admin`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `DietPlan` ADD CONSTRAINT `DietPlan_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `AppUser`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `DietPlan` ADD CONSTRAINT `DietPlan_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `Admin`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `MealLog` ADD CONSTRAINT `MealLog_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `AppUser`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `MealLog` ADD CONSTRAINT `MealLog_reviewedById_fkey` FOREIGN KEY (`reviewedById`) REFERENCES `Admin`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

