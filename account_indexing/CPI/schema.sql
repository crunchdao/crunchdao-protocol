-- CrunchDAO Protocol Indexer Schema
-- Database schema for indexing Solana Coordinator program accounts
-- Program ID: CRGhjZGv6ttKt8AiqEZd2ZBW7Kp14zXUKjUykoR29LbN

-- ============================================================================
-- EXTENSIONS
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================================
-- ENUMS
-- ============================================================================

-- Coordinator state enum
CREATE TYPE coordinator_state AS ENUM (
  'Pending',
  'Approved',
  'Rejected'
);

-- Crunch state enum
CREATE TYPE crunch_state AS ENUM (
  'Created',
  'Started',
  'Ended',
  'MarginPaidout',
  'Drained'
);

-- Checkpoint status enum
CREATE TYPE checkpoint_status AS ENUM (
  'LoadingPrizes',
  'LoadedPrizes',
  'FullyClaimed'
);

-- Hardware type enum
CREATE TYPE hardware_type AS ENUM (
  'CPU',
  'GPU'
);

-- Model host enum
CREATE TYPE model_host AS ENUM (
  'PHALA',
  'AWSECS'
);

-- Desired state enum
CREATE TYPE desired_state AS ENUM (
  'START',
  'STOP'
);

-- ============================================================================
-- CORE TABLES
-- ============================================================================

-- Coordinator table
CREATE TABLE coordinator (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  address VARCHAR(44) NOT NULL UNIQUE,
  coordinator_state coordinator_state NOT NULL,
  name VARCHAR(32) NOT NULL,
  blocktime BIGINT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Cruncher table
CREATE TABLE cruncher (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  address VARCHAR(44) NOT NULL UNIQUE,
  name VARCHAR(32) NOT NULL,
  wallet VARCHAR(44) NOT NULL,
  blocktime BIGINT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Crunch table
CREATE TABLE crunch (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  address VARCHAR(44) NOT NULL UNIQUE,
  name VARCHAR(32) NOT NULL,
  payout_amount INTEGER NOT NULL,
  max_models INTEGER NOT NULL,
  crunch_state crunch_state NOT NULL,
  reward_vault VARCHAR(44) NOT NULL,
  coordinator_id UUID NOT NULL REFERENCES coordinator(id) ON DELETE CASCADE,
  blocktime BIGINT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Model table
-- Model belongs to Cruncher (via Model.owner field)
-- Crunch relationship is via crunch_models junction table
CREATE TABLE model (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  model_id VARCHAR(40) NOT NULL,
  address VARCHAR(44) NOT NULL UNIQUE,
  submission_id VARCHAR(40) NOT NULL,
  resource_id VARCHAR(40) NOT NULL,
  hardware_type hardware_type NOT NULL,
  model_host model_host NOT NULL,
  metadata JSONB,
  cruncher_id UUID NOT NULL REFERENCES cruncher(id) ON DELETE CASCADE,
  blocktime BIGINT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Checkpoint table
CREATE TABLE checkpoint (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  address VARCHAR(44) NOT NULL UNIQUE,
  index INTEGER NOT NULL,
  checkpoint_status checkpoint_status NOT NULL,
  crunch_id UUID NOT NULL REFERENCES crunch(id) ON DELETE CASCADE,
  blocktime BIGINT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Checkpoint prize table
CREATE TABLE checkpoint_prize (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  prize INTEGER NOT NULL,
  claimed BOOLEAN DEFAULT FALSE,
  checkpoint_id UUID NOT NULL REFERENCES checkpoint(id) ON DELETE CASCADE,
  cruncher_id UUID NOT NULL REFERENCES cruncher(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE (checkpoint_id, cruncher_id)
);

-- ============================================================================
-- JUNCTION TABLES
-- ============================================================================

-- Cruncher-Crunch relationship
CREATE TABLE cruncher_crunch (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  cruncher_index INTEGER NOT NULL,
  cruncher_id UUID NOT NULL REFERENCES cruncher(id) ON DELETE CASCADE,
  crunch_id UUID NOT NULL REFERENCES crunch(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE (cruncher_id, crunch_id)
);

-- Crunch-Models relationship
CREATE TABLE crunch_models (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  state desired_state NOT NULL,
  crunch_id UUID NOT NULL REFERENCES crunch(id) ON DELETE CASCADE,
  model_id UUID NOT NULL REFERENCES model(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE (crunch_id, model_id)
);

-- ============================================================================
-- METADATA TABLES
-- ============================================================================

-- Slots processed table
CREATE TABLE slots_processed (
  process VARCHAR(255) PRIMARY KEY,
  last_updated TIMESTAMP DEFAULT NOW(),
  from_slot INTEGER NOT NULL,
  to_slot INTEGER NOT NULL
);

-- Events table
CREATE TABLE events (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  transaction_signature VARCHAR NOT NULL,
  slot INTEGER NOT NULL,
  name VARCHAR NOT NULL,
  data JSONB NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================================================
-- INDEXES
-- ============================================================================

-- Coordinator indexes
CREATE INDEX idx_coordinator_address ON coordinator(address);
CREATE INDEX idx_coordinator_state ON coordinator(coordinator_state);
CREATE INDEX idx_coordinator_blocktime ON coordinator(blocktime);
CREATE INDEX idx_coordinator_created_at ON coordinator(created_at);

-- Cruncher indexes
CREATE INDEX idx_cruncher_address ON cruncher(address);
CREATE INDEX idx_cruncher_wallet ON cruncher(wallet);
CREATE INDEX idx_cruncher_blocktime ON cruncher(blocktime);
CREATE INDEX idx_cruncher_created_at ON cruncher(created_at);

-- Crunch indexes
CREATE INDEX idx_crunch_address ON crunch(address);
CREATE INDEX idx_crunch_coordinator ON crunch(coordinator_id);
CREATE INDEX idx_crunch_state ON crunch(crunch_state);
CREATE INDEX idx_crunch_blocktime ON crunch(blocktime);
CREATE INDEX idx_crunch_created_at ON crunch(created_at);

-- Model indexes
CREATE INDEX idx_model_address ON model(address);
CREATE INDEX idx_model_cruncher ON model(cruncher_id);
CREATE INDEX idx_model_model_id ON model(model_id);
CREATE INDEX idx_model_hardware_type ON model(hardware_type);
CREATE INDEX idx_model_blocktime ON model(blocktime);
CREATE INDEX idx_model_created_at ON model(created_at);

-- Checkpoint indexes
CREATE INDEX idx_checkpoint_address ON checkpoint(address);
CREATE INDEX idx_checkpoint_crunch ON checkpoint(crunch_id);
CREATE INDEX idx_checkpoint_status ON checkpoint(checkpoint_status);
CREATE INDEX idx_checkpoint_blocktime ON checkpoint(blocktime);
CREATE INDEX idx_checkpoint_created_at ON checkpoint(created_at);

-- Checkpoint prize indexes
CREATE INDEX idx_checkpoint_prize_checkpoint ON checkpoint_prize(checkpoint_id);
CREATE INDEX idx_checkpoint_prize_cruncher ON checkpoint_prize(cruncher_id);
CREATE INDEX idx_checkpoint_prize_claimed ON checkpoint_prize(claimed);

-- Junction table indexes
CREATE INDEX idx_cruncher_crunch_cruncher ON cruncher_crunch(cruncher_id);
CREATE INDEX idx_cruncher_crunch_crunch ON cruncher_crunch(crunch_id);
CREATE INDEX idx_crunch_models_crunch ON crunch_models(crunch_id);
CREATE INDEX idx_crunch_models_model ON crunch_models(model_id);
CREATE INDEX idx_crunch_models_state ON crunch_models(state);

-- Metadata indexes
CREATE INDEX idx_slots_processed_from_slot ON slots_processed(from_slot);
CREATE INDEX idx_slots_processed_to_slot ON slots_processed(to_slot);
CREATE INDEX idx_slots_processed_last_updated ON slots_processed(last_updated);
CREATE INDEX idx_events_slot ON events(slot);
CREATE INDEX idx_events_name ON events(name);
CREATE INDEX idx_events_created_at ON events(created_at);

-- ============================================================================
-- TRIGGERS
-- ============================================================================

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply updated_at triggers
CREATE TRIGGER update_coordinator_updated_at BEFORE UPDATE ON coordinator
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_cruncher_updated_at BEFORE UPDATE ON cruncher
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_crunch_updated_at BEFORE UPDATE ON crunch
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_model_updated_at BEFORE UPDATE ON model
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_checkpoint_updated_at BEFORE UPDATE ON checkpoint
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_checkpoint_prize_updated_at BEFORE UPDATE ON checkpoint_prize
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_crunch_models_updated_at BEFORE UPDATE ON crunch_models
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- COMMENTS
-- ============================================================================

COMMENT ON TABLE coordinator IS 'Coordinator program authority and configuration';
COMMENT ON TABLE cruncher IS 'Competition participants';
COMMENT ON TABLE crunch IS 'Competition instances';
COMMENT ON TABLE model IS 'Model submissions - belongs to Cruncher (via owner), linked to Crunch via crunch_models table';
COMMENT ON TABLE checkpoint IS 'Checkpoints within crunches for prize distribution';
COMMENT ON TABLE checkpoint_prize IS 'Individual prizes for crunchers at checkpoints';
COMMENT ON TABLE cruncher_crunch IS 'Many-to-many relationship between crunchers and crunches';
COMMENT ON TABLE crunch_models IS 'Many-to-many relationship between crunches and models with desired state';
COMMENT ON TABLE slots_processed IS 'Track slot range progress per indexing process';
COMMENT ON TABLE events IS 'Blockchain events log';

COMMENT ON COLUMN coordinator.blocktime IS 'Blocktime for concurrency control - prevents overwriting newer data with older';
COMMENT ON COLUMN cruncher.blocktime IS 'Blocktime for concurrency control - prevents overwriting newer data with older';
COMMENT ON COLUMN crunch.blocktime IS 'Blocktime for concurrency control - prevents overwriting newer data with older';
COMMENT ON COLUMN model.blocktime IS 'Blocktime for concurrency control - prevents overwriting newer data with older';
COMMENT ON COLUMN checkpoint.blocktime IS 'Blocktime for concurrency control - prevents overwriting newer data with older';
