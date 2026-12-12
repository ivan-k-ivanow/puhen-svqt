-- Еконт: доставка до офис или адрес от списъците на Еконт и товарителници от админа.
ALTER TYPE "OrderStatus" ADD VALUE 'LABEL_CREATED' BEFORE 'SHIPPED';

ALTER TABLE "orders" ADD COLUMN "deliveryDetails" JSONB,
ADD COLUMN "econtShipment" JSONB;
