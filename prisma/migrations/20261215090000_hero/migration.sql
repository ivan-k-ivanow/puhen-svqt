-- Hero на началната страница: текстът и снимките се сменят от админ панела.
CREATE TYPE "HeroPosition" AS ENUM ('TOP', 'CENTER', 'BOTTOM');

CREATE TYPE "HeroShade" AS ENUM ('NORMAL', 'STRONG');

CREATE TABLE "hero_settings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "title" TEXT NOT NULL,
    "script" TEXT NOT NULL DEFAULT '',
    "lead" TEXT NOT NULL DEFAULT '',
    "button" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hero_settings_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "hero_slides" (
    "id" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "visible" BOOLEAN NOT NULL DEFAULT false,
    "alt" TEXT NOT NULL DEFAULT '',
    "desktop" JSONB,
    "mobile" JSONB,
    "posDesktop" "HeroPosition" NOT NULL DEFAULT 'CENTER',
    "posMobile" "HeroPosition" NOT NULL DEFAULT 'TOP',
    "shade" "HeroShade" NOT NULL DEFAULT 'NORMAL',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hero_slides_pkey" PRIMARY KEY ("id")
);

-- Текстът, който е на сайта сега.
INSERT INTO "hero_settings" ("id", "title", "script", "lead", "button", "updatedAt")
VALUES (
    1,
    'Персонализирани подаръци,',
    'създадени да се помнят',
    'Букети, кутии и подаръци, изработени на ръка специално за хората, които обичате.',
    'Открий своя подарък',
    CURRENT_TIMESTAMP
);
