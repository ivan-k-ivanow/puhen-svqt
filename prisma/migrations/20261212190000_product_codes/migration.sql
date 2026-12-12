-- Постоянен номер на всеки продукт (PS-001, PS-002 …) – № на артикул в описа на Еконт.
-- Съществуващите продукти получават номера по реда на създаване.
CREATE SEQUENCE "products_code_seq" AS INTEGER;

ALTER TABLE "products" ADD COLUMN "code" INTEGER;

UPDATE "products" AS p
SET "code" = numbered.rn
FROM (SELECT "id", row_number() OVER (ORDER BY "createdAt", "id") AS rn FROM "products") AS numbered
WHERE p."id" = numbered."id";

SELECT setval('"products_code_seq"', COALESCE((SELECT MAX("code") FROM "products"), 0) + 1, false);

ALTER TABLE "products"
    ALTER COLUMN "code" SET DEFAULT nextval('"products_code_seq"'),
    ALTER COLUMN "code" SET NOT NULL;

ALTER SEQUENCE "products_code_seq" OWNED BY "products"."code";

CREATE UNIQUE INDEX "products_code_key" ON "products"("code");
