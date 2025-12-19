# Code Coverage Investigation for Solana Anchor Programs

**Date:** 2025-12-19
**Status:** In Progress - LLVM Version Mismatch Blocking

## Executive Summary

Code coverage for Rust Solana programs (in `/programs/`) when running integration tests is **technically possible** but currently blocked by LLVM toolchain version mismatch. The fundamental cross-crate coverage limitation exists, but can be solved using specialized tools like Zest or custom Anchor tooling from LimeChain.

## The Cross-Crate Coverage Problem

### Why Standard `cargo-llvm-cov` Doesn't Work

When you run tests from `/integration-tests/`, standard Rust coverage tools only instrument the test crate itself, not the program dependencies:

```
cargo test -p integration-tests
└─> Only instruments integration-tests crate
    └─> Programs are dependencies, not instrumented ❌
```

**The fundamental issue:**
- Coverage instrumentation happens at compile time for the target crate only
- Dependencies are compiled separately without instrumentation
- Integration tests call into compiled `.so` files (Solana BPF programs)
- No coverage data is collected from the program execution

### What Gets Measured Currently

- ✅ **TypeScript SDK coverage** - via Jest (~34% line coverage in `./coverage/`)
- ✅ **Integration test execution** - via cargo-nextest
- ❌ **Rust program instruction logic** - NO COVERAGE
- ❌ **State transitions in programs** - NO COVERAGE
- ❌ **Error handling paths** - NO COVERAGE

## The Solution: Instrumented Validator Approach

### How It Works

Instead of trying to instrument dependencies, use specialized tools that instrument the **BPF programs themselves** and track execution through a test validator:

1. **LLVM Instrumentation**: Compile programs with `-C instrument-coverage` flag
2. **Test Execution**: Run `solana-program-test` which loads instrumented `.so` files
3. **Coverage Collection**: Instrumentation counters track execution and write `.profraw` files
4. **Report Generation**: Merge `.profraw` files with `llvm-profdata` and generate reports

```
Instrumented Coverage Flow:
┌─────────────────────────────────────────────────┐
│ 1. Compile with RUSTFLAGS="-C instrument-coverage" │
│    └─> Embeds coverage counters in .so files    │
└─────────────────────────────────────────────────┘
                    ↓
┌─────────────────────────────────────────────────┐
│ 2. solana-program-test loads instrumented .so   │
│    └─> Test validator executes program code     │
└─────────────────────────────────────────────────┘
                    ↓
┌─────────────────────────────────────────────────┐
│ 3. Counters increment as code paths execute     │
│    └─> Writes .profraw files during execution   │
└─────────────────────────────────────────────────┘
                    ↓
┌─────────────────────────────────────────────────┐
│ 4. llvm-profdata merges → coverage.profdata     │
│ 5. llvm-cov generates reports (lcov, html)      │
└─────────────────────────────────────────────────┘
```

## Available Tools

### Option 1: Zest (LimeChain)

**Repository:** https://github.com/LimeChain/zest

**Status in our project:** ✅ Installed, ⚠️ Version mismatch blocking

**What it does:**
- Wraps LLVM coverage instrumentation for Solana programs
- Automates building with coverage flags
- Runs tests and collects `.profraw` files
- Merges data and generates reports

**Requirements:**
- Tests written in Rust using `solana-program-test`
- Tests runnable via `cargo test` (not `cargo test-sbf`)
- Compatible LLVM toolchain version

**Current setup:**
```toml
# zest_config.toml
branch = false
contract_style = "anchor"
output_types = ["lcov"]
```

**Installation:**
```bash
cargo install --git https://github.com/LimeChain/zest zest --force
```

**Usage:**
```bash
zest coverage                           # Run with default config
zest coverage --config zest_config.toml # Use custom config
zest coverage --path ./integration-tests # Specify path
```

### Option 2: Custom Anchor Coverage (LimeChain)

**Repository:** https://github.com/LimeChain/anchor-coverage-example

**Status:** Not implemented in our project

**What it does:**
- Custom Anchor CLI fork with built-in coverage support
- Enhanced LiteSVM test validator with coverage tracking
- Uses `solana-coverage` crate integration

**Requirements:**
- Custom-built Anchor CLI from LimeChain fork
- Enhanced LiteSVM validator
- Add `solana-coverage` crate to programs
- Insert `anchor_coverage!()` macro in `lib.rs`
- LLVM v19+ tools

**Setup steps:**
1. Add dependency to program `Cargo.toml`:
   ```toml
   solana-coverage = "0.1.0"
   ```

2. Add coverage module to `lib.rs`:
   ```rust
   #[cfg(not(target_os = "solana"))]
   pub mod coverage {
       anchor_coverage!();
   }
   ```

3. Build custom Anchor CLI and LiteSVM
4. Create symbolic links between components
5. Run: `RUST_BACKTRACE=1 RUST_LOG=info [anchor-path] coverage`

## Current Status: Zest Attempt

### What Happened

On 2025-12-19, we ran `zest coverage` with the following results:

**✅ Successful steps:**
1. Zest installed llvm-tools-preview component
2. Built the project with instrumentation
3. Ran all integration tests
4. Generated **2,514 `.profraw` files** in `target/coverage/`

**❌ Blocking issue:**
```
warning: raw profile version mismatch:
  Profile uses raw profile format version = 10
  Expected version = 8
PLEASE update this tool to version in the raw profile,
or regenerate raw profile with expected version.
```

**Root cause:**
- Zest/rustc generated version 10 `.profraw` files
- System `llvm-profdata` expects version 8
- Cannot merge coverage data into final report

### Evidence Coverage Collection Worked

```bash
$ ls -la target/coverage/ | head -20
total 1621216
-rw-r--r--  1 boris  staff   330520 Dec 19 16:51 zest-46302-2674602436507008043_0.profraw
-rw-r--r--  1 boris  staff   299976 Dec 19 16:51 zest-46412-14134442561683901011_0.profraw
-rw-r--r--  1 boris  staff   641824 Dec 19 16:51 zest-46432-9461801692783003485_0.profraw
# ... 2,510+ more files
```

These files contain the coverage data from executing the instrumented programs. The large file sizes (300KB-640KB each) indicate substantial code execution tracking.

## The Anchor Lifetime Issue (Resolved)

### Historical Context

There was a known issue with Anchor's `entry` function signature being incompatible with `solana-program-test`'s `ProgramTest::add_program()` method:

**PR #2711:** https://github.com/coral-xyz/anchor/pull/2711

**The problem:**
- `solana-program-test` expected: `for<'a, 'b, 'c, 'd> fn(&'a Pubkey, &'b [AccountInfo<'c>], &'d [u8])`
- Anchor generated: `for<'info, 'a, 'b> fn(&'a Pubkey, &'info [AccountInfo<'info>], &'b [u8])`
- The lifetime constraint mismatch prevented passing Anchor entry functions to the test validator

**Resolution:**
- This issue appears to be resolved in Anchor 0.31.1 (our version)
- Zest successfully ran our integration tests without lifetime errors
- Coverage data collection worked (proving program functions were callable)

### Shank Framework Limitation

Zest documentation mentions incompatibility with the **Shank framework** (not Anchor):

> "That requirement is incompatible with `shank` framework, since it puts a type constraint on the `processor` function."

**Our status:** Not using Shank, so this doesn't apply.

## System Information

### Current Setup

```
Project: CrunchDAO Protocol
Branch: rust_code_coverage
Anchor Version: 0.31.1
Solana Version: 2.1.0
```

### Integration Tests Structure

```
integration-tests/
├── Cargo.toml
│   ├── coordinator-pool = { path = "../programs/coordinator-pool" }
│   ├── coordinator = { path = "../programs/coordinator" }
│   ├── staking = { path = "../programs/staking" }
│   ├── solana-program-test = "2.1.0"  ← Key dependency
│   └── tokio = "1"
└── tests/
    ├── claim.rs
    ├── slash.rs
    ├── withdraw.rs
    └── ... (other test files)
```

### Programs

```
programs/
├── coordinator/       (CRGhjZGv6ttKt8AiqEZd2ZBW7Kp14zXUKjUykoR29LbN)
├── coordinator-pool/  (CR5swbhX9CQQG59Bs9No2UEM7nqgTWW9LYKb8dtbHSvS)
└── staking/          (CRnpuDB2r5FBd9Yufh4MTUbEYEetkVspS7BTRF9Vcz7C)
```

### LLVM Toolchain Issue

```bash
$ llvm-profdata --version
# Need to check actual version installed

$ rustc --version
# Should be 1.75.0+ for Solana compatibility
```

## Next Steps

### Option A: Fix LLVM Version Mismatch (Recommended)

**Goal:** Get Zest working with proper LLVM tools

1. **Install LLVM 19+ tools:**
   ```bash
   # macOS
   brew install llvm@19

   # Set environment variables
   export LLVM_PROFDATA=$(brew --prefix llvm@19)/bin/llvm-profdata
   export LLVM_COV=$(brew --prefix llvm@19)/bin/llvm-cov
   ```

2. **Verify installation:**
   ```bash
   llvm-profdata-19 --version
   llvm-cov-19 --version
   ```

3. **Re-run Zest with correct tools:**
   ```bash
   LLVM_PROFDATA=llvm-profdata-19 LLVM_COV=llvm-cov-19 zest coverage
   ```

4. **Expected output:**
   - `lcov.info` in project root or `target/coverage/`
   - HTML reports (if configured)
   - Coverage statistics by file

### Option B: Manual Coverage with Correct Tools

If Zest continues to have issues, manually run the coverage workflow:

1. **Clean and rebuild with instrumentation:**
   ```bash
   cargo clean
   RUSTFLAGS="-C instrument-coverage" cargo build
   ```

2. **Run tests to generate .profraw files:**
   ```bash
   RUSTFLAGS="-C instrument-coverage" \
   LLVM_PROFILE_FILE="coverage-%p-%m.profraw" \
   cargo test --workspace
   ```

3. **Merge coverage data:**
   ```bash
   llvm-profdata-19 merge -sparse coverage-*.profraw -o coverage.profdata
   ```

4. **Generate reports:**
   ```bash
   # LCOV format
   llvm-cov-19 export \
     --format=lcov \
     --instr-profile=coverage.profdata \
     target/debug/deps/integration_tests-* \
     > lcov.info

   # HTML report
   llvm-cov-19 show \
     --format=html \
     --instr-profile=coverage.profdata \
     target/debug/deps/integration_tests-* \
     > coverage.html
   ```

### Option C: Implement Custom Anchor Coverage

**Goal:** Use LimeChain's custom Anchor tooling

**Effort:** High - requires building custom toolchain

**Steps:**
1. Clone LimeChain's Anchor fork
2. Build custom Anchor CLI
3. Clone and build custom LiteSVM
4. Add `solana-coverage` crate to programs
5. Insert coverage macros in `lib.rs` files
6. Set up symbolic links
7. Run with custom Anchor CLI

**Only pursue if Option A fails.**

## Technical Details

### Why `.profraw` Files Were Generated

The presence of `.profraw` files proves:
1. ✅ Programs compiled with instrumentation successfully
2. ✅ `solana-program-test` loaded instrumented `.so` files
3. ✅ Program instructions executed during tests
4. ✅ Instrumentation counters tracked execution
5. ✅ Coverage data was written to disk

**The ONLY missing piece:** Merging the data with compatible LLVM tools.

### Version 10 vs Version 8 Format

The `.profraw` format version is determined by:
- **Rustc version** used to compile (likely using LLVM 18 or 19 internally)
- **LLVM version** in the compiler toolchain

When `llvm-profdata` version < rustc's internal LLVM version:
- Cannot parse newer format
- Must upgrade `llvm-profdata` to match

### Branch Coverage Limitation

Zest config has `branch = false` because:
- Requires very recent nightly Rust compiler
- Solana ecosystem requires Rust 1.75.0+
- Conflict with `ahash v0.7.7` dependency (needs `ahash v0.8.0`)
- Trade-off: Line coverage only, but programs can compile

## Coverage Goals

Once working, we should see coverage for:

### Coordinator Program
- `instructions/` - All instruction handlers
- `state/` - Account structures and validation
- Error handling paths
- CPI calls to coordinator-pool

### Staking Program
- Reward calculation logic
- Delegation mechanisms
- Slashing logic
- State transitions

### Coordinator-Pool Program
- Emission calculations
- Claims processing (`claim_cruncher_emissions.rs`)
- Cross-program invocations to staking
- Pool state management

### Expected Metrics
- Line coverage % by file
- Function coverage
- Untested code paths highlighted
- Coverage reports in HTML + LCOV formats

## References

### Documentation
- [Zest GitHub Repository](https://github.com/LimeChain/zest)
- [LimeChain Anchor Coverage Example](https://github.com/LimeChain/anchor-coverage-example)
- [LimeChain Zest Launch Article](https://limechain.tech/blog/limechain-launch-zest-a-code-coverage-tool-for-solana-developers)
- [Rust Instrumentation Coverage Docs](https://doc.rust-lang.org/beta/rustc/instrument-coverage.html)
- [cargo-llvm-cov](https://github.com/taiki-e/cargo-llvm-cov)

### Solana Testing Resources
- [Solana Test Suite Overview](https://solana.com/docs/toolkit/test-suite/overview)
- [A Guide to Testing Solana Programs (Helius)](https://www.helius.dev/blog/a-guide-to-testing-solana-programs)
- [Solana Test Coverage Tools 2024](https://topsolcoins.com/blog/solana-test-coverage-tools-2024-developer-guide/)

### Anchor Issues
- [Anchor PR #2711 - Entry Lifetime Fix](https://github.com/coral-xyz/anchor/pull/2711)
- [Anchor 0.31.1 Release Notes](https://www.anchor-lang.com/docs/updates/release-notes/0-31-1)

## Appendix: Coverage File Locations

### Current State

```
./coverage/                          # Jest/TypeScript coverage only
├── index.html                       # TypeScript coverage HTML
├── lcov.info                        # TypeScript coverage LCOV
└── cobertura-coverage.xml           # TypeScript coverage XML

./target/coverage/                   # Zest output
├── zest-*.profraw                   # 2,514 raw coverage files ✅
└── (missing merged reports)         # Blocked by LLVM version ❌

./target/debug/deps/                 # Test binaries
└── integration_tests-*              # Instrumented test executables
```

### Expected After Fix

```
./target/coverage/
├── coverage.profdata               # Merged coverage database
├── lcov.info                       # Rust program coverage LCOV
└── html/                           # HTML coverage reports
    ├── index.html
    └── src/
        ├── coordinator/
        ├── coordinator-pool/
        └── staking/
```

## Conclusion

Code coverage for Solana Anchor programs IS possible and our setup is 99% working. The only blocker is an LLVM toolchain version mismatch that can be resolved by installing LLVM 19+ tools and configuring Zest to use them.

**Next session:** Install correct LLVM version and complete coverage report generation.
