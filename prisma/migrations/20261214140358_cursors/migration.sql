-- CreateTable
CREATE TABLE "cursors" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "last_processed_id" INTEGER NOT NULL,

    CONSTRAINT "cursors_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "cursors_name_key" ON "cursors"("name");

-- CreateIndex
CREATE INDEX "cursors_name_idx" ON "cursors" USING HASH ("name");
