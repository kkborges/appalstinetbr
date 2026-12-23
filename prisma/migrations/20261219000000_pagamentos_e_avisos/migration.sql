-- AlterTable
ALTER TABLE "providers" ADD COLUMN     "acceptedPayments" "PaymentMethod"[] DEFAULT ARRAY['CASH_ON_DELIVERY', 'PIX', 'DEBIT_CARD', 'CREDIT_CARD']::"PaymentMethod"[],
ADD COLUMN     "pixKey" TEXT;

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "notificationPrefs" JSONB;

