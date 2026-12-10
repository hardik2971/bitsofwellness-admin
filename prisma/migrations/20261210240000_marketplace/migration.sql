-- AlterTable
ALTER TABLE `ContactMessage` ADD COLUMN `source` VARCHAR(20) NOT NULL DEFAULT 'WEBSITE';

-- AlterTable
ALTER TABLE `Payment` ADD COLUMN `marketOrderId` INTEGER NULL;

-- CreateTable
CREATE TABLE `MarketProduct` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `slug` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `title` VARCHAR(255) NOT NULL,
    `type` VARCHAR(10) NOT NULL DEFAULT 'app',
    `category` VARCHAR(191) NOT NULL,
    `price` INTEGER NOT NULL,
    `oldPrice` INTEGER NOT NULL DEFAULT 0,
    `extendedPrice` INTEGER NOT NULL DEFAULT 0,
    `tagline` VARCHAR(255) NOT NULL DEFAULT '',
    `summary` TEXT NOT NULL,
    `image` VARCHAR(500) NOT NULL DEFAULT '',
    `chips` JSON NOT NULL,
    `techStack` JSON NOT NULL,
    `integrations` JSON NOT NULL,
    `version` VARCHAR(191) NOT NULL DEFAULT '1.0.0',
    `platform` VARCHAR(191) NOT NULL DEFAULT '',
    `releasedAt` DATETIME(3) NULL,
    `updatedOn` DATETIME(3) NULL,
    `rating` DOUBLE NOT NULL DEFAULT 0,
    `sales` INTEGER NOT NULL DEFAULT 0,
    `icon` VARCHAR(20) NOT NULL DEFAULT 'leaf',
    `themeFrom` VARCHAR(9) NOT NULL DEFAULT '#1E7A16',
    `themeTo` VARCHAR(9) NOT NULL DEFAULT '#3FA51F',
    `themeInk` VARCHAR(5) NOT NULL DEFAULT 'light',
    `downloadUrl` VARCHAR(1000) NOT NULL DEFAULT '',
    `isFeatured` BOOLEAN NOT NULL DEFAULT false,
    `isNew` BOOLEAN NOT NULL DEFAULT false,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `MarketProduct_slug_key`(`slug`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `MarketPlan` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `key` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `price` INTEGER NOT NULL,
    `oldPrice` INTEGER NOT NULL DEFAULT 0,
    `note` VARCHAR(191) NOT NULL DEFAULT '',
    `support` VARCHAR(191) NOT NULL DEFAULT 'None',
    `features` JSON NOT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `MarketPlan_key_key`(`key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `MarketCustomer` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `firstName` VARCHAR(191) NOT NULL,
    `lastName` VARCHAR(191) NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `countryCode` VARCHAR(6) NOT NULL DEFAULT '+91',
    `phone` VARCHAR(20) NOT NULL,
    `company` VARCHAR(191) NOT NULL DEFAULT '',
    `country` VARCHAR(191) NOT NULL DEFAULT 'India',
    `newsletter` BOOLEAN NOT NULL DEFAULT false,
    `passwordHash` VARCHAR(191) NOT NULL,
    `failedLogins` INTEGER NOT NULL DEFAULT 0,
    `lockedUntil` DATETIME(3) NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `lastLoginAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `MarketCustomer_email_key`(`email`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `MarketOrder` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `orderNo` VARCHAR(40) NOT NULL,
    `customerId` INTEGER NULL,
    `items` JSON NOT NULL,
    `subtotal` INTEGER NOT NULL,
    `gstPercent` DOUBLE NOT NULL DEFAULT 0,
    `tax` INTEGER NOT NULL DEFAULT 0,
    `total` INTEGER NOT NULL,
    `paymentStatus` VARCHAR(10) NOT NULL DEFAULT 'PENDING',
    `status` VARCHAR(20) NOT NULL DEFAULT 'NEW',
    `name` VARCHAR(191) NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `phone` VARCHAR(20) NOT NULL,
    `company` VARCHAR(191) NOT NULL DEFAULT '',
    `gstin` VARCHAR(15) NOT NULL DEFAULT '',
    `address` VARCHAR(400) NOT NULL,
    `country` VARCHAR(191) NOT NULL DEFAULT 'India',
    `customerNote` TEXT NULL,
    `note` TEXT NULL,
    `paidAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `MarketOrder_orderNo_key`(`orderNo`),
    INDEX `MarketOrder_customerId_idx`(`customerId`),
    INDEX `MarketOrder_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `MarketReview` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(191) NOT NULL,
    `topic` VARCHAR(191) NOT NULL DEFAULT '',
    `text` TEXT NOT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `MarketFaq` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `question` VARCHAR(255) NOT NULL,
    `answer` TEXT NOT NULL,
    `showOnHome` BOOLEAN NOT NULL DEFAULT false,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `Payment` ADD CONSTRAINT `Payment_marketOrderId_fkey` FOREIGN KEY (`marketOrderId`) REFERENCES `MarketOrder`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `MarketOrder` ADD CONSTRAINT `MarketOrder_customerId_fkey` FOREIGN KEY (`customerId`) REFERENCES `MarketCustomer`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

