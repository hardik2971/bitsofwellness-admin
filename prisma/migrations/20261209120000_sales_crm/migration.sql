-- AlterTable
ALTER TABLE `Admin` ADD COLUMN `dailyLeadLimit` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `lastAssignedAt` DATETIME(3) NULL,
    ADD COLUMN `managerId` INTEGER NULL,
    ADD COLUMN `phone` VARCHAR(191) NOT NULL DEFAULT '',
    ADD COLUMN `receivesLeads` BOOLEAN NOT NULL DEFAULT false,
    MODIFY `role` ENUM('SUPER_ADMIN', 'EDITOR', 'SALES', 'SUB_SALES', 'DIETITIAN', 'SUB_DIETITIAN', 'FRONT_DESK', 'SUPPORT') NOT NULL DEFAULT 'EDITOR';

-- CreateTable
CREATE TABLE `Lead` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(191) NOT NULL DEFAULT '',
    `phone` VARCHAR(20) NOT NULL,
    `email` VARCHAR(191) NOT NULL DEFAULT '',
    `city` VARCHAR(191) NOT NULL DEFAULT '',
    `age` INTEGER NULL,
    `gender` VARCHAR(191) NOT NULL DEFAULT '',
    `goal` VARCHAR(191) NOT NULL DEFAULT '',
    `source` VARCHAR(191) NOT NULL DEFAULT 'WEBSITE',
    `interest` VARCHAR(191) NOT NULL DEFAULT '',
    `details` TEXT NULL,
    `status` ENUM('NEW', 'CONTACTED', 'FOLLOW_UP', 'CONSULTATION_BOOKED', 'CONVERTED', 'LOST') NOT NULL DEFAULT 'NEW',
    `assignedToId` INTEGER NULL,
    `assignStatus` ENUM('UNASSIGNED', 'PENDING', 'ACCEPTED') NOT NULL DEFAULT 'UNASSIGNED',
    `assignedAt` DATETIME(3) NULL,
    `followUpAt` DATETIME(3) NULL,
    `dealValue` INTEGER NOT NULL DEFAULT 0,
    `lostReason` VARCHAR(191) NOT NULL DEFAULT '',
    `convertedAt` DATETIME(3) NULL,
    `userId` INTEGER NULL,
    `requestId` INTEGER NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Lead_requestId_key`(`requestId`),
    INDEX `Lead_status_idx`(`status`),
    INDEX `Lead_assignedToId_idx`(`assignedToId`),
    INDEX `Lead_phone_idx`(`phone`),
    INDEX `Lead_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `LeadActivity` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `leadId` INTEGER NOT NULL,
    `adminId` INTEGER NULL,
    `kind` VARCHAR(191) NOT NULL DEFAULT 'NOTE',
    `text` VARCHAR(1000) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `LeadActivity_leadId_idx`(`leadId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CallSlot` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `adminId` INTEGER NOT NULL,
    `startsAt` DATETIME(3) NOT NULL,
    `durationMins` INTEGER NOT NULL DEFAULT 30,
    `leadId` INTEGER NULL,
    `note` VARCHAR(191) NOT NULL DEFAULT '',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `CallSlot_leadId_key`(`leadId`),
    INDEX `CallSlot_startsAt_idx`(`startsAt`),
    UNIQUE INDEX `CallSlot_adminId_startsAt_key`(`adminId`, `startsAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `MessageTemplate` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `title` VARCHAR(191) NOT NULL,
    `language` VARCHAR(191) NOT NULL DEFAULT 'English',
    `body` TEXT NOT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `Admin_managerId_idx` ON `Admin`(`managerId`);

-- AddForeignKey
ALTER TABLE `Admin` ADD CONSTRAINT `Admin_managerId_fkey` FOREIGN KEY (`managerId`) REFERENCES `Admin`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Lead` ADD CONSTRAINT `Lead_assignedToId_fkey` FOREIGN KEY (`assignedToId`) REFERENCES `Admin`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Lead` ADD CONSTRAINT `Lead_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `AppUser`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `LeadActivity` ADD CONSTRAINT `LeadActivity_leadId_fkey` FOREIGN KEY (`leadId`) REFERENCES `Lead`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `LeadActivity` ADD CONSTRAINT `LeadActivity_adminId_fkey` FOREIGN KEY (`adminId`) REFERENCES `Admin`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CallSlot` ADD CONSTRAINT `CallSlot_adminId_fkey` FOREIGN KEY (`adminId`) REFERENCES `Admin`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CallSlot` ADD CONSTRAINT `CallSlot_leadId_fkey` FOREIGN KEY (`leadId`) REFERENCES `Lead`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;


-- Sales settings
INSERT IGNORE INTO `Setting` (`key`, `value`, `label`, `group`, `updatedAt`) VALUES
  ('sales.zoomLink', '', 'Default Zoom / Meet link for consultation calls', 'Sales', CURRENT_TIMESTAMP(3)),
  ('sales.slotDays', '14', 'How many days ahead customers can book a call slot', 'Sales', CURRENT_TIMESTAMP(3));

-- Starter message templates. Placeholders: {name} {staff} {slot} {zoom}
INSERT INTO `MessageTemplate` (`title`, `language`, `body`, `sortOrder`, `updatedAt`) VALUES
  ('First contact', 'English', 'Hi {name}, this is {staff} from Bitsofwellness. Thank you for reaching out! When is a good time for a quick 10-minute call about your health goals?', 1, CURRENT_TIMESTAMP(3)),
  ('Consultation confirmed', 'English', 'Hi {name}, your free consultation with {staff} is confirmed for {slot}. Join here: {zoom}. See you then!', 2, CURRENT_TIMESTAMP(3)),
  ('Closing message', 'English', 'Hi {name}, it was lovely speaking with you. As discussed, your personalised plan is ready to start. Reply YES and I will share the payment link. – {staff}, Bitsofwellness', 3, CURRENT_TIMESTAMP(3)),
  ('Closing message', 'Hindi', 'नमस्ते {name}, आपसे बात करके बहुत अच्छा लगा। जैसा कि हमने चर्चा की, आपका व्यक्तिगत प्लान शुरू करने के लिए तैयार है। YES लिखकर जवाब दें, मैं पेमेंट लिंक भेज दूँगी/दूँगा। – {staff}, Bitsofwellness', 4, CURRENT_TIMESTAMP(3)),
  ('Closing message', 'Gujarati', 'નમસ્તે {name}, તમારી સાથે વાત કરીને ખૂબ આનંદ થયો. ચર્ચા મુજબ, તમારો વ્યક્તિગત પ્લાન શરૂ કરવા માટે તૈયાર છે. YES લખીને જવાબ આપો, હું પેમેન્ટ લિંક મોકલીશ. – {staff}, Bitsofwellness', 5, CURRENT_TIMESTAMP(3));
