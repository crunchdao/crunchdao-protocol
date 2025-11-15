# Coordinator Slashing Plan

## Objectives
- Allow governance or an authorized watchdog to penalize coordinators that misbehave (e.g., model submission fraud, reward withholding) by burning or redistributing part of their staked CRNCH plus the stake delegated to them.
- Ensure slashes propagate deterministically to delegators so rewards and stake balances remain consistent with on-chain history.
- Provide transparent audit data (events, reasons, proof hashes) and client tooling to read, simulate, and execute slashes.

## Existing Building Blocks
- `programs/coordinator/src/state/config.rs` already stores a `slash_custody` authority that can sign destructive operations.
- `programs/coordinator-pool/src/state/delegation_record.rs` tracks `next_slash_event_index`, suggesting every delegator can consume slash events in order.
- Reward events are already recorded per epoch in `programs/coordinator-pool/src/state/event.rs`, so we can mirror that approach for slash events.
- Admin CLI includes a placeholder `slash-pool` command, so the UX entry point exists but lacks implementation.

## Proposed Slashing Flow
1. **Slash event creation**
   - Authorized signer (likely `slash_custody`) submits `slash_coordinator` instruction specifying the coordinator, affected epoch range, slash ratio (0–100%), and metadata hash describing the infraction.
   - Instruction records a `SlashEvent` inside the coordinator pool account and increments a per-coordinator slash cursor.
2. **State adjustment**
   - When an event is stored, the pool reduces `total_delegation` for the coordinator (self and other) by the slashed amount and mirrors the burn/foundation split already defined for reward margins.
   - The program emits an Anchor event so off-chain services can pick it up immediately.
3. **Delegator reconciliation (stakers get slashed too)**
   - Coordinators do not operate in isolation, so penalties must also land on the stake that empowered the attack. Each delegator’s `DelegationRecord` enforces ordered consumption of slash events. When delegators claim rewards, redelegate, or exit, slash deltas up to `next_slash_event_index` are applied lazily to their stake, ensuring historic epochs cannot be double-spent while eliminating “risk-free” delegations to malicious coordinators.
4. **Fund custody**
   - Slashed tokens move into the burn wallet and foundation wallet defined in coordinator config; optionally a percentage could be redirected into a “slash pot” to fund whistleblowers.
5. **Client exposure**
   - SDK exposes `simulateSlash(coordinator, ratio)` to preview impact, and CLI gains `coordinator-pool slash` command that constructs and submits the instruction plus proof metadata.

## Implementation Phases

### Phase 1 – On-chain primitives (≈5 files)
1. **Data structures**
   - Extend `CoordinatorPool` state with `SlashEvent { coordinator_index, ratio, epoch, reason_hash }` ring buffer and counters.
   - Size estimation: +200–300 LOC across `programs/coordinator-pool/src/state/{coordinator_pool.rs,event.rs,delegation_record.rs}`.
2. **Instruction plumbing**
   - Add `slash_coordinator` instruction under `programs/coordinator-pool/src/instructions/admin` gated by `slash_custody`.
   - Update `coordinator/src/lib.rs` to route calls to the pool.
3. **Accounting hooks**
   - Modify `advance_delta_delegation`, `add_delegation`, and `claim` paths so they consult pending slash events, reduce stake, and move lamports.
4. **Events & errors**
   - Define `SlashEventEmitted` Anchor event and new errors (e.g., `SlashRatioTooHigh`, `SlashOutOfOrder`).

### Phase 2 – Redemption & exits (≈3 files)
1. **Delegator handling (shared slashing)**
   - Update staking program (`programs/staking/src/state/staking_positions_dynamic.rs`) to store cumulative `total_slashed` per position so delegators automatically absorb their share whenever the coordinator they back is slashed.
   - Ensure withdrawals, reward claims, delegation moves, and restakes invoke `apply_pending_slashes` before releasing funds so slashed stake cannot escape.
2. **Integration tests**
   - Expand `tests/coordinator.spec.ts` and add Rust unit tests covering slash creation, partial burns, and claim flows.

### Phase 3 – Tooling & UX (≈4 files)
1. **SDK & CLI**
   - Flesh out `packages/admin-cli/src/commands/staking/slash-pool.ts` with real logic, wire new service calls inside `packages/sdk`.
   - Add helper utilities to fetch slash history for dashboards.
2. **Docs**
   - Update `README.md`, coordinator docs, and add a “Slashing” section describing governance process and safety checks.

## Work & Change Estimates
- **Total engineering effort**: ~2.5–3 engineer-weeks (1.5 weeks backend/on-chain, 0.5 week SDK/CLI, 0.5 week QA/docs) assuming familiarity with Anchor + existing staking code.
- **Code changes**
  - On-chain Rust: 5–6 files, ~500–700 LOC net new.
  - TypeScript SDK/CLI/tests: 4–5 files, ~300 LOC net new.
  - Documentation: 2–3 Markdown files, ~150 lines.
- **Testing load**
  - Add new Rust unit tests (~4 cases) plus an integration happy path in `tests/coordinator.spec.ts`.
  - Optional: add property-style simulation in `tests/spec.accounts.initialize.ts` to fuzz slash ratios.

Overall scope fits into a single release with staged PRs (state + instruction, staking hooks, client tooling) to keep reviews manageable.
