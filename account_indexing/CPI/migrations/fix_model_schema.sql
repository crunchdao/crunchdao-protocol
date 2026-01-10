-- Migration: Fix Model schema - remove crunch_address, add cruncher_address
-- Model belongs to Cruncher (via Model.owner), not Crunch directly
-- Crunch relationship is via crunch_models junction table

-- Drop the old index and foreign key constraint
DROP INDEX IF EXISTS idx_model_crunch;
ALTER TABLE model DROP CONSTRAINT IF EXISTS model_crunch_address_fkey;

-- Remove crunch_address column if it exists
ALTER TABLE model DROP COLUMN IF EXISTS crunch_address;

-- Add cruncher_address column if it doesn't exist
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'model' AND column_name = 'cruncher_address'
  ) THEN
    ALTER TABLE model ADD COLUMN cruncher_address VARCHAR(44) REFERENCES cruncher(address) ON DELETE CASCADE;
  END IF;
END $$;

-- Create index on cruncher_address
CREATE INDEX IF NOT EXISTS idx_model_cruncher ON model(cruncher_address);

-- Update comment
COMMENT ON TABLE model IS 'Model submissions - belongs to Cruncher (via owner), linked to Crunch via crunch_models table';
