-- AlterTable
ALTER TABLE "ticket_hold" ADD COLUMN     "seat_ids" INTEGER[];

-- CreateTable
CREATE TABLE "seat" (
    "id" SERIAL NOT NULL,
    "seat_number" TEXT NOT NULL,
    "row" TEXT NOT NULL,
    "is_booked" BOOLEAN NOT NULL DEFAULT false,
    "booking_id" TEXT,
    "event_id" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "seat_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "seat_event_id_is_booked_idx" ON "seat"("event_id", "is_booked");

-- CreateIndex
CREATE UNIQUE INDEX "seat_event_id_seat_number_key" ON "seat"("event_id", "seat_number");

-- AddForeignKey
ALTER TABLE "seat" ADD CONSTRAINT "seat_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "booking"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seat" ADD CONSTRAINT "seat_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "event"("id") ON DELETE CASCADE ON UPDATE CASCADE;
