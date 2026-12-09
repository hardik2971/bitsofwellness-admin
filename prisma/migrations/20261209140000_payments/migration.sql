-- AlterTable
ALTER TABLE `Order` ADD COLUMN `paymentStatus` VARCHAR(191) NOT NULL DEFAULT 'UNPAID';

-- CreateTable
CREATE TABLE `Payment` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `ref` VARCHAR(32) NOT NULL,
    `purpose` VARCHAR(191) NOT NULL DEFAULT 'PLAN',
    `description` VARCHAR(255) NOT NULL,
    `amount` INTEGER NOT NULL,
    `currency` VARCHAR(3) NOT NULL DEFAULT 'INR',
    `status` ENUM('PENDING', 'PAID', 'FAILED', 'CANCELLED', 'EXPIRED') NOT NULL DEFAULT 'PENDING',
    `method` VARCHAR(191) NOT NULL DEFAULT 'RAZORPAY',
    `isRenewal` BOOLEAN NOT NULL DEFAULT false,
    `name` VARCHAR(191) NOT NULL DEFAULT '',
    `phone` VARCHAR(20) NOT NULL,
    `email` VARCHAR(191) NOT NULL DEFAULT '',
    `source` VARCHAR(191) NOT NULL DEFAULT 'ADMIN',
    `planId` INTEGER NULL,
    `orderId` INTEGER NULL,
    `subscriptionId` INTEGER NULL,
    `leadId` INTEGER NULL,
    `userId` INTEGER NULL,
    `createdById` INTEGER NULL,
    `gatewayLinkId` VARCHAR(64) NULL,
    `gatewayPaymentId` VARCHAR(64) NULL,
    `linkUrl` VARCHAR(191) NOT NULL DEFAULT '',
    `reference` VARCHAR(191) NOT NULL DEFAULT '',
    `note` TEXT NULL,
    `invoiceNo` VARCHAR(40) NULL,
    `invoiceSentAt` DATETIME(3) NULL,
    `paidAt` DATETIME(3) NULL,
    `expiresAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Payment_ref_key`(`ref`),
    UNIQUE INDEX `Payment_gatewayLinkId_key`(`gatewayLinkId`),
    UNIQUE INDEX `Payment_invoiceNo_key`(`invoiceNo`),
    INDEX `Payment_status_idx`(`status`),
    INDEX `Payment_phone_idx`(`phone`),
    INDEX `Payment_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `Payment` ADD CONSTRAINT `Payment_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `Order`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Payment` ADD CONSTRAINT `Payment_subscriptionId_fkey` FOREIGN KEY (`subscriptionId`) REFERENCES `Subscription`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Payment` ADD CONSTRAINT `Payment_leadId_fkey` FOREIGN KEY (`leadId`) REFERENCES `Lead`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Payment` ADD CONSTRAINT `Payment_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `AppUser`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Payment` ADD CONSTRAINT `Payment_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `Admin`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;


-- Invoice & payment settings
INSERT IGNORE INTO `Setting` (`key`, `value`, `label`, `group`, `updatedAt`) VALUES
  ('invoice.businessName', 'Bitsofwellness', 'Business name on invoices', 'Payments & Invoices', CURRENT_TIMESTAMP(3)),
  ('invoice.address', '', 'Business address on invoices', 'Payments & Invoices', CURRENT_TIMESTAMP(3)),
  ('invoice.gstin', '', 'GSTIN (blank = not shown)', 'Payments & Invoices', CURRENT_TIMESTAMP(3)),
  ('invoice.gstPercent', '0', 'GST % included in prices (0 = no GST breakdown)', 'Payments & Invoices', CURRENT_TIMESTAMP(3)),
  ('invoice.prefix', 'BOW', 'Invoice number prefix', 'Payments & Invoices', CURRENT_TIMESTAMP(3)),
  ('invoice.footer', 'Thank you for choosing Bitsofwellness!', 'Note at the bottom of invoices', 'Payments & Invoices', CURRENT_TIMESTAMP(3)),
  ('payments.linkExpiryDays', '7', 'Payment links expire after (days)', 'Payments & Invoices', CURRENT_TIMESTAMP(3));

-- Real contact details (only where the placeholder was never edited)
UPDATE `Setting` SET `value` = '+91 70430 20666' WHERE `key` IN ('support.phone', 'support.whatsapp') AND `value` = '+91 99999 99999';
UPDATE `Setting` SET `value` = 'mansimistry9@gmail.com' WHERE `key` = 'support.email' AND `value` = 'support@bitesofwellness.app';
