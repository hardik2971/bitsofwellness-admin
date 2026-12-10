-- AlterTable
ALTER TABLE `Order` ADD COLUMN `couponNote` VARCHAR(191) NOT NULL DEFAULT '',
    ADD COLUMN `discount` INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE `SpinWin` ADD COLUMN `expiresAt` DATETIME(3) NULL,
    ADD COLUMN `kind` ENUM('PERCENT', 'GIFT') NOT NULL DEFAULT 'PERCENT',
    ADD COLUMN `maxDiscount` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `percent` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `redeemedAt` DATETIME(3) NULL,
    ADD COLUMN `rewardId` INTEGER NULL,
    ADD COLUMN `usedFor` VARCHAR(255) NOT NULL DEFAULT '';

-- AlterTable
ALTER TABLE `SpinReward` ADD COLUMN `kind` ENUM('PERCENT', 'GIFT') NOT NULL DEFAULT 'PERCENT',
    ADD COLUMN `maxDiscount` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `percent` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `weight` INTEGER NOT NULL DEFAULT 10;

-- AlterTable
ALTER TABLE `Payment` ADD COLUMN `discount` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `spinWinId` INTEGER NULL;

-- CreateIndex
CREATE UNIQUE INDEX `SpinWin_code_key` ON `SpinWin`(`code`);

-- AddForeignKey
ALTER TABLE `Payment` ADD CONSTRAINT `Payment_spinWinId_fkey` FOREIGN KEY (`spinWinId`) REFERENCES `SpinWin`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;


-- The discount now really applies at checkout, so read it from the existing labels ("25% OFF" -> 25)
-- and start with odds that make big discounts rare. Staff change both in Store > Spin & Win.
UPDATE `SpinReward` SET `percent` = LEAST(90, CAST(SUBSTRING_INDEX(`label`, '%', 1) AS UNSIGNED)) WHERE `label` REGEXP '^[0-9]{1,2}%';
UPDATE `SpinReward` SET `kind` = 'GIFT' WHERE `label` LIKE '%GIFT%';
UPDATE `SpinReward` SET `weight` = CASE
  WHEN `kind` = 'GIFT' THEN 10
  WHEN `percent` >= 50 THEN 2
  WHEN `percent` >= 30 THEN 6
  WHEN `percent` >= 20 THEN 12
  WHEN `percent` >= 10 THEN 30
  ELSE 40 END;

INSERT IGNORE INTO `Setting` (`key`, `value`, `label`, `group`, `updatedAt`) VALUES
  ('spin.everyHours', '24', 'Hours before a user can spin again', 'Spin & Win', NOW(3)),
  ('spin.codeValidDays', '7', 'Days a won code can be used', 'Spin & Win', NOW(3));
