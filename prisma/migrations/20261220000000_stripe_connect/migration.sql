
-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "platformFee" DECIMAL(10,2);

-- AlterTable
ALTER TABLE "providers" ADD COLUMN     "stripeAccountId" TEXT,
ADD COLUMN     "stripeOnboarded" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE UNIQUE INDEX "providers_stripeAccountId_key" ON "providers"("stripeAccountId");

