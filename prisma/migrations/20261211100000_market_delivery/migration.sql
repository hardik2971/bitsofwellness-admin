-- The marketplace now sells the store's products, which have a delivery charge.
ALTER TABLE `MarketOrder` ADD COLUMN `delivery` INTEGER NOT NULL DEFAULT 0;
