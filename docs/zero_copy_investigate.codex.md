# Zero-copy account usage in Pyth staking programs

## integrity-pool: `PoolData` (`staking/programs/integrity-pool/src/state/pool.rs`)
- `PoolData` is marked `#[account(zero_copy)]` and exposed through an `AccountLoader`. The struct carries 2 MB of state: per-publisher arrays (`publishers`, `delegation_state`, `self_del_state`, `publisher_stake_accounts`, `num_slash_events`, `delegation_fees`) sized by `MAX_PUBLISHERS = 1024`, plus a circular buffer of `Event` records (`MAX_EVENTS = 52`, each embedding `PublisherEventData[MAX_PUBLISHERS]`).
- Zero-copy avoids re-serializing multi-megabyte buffers on every CPI. Accounts are borrowed and mutated in-place, cutting compute cost and heap usage when updating delegation state or event history.
- The account is allocated at `PoolData::LEN = 2 * 1024 * 1024` during initialization. Its byte-length stays fixed; the state “grows” only logically via counters like `num_events` and by overwriting slots in the ring buffer. There is no on-chain realloc once created.
- The large footprint is needed so the pool can track up to 1024 publishers and maintain a history of reward events for each publisher without further account creations.

## publisher-caps: `PublisherCaps` (`staking/programs/publisher-caps/src/lib.rs`)
- `PublisherCaps` is declared with `#[account(zero_copy)]` and loaded via `AccountLoader`. It stores a header (authority, verification flag, padding) and a `publisher_caps_message_buffer` sized for the largest Wormhole message: `1 + 8 + 2 + MAX_CAPS * PublisherCap::LEN`, where `MAX_CAPS = 1024` and each `PublisherCap` is 40 bytes.
- Zero-copy lets the program treat the backing bytes as a view over the Wormhole payload. Handlers use `sol_memcpy` and bytemuck slices to read/write without re-encoding the entire payload, which would be expensive and error-prone for the ~40 KB buffer.
- Account size is fixed at `PublisherCaps::LEN`. The buffer contents are replaced when new cap messages arrive; the length never changes after initialization, so no realloc occurs. The “growing” data is the set of publisher cap entries written into the message buffer.

## staking: `PositionData` header (`staking/programs/staking/src/state/positions.rs`)
- The header for the dynamic position account is also `#[account(zero_copy)]`. `AccountLoader<PositionData>` provides access to the first 40 bytes: Anchor discriminator plus an `owner` pubkey.
- Zero-copy is crucial here because the program manages the remainder of the account manually. `DynamicPositionArray` borrows the underlying `AccountInfo` and treats the post-header bytes as a mutable slice of fixed-width slots (`POSITION_BUFFER_SIZE = 200`), each encoding an `Option<Position>` via `TryBorsh` helpers.
- Unlike the previous accounts, this one does grow: when `reserve_new_index` sees the array is full it calls `realloc`, extending the account by another `POSITION_BUFFER_SIZE` bytes. The extra headroom per slot (200 bytes for a ~60-byte struct) is intentional to allow future field additions without forcing migrations.
- The data that grows over time is the list of staking positions a user holds; each new position appends another serialized `Option<Position>` segment to the backing buffer.

## Why zero-copy fits these cases
- All three accounts are large and/or manually managed. Zero-copy loading keeps compute under control by eliminating redundant serialization and by allowing direct borrowing of account data inside the program.
- The macro also enforces POD-like layouts (`repr(C)` semantics, no drop glue), making it safe to view account bytes as structured slices (`Pubkey` arrays, `Event` ring buffers, or `Option<Position>` slots) without intermediate allocations.
- For `PoolData` and `PublisherCaps`, zero-copy is what allows megabyte-scale state to remain inside a single account. For `DynamicPositionArray`, it enables fine-grained resizing and mutation of a custom variable-length layout while preserving the Anchor discriminator and owner metadata at the front of the account.
