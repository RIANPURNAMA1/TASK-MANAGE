-- AlterTable
ALTER TABLE `Organization` ADD COLUMN `waAnnounceGroupJid` VARCHAR(64) NULL;

-- AlterTable
ALTER TABLE `Project` ADD COLUMN `waGroupJid` VARCHAR(64) NULL;
