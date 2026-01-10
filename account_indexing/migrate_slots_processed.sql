-- Migration: Update slots_processed table structure
-- This migration updates the slots_processed table from tracking individual slots
-- to tracking slot ranges per indexing process

-- Step 1: Backup existing data (optional - uncomment if you want to preserve old data)
-- CREATE TABLE slots_processed_backup AS SELECT * FROM slots_processed;

-- Step 2: Drop the old table
DROP TABLE IF EXISTS slots_processed;

-- Step 3: Create the new table structure
CREATE TABLE slots_processed (
  process VARCHAR(255) PRIMARY KEY,
  last_updated TIMESTAMP DEFAULT NOW(),
  from_slot INTEGER NOT NULL,
  to_slot INTEGER NOT NULL
);

-- Step 4: Create indexes
CREATE INDEX idx_slots_processed_from_slot ON slots_processed(from_slot);
CREATE INDEX idx_slots_processed_to_slot ON slots_processed(to_slot);
CREATE INDEX idx_slots_processed_last_updated ON slots_processed(last_updated);

-- Step 5: Add table comment
COMMENT ON TABLE slots_processed IS 'Track slot range progress per indexing process (helius, triton, etc.)';
COMMENT ON COLUMN slots_processed.process IS 'Name of the indexing process (e.g., helius_webhook, triton_backfill)';
COMMENT ON COLUMN slots_processed.last_updated IS 'Timestamp of last update to this process';
COMMENT ON COLUMN slots_processed.from_slot IS 'Starting slot number of processed range';
COMMENT ON COLUMN slots_processed.to_slot IS 'Ending slot number of processed range';

-- Step 6: Insert initial process tracking records (optional)
-- INSERT INTO slots_processed (process, from_slot, to_slot)
-- VALUES
--   ('helius_webhook', 0, 0),
--   ('triton_backfill', 0, 0);

-- Migration complete
