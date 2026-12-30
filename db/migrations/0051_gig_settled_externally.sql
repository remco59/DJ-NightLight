-- Set when a gig was invoiced and paid outside NightLight. The gig then counts as settled without an invoice,
-- so no invoice number, email or VAT amount is created for it.
ALTER TABLE "gigs" ADD COLUMN "settled_externally_at" timestamptz;
