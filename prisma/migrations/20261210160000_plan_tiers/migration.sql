-- AlterTable
ALTER TABLE `Subscription` ADD COLUMN `planId` INTEGER NULL,
    ADD COLUMN `tier` ENUM('STARTER', 'CORE', 'ELITE') NOT NULL DEFAULT 'STARTER',
    ADD COLUMN `upgradedToId` INTEGER NULL,
    MODIFY `status` ENUM('ACTIVE', 'EXPIRED', 'CANCELLED', 'UPGRADED') NOT NULL DEFAULT 'ACTIVE';

-- AlterTable
ALTER TABLE `Plan` ADD COLUMN `tier` ENUM('STARTER', 'CORE', 'ELITE') NOT NULL DEFAULT 'STARTER',
    ADD COLUMN `trackedBenefits` JSON NULL;

-- AlterTable
ALTER TABLE `Payment` ADD COLUMN `upgradeCredit` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `upgradeFromId` INTEGER NULL;

-- AlterTable
ALTER TABLE `LiveSession` ADD COLUMN `eliteOnly` BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE `Video` ADD COLUMN `eliteOnly` BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE `BenefitUse` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `subscriptionId` INTEGER NOT NULL,
    `userId` INTEGER NOT NULL,
    `key` VARCHAR(40) NOT NULL,
    `note` VARCHAR(255) NOT NULL DEFAULT '',
    `usedOn` DATE NOT NULL,
    `recordedById` INTEGER NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `BenefitUse_subscriptionId_key_idx`(`subscriptionId`, `key`),
    INDEX `BenefitUse_userId_idx`(`userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `BenefitUse` ADD CONSTRAINT `BenefitUse_subscriptionId_fkey` FOREIGN KEY (`subscriptionId`) REFERENCES `Subscription`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `BenefitUse` ADD CONSTRAINT `BenefitUse_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `AppUser`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `BenefitUse` ADD CONSTRAINT `BenefitUse_recordedById_fkey` FOREIGN KEY (`recordedById`) REFERENCES `Admin`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;


-- Backfill: tiers for the existing plans (by name), Elite's tracked extras,
-- and each existing subscription's plan + tier from the payment that created it.
UPDATE `Plan` SET `tier` = 'CORE' WHERE `name` LIKE '%Core%';
UPDATE `Plan` SET `tier` = 'ELITE' WHERE `name` LIKE '%Elite%';
UPDATE `Plan` SET `trackedBenefits` = JSON_ARRAY(
  JSON_OBJECT('key', 'body-scale', 'label', 'Smart body scale shipped', 'total', 1),
  JSON_OBJECT('key', 'blood-test', 'label', 'Blood test', 'total', 4),
  JSON_OBJECT('key', 'doctor-consult', 'label', 'Doctor consult', 'total', 4)
) WHERE `tier` = 'ELITE' AND `trackedBenefits` IS NULL;
UPDATE `Subscription` s JOIN `Payment` p ON p.`subscriptionId` = s.`id` JOIN `Plan` pl ON pl.`id` = p.`planId`
  SET s.`planId` = pl.`id`, s.`tier` = pl.`tier`;
