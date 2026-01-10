-- CrunchDAO Blockchain Indexer Schema
-- Database schema for indexing Solana Coordinator program accounts
-- Program ID: CRGhjZGv6ttKt8AiqEZd2ZBW7Kp14zXUKjUykoR29LbN

-- Enable UUID extension for UUIDv7
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Enable pgcrypto for UUIDv7 generation
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- UUIDv7 generation function (time-ordered UUIDs)
CREATE OR REPLACE FUNCTION uuid_generate_v7() RETURNS uuid AS $$
DECLARE
  unix_ts_ms BIGINT;
  uuid_bytes BYTEA;
BEGIN
  unix_ts_ms = (EXTRACT(EPOCH FROM NOW()) * 1000)::BIGINT;
  uuid_bytes = decode(
    lpad(to_hex(unix_ts_ms), 12, '0') ||
    encode(gen_random_bytes(10), 'hex'),
    'hex'
  );
  RETURN encode(
    set_byte(
      set_byte(uuid_bytes, 6, (get_byte(uuid_bytes, 6) & 15) | 112),
      8, (get_byte(uuid_bytes, 8) & 63) | 128
    ),
    'hex'
  )::uuid;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- ENUMS (from Rust source code)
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
  id UUID PRIMARY KEY DEFAULT uuid_generate_v7(),
  address VARCHAR(44) NOT NULL UNIQUE,
  state coordinator_state NOT NULL,
  burn_margin_percentage BIGINT NOT NULL,
  foundation_margin_percentage BIGINT NOT NULL,
  burn_wallet VARCHAR(44) NOT NULL,
  foundation_wallet VARCHAR(44) NOT NULL,
  claim_expiry BIGINT NOT NULL,
  pending_coordinator_authority VARCHAR(44),
  bump SMALLINT NOT NULL,
  raw_data JSONB,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Cruncher table (participant in competitions)
CREATE TABLE cruncher (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v7(),
  address VARCHAR(44) NOT NULL UNIQUE,
  wallet VARCHAR(44) NOT NULL,
  bump SMALLINT NOT NULL,
  raw_data JSONB,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Crunch table (competition)
CREATE TABLE crunch (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v7(),
  address VARCHAR(44) NOT NULL UNIQUE,
  coordinator_address VARCHAR(44) NOT NULL REFERENCES coordinator(address) ON DELETE CASCADE,
  crunch_id VARCHAR(255) NOT NULL,
  state crunch_state NOT NULL,
  reward_pool_pubkey VARCHAR(44),
  total_reward_amount BIGINT,
  start_slot BIGINT,
  end_slot BIGINT,
  crunchers_count INTEGER DEFAULT 0,
  models_count INTEGER DEFAULT 0,
  bump SMALLINT NOT NULL,
  raw_data JSONB,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE (coordinator_address, crunch_id)
);

-- Model table
CREATE TABLE model (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v7(),
  address VARCHAR(44) NOT NULL UNIQUE,
  crunch_address VARCHAR(44) NOT NULL REFERENCES crunch(address) ON DELETE CASCADE,
  model_id VARCHAR(255) NOT NULL,
  resource_id VARCHAR(255) NOT NULL,
  gateway_url TEXT,
  hardware_type hardware_type NOT NULL,
  model_host model_host NOT NULL,
  bump SMALLINT NOT NULL,
  raw_data JSONB,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE (crunch_address, model_id)
);

-- Checkpoint table
CREATE TABLE checkpoint (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v7(),
  address VARCHAR(44) NOT NULL UNIQUE,
  crunch_address VARCHAR(44) NOT NULL REFERENCES crunch(address) ON DELETE CASCADE,
  checkpoint_index INTEGER NOT NULL,
  status checkpoint_status NOT NULL,
  total_prizes BIGINT,
  claimed_prizes BIGINT DEFAULT 0,
  bump SMALLINT NOT NULL,
  raw_data JSONB,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE (crunch_address, checkpoint_index)
);

-- Checkpoint prize table
CREATE TABLE checkpoint_prize (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v7(),
  address VARCHAR(44) NOT NULL UNIQUE,
  checkpoint_address VARCHAR(44) NOT NULL REFERENCES checkpoint(address) ON DELETE CASCADE,
  cruncher_address VARCHAR(44) NOT NULL REFERENCES cruncher(address) ON DELETE CASCADE,
  prize_amount BIGINT NOT NULL,
  claimed BOOLEAN DEFAULT FALSE,
  claimed_at TIMESTAMP WITH TIME ZONE,
  bump SMALLINT NOT NULL,
  raw_data JSONB,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE (checkpoint_address, cruncher_address)
);

-- ============================================================================
-- JUNCTION TABLES
-- ============================================================================

-- Cruncher-Crunch relationship (many-to-many)
CREATE TABLE cruncher_crunch (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v7(),
  cruncher_address VARCHAR(44) NOT NULL REFERENCES cruncher(address) ON DELETE CASCADE,
  crunch_address VARCHAR(44) NOT NULL REFERENCES crunch(address) ON DELETE CASCADE,
  joined_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE (cruncher_address, crunch_address)
);

-- Crunch-Models relationship with desired state
CREATE TABLE crunch_models (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v7(),
  crunch_address VARCHAR(44) NOT NULL REFERENCES crunch(address) ON DELETE CASCADE,
  model_address VARCHAR(44) NOT NULL REFERENCES model(address) ON DELETE CASCADE,
  desired_state desired_state NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE (crunch_address, model_address)
);

-- ============================================================================
-- INDEXING METADATA
-- ============================================================================

-- Slots processed table (track sync progress per process)
CREATE TABLE slots_processed (
  process VARCHAR(255) PRIMARY KEY,
  last_updated TIMESTAMP DEFAULT NOW(),
  from_slot INTEGER NOT NULL,
  to_slot INTEGER NOT NULL
);

-- ============================================================================
-- TRANSACTIONAL OUTBOX PATTERN
-- ============================================================================

-- Events table (for reliable event publishing)
CREATE TABLE events (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v7(),
  event_type VARCHAR(100) NOT NULL,
  aggregate_type VARCHAR(100) NOT NULL,
  aggregate_id VARCHAR(44) NOT NULL,
  payload JSONB NOT NULL,
  metadata JSONB,
  published BOOLEAN DEFAULT FALSE,
  published_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================================================
-- INDEXES
-- ============================================================================

-- Coordinator indexes
CREATE INDEX idx_coordinator_state ON coordinator(state);
CREATE INDEX idx_coordinator_created_at ON coordinator(created_at);

-- Cruncher indexes
CREATE INDEX idx_cruncher_wallet ON cruncher(wallet);
CREATE INDEX idx_cruncher_created_at ON cruncher(created_at);

-- Crunch indexes
CREATE INDEX idx_crunch_coordinator ON crunch(coordinator_address);
CREATE INDEX idx_crunch_state ON crunch(state);
CREATE INDEX idx_crunch_crunch_id ON crunch(crunch_id);
CREATE INDEX idx_crunch_start_slot ON crunch(start_slot);
CREATE INDEX idx_crunch_end_slot ON crunch(end_slot);
CREATE INDEX idx_crunch_created_at ON crunch(created_at);

-- Model indexes
CREATE INDEX idx_model_crunch ON model(crunch_address);
CREATE INDEX idx_model_model_id ON model(model_id);
CREATE INDEX idx_model_hardware_type ON model(hardware_type);
CREATE INDEX idx_model_model_host ON model(model_host);
CREATE INDEX idx_model_created_at ON model(created_at);

-- Checkpoint indexes
CREATE INDEX idx_checkpoint_crunch ON checkpoint(crunch_address);
CREATE INDEX idx_checkpoint_status ON checkpoint(status);
CREATE INDEX idx_checkpoint_index ON checkpoint(checkpoint_index);
CREATE INDEX idx_checkpoint_created_at ON checkpoint(created_at);

-- Checkpoint prize indexes
CREATE INDEX idx_checkpoint_prize_checkpoint ON checkpoint_prize(checkpoint_address);
CREATE INDEX idx_checkpoint_prize_cruncher ON checkpoint_prize(cruncher_address);
CREATE INDEX idx_checkpoint_prize_claimed ON checkpoint_prize(claimed);
CREATE INDEX idx_checkpoint_prize_created_at ON checkpoint_prize(created_at);

-- Junction table indexes
CREATE INDEX idx_cruncher_crunch_cruncher ON cruncher_crunch(cruncher_address);
CREATE INDEX idx_cruncher_crunch_crunch ON cruncher_crunch(crunch_address);
CREATE INDEX idx_crunch_models_crunch ON crunch_models(crunch_address);
CREATE INDEX idx_crunch_models_model ON crunch_models(model_address);
CREATE INDEX idx_crunch_models_desired_state ON crunch_models(desired_state);

-- Slots processed indexes
CREATE INDEX idx_slots_processed_from_slot ON slots_processed(from_slot);
CREATE INDEX idx_slots_processed_to_slot ON slots_processed(to_slot);
CREATE INDEX idx_slots_processed_last_updated ON slots_processed(last_updated);

-- Events indexes
CREATE INDEX idx_events_type ON events(event_type);
CREATE INDEX idx_events_aggregate ON events(aggregate_type, aggregate_id);
CREATE INDEX idx_events_published ON events(published) WHERE NOT published;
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

-- Apply updated_at triggers to all tables with updated_at column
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
COMMENT ON TABLE cruncher IS 'Participants in competitions';
COMMENT ON TABLE crunch IS 'Competition/crunch instances';
COMMENT ON TABLE model IS 'Model submissions for crunches';
COMMENT ON TABLE checkpoint IS 'Checkpoints within crunches for prize distribution';
COMMENT ON TABLE checkpoint_prize IS 'Individual prizes for crunchers at checkpoints';
COMMENT ON TABLE cruncher_crunch IS 'Many-to-many relationship between crunchers and crunches';
COMMENT ON TABLE crunch_models IS 'Many-to-many relationship between crunches and models with desired state';
COMMENT ON TABLE slots_processed IS 'Track slot range progress per indexing process (helius, triton, etc.)';
COMMENT ON TABLE events IS 'Transactional outbox for reliable event publishing';

COMMENT ON COLUMN coordinator.address IS 'Solana public key (Base58, 44 chars)';
COMMENT ON COLUMN coordinator.bump IS 'PDA bump seed';
COMMENT ON COLUMN coordinator.raw_data IS 'Full decoded account data from Anchor';

COMMENT ON COLUMN cruncher.address IS 'Solana public key (Base58, 44 chars)';
COMMENT ON COLUMN cruncher.wallet IS 'Wallet public key that owns this cruncher account';
COMMENT ON COLUMN cruncher.bump IS 'PDA bump seed';

COMMENT ON COLUMN crunch.address IS 'Solana public key (Base58, 44 chars)';
COMMENT ON COLUMN crunch.crunch_id IS 'Human-readable crunch identifier';
COMMENT ON COLUMN crunch.reward_pool_pubkey IS 'Token account holding rewards';
COMMENT ON COLUMN crunch.bump IS 'PDA bump seed';

COMMENT ON COLUMN model.address IS 'Solana public key (Base58, 44 chars)';
COMMENT ON COLUMN model.model_id IS 'Human-readable model identifier';
COMMENT ON COLUMN model.resource_id IS 'External resource identifier';
COMMENT ON COLUMN model.gateway_url IS 'Model gateway endpoint URL';
COMMENT ON COLUMN model.bump IS 'PDA bump seed';

COMMENT ON COLUMN checkpoint.address IS 'Solana public key (Base58, 44 chars)';
COMMENT ON COLUMN checkpoint.checkpoint_index IS 'Sequential checkpoint number within crunch';
COMMENT ON COLUMN checkpoint.bump IS 'PDA bump seed';

COMMENT ON COLUMN checkpoint_prize.address IS 'Solana public key (Base58, 44 chars)';
COMMENT ON COLUMN checkpoint_prize.prize_amount IS 'Prize amount in lamports/tokens';
COMMENT ON COLUMN checkpoint_prize.claimed IS 'Whether prize has been claimed';
COMMENT ON COLUMN checkpoint_prize.bump IS 'PDA bump seed';

COMMENT ON COLUMN events.event_type IS 'Type of event (e.g., coordinator.created, crunch.started)';
COMMENT ON COLUMN events.aggregate_type IS 'Entity type (coordinator, crunch, model, etc.)';
COMMENT ON COLUMN events.aggregate_id IS 'Entity address (Solana public key)';
COMMENT ON COLUMN events.payload IS 'Event data payload';
COMMENT ON COLUMN events.metadata IS 'Additional metadata (slot, signature, etc.)';
