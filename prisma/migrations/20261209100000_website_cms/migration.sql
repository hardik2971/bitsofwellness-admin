-- AlterTable
ALTER TABLE `Dietitian` ADD COLUMN `category` VARCHAR(191) NOT NULL DEFAULT 'Dietitian',
    ADD COLUMN `credentials` VARCHAR(191) NOT NULL DEFAULT '',
    ADD COLUMN `showOnWebsite` BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN `slug` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `Transformation` ADD COLUMN `city` VARCHAR(191) NOT NULL DEFAULT '',
    ADD COLUMN `content` TEXT NULL,
    ADD COLUMN `excerpt` VARCHAR(500) NOT NULL DEFAULT '',
    ADD COLUMN `publishedAt` DATETIME(3) NULL,
    ADD COLUMN `quote` TEXT NULL,
    ADD COLUMN `showOnWebsite` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `slug` VARCHAR(191) NULL,
    ADD COLUMN `title` VARCHAR(191) NOT NULL DEFAULT '';

-- CreateTable
CREATE TABLE `BlogPost` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `slug` VARCHAR(191) NOT NULL,
    `title` VARCHAR(191) NOT NULL,
    `excerpt` VARCHAR(500) NOT NULL,
    `category` VARCHAR(191) NOT NULL DEFAULT 'Nutrition',
    `image` VARCHAR(191) NOT NULL DEFAULT '',
    `authorName` VARCHAR(191) NOT NULL DEFAULT '',
    `authorRole` VARCHAR(191) NOT NULL DEFAULT '',
    `reviewerName` VARCHAR(191) NOT NULL DEFAULT '',
    `reviewerRole` VARCHAR(191) NOT NULL DEFAULT '',
    `readMins` INTEGER NOT NULL DEFAULT 5,
    `views` INTEGER NOT NULL DEFAULT 0,
    `content` TEXT NOT NULL,
    `publishedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `BlogPost_slug_key`(`slug`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Faq` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `question` VARCHAR(300) NOT NULL,
    `answer` TEXT NOT NULL,
    `category` VARCHAR(191) NOT NULL DEFAULT 'General',
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ContactMessage` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(191) NOT NULL,
    `email` VARCHAR(191) NOT NULL DEFAULT '',
    `phone` VARCHAR(191) NOT NULL DEFAULT '',
    `subject` VARCHAR(191) NOT NULL DEFAULT '',
    `message` TEXT NOT NULL,
    `status` ENUM('NEW', 'READ', 'REPLIED', 'CLOSED') NOT NULL DEFAULT 'NEW',
    `note` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CoachApplication` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(191) NOT NULL,
    `phone` VARCHAR(191) NOT NULL,
    `email` VARCHAR(191) NOT NULL DEFAULT '',
    `city` VARCHAR(191) NOT NULL DEFAULT '',
    `qualification` VARCHAR(191) NOT NULL DEFAULT '',
    `experienceYears` INTEGER NOT NULL DEFAULT 0,
    `specialization` VARCHAR(191) NOT NULL DEFAULT '',
    `message` TEXT NULL,
    `status` ENUM('NEW', 'SHORTLISTED', 'HIRED', 'REJECTED') NOT NULL DEFAULT 'NEW',
    `note` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE UNIQUE INDEX `Dietitian_slug_key` ON `Dietitian`(`slug`);

-- CreateIndex
CREATE UNIQUE INDEX `Transformation_slug_key` ON `Transformation`(`slug`);

