---
"@crunchdao/sdk": minor
---

Refactor unstakeFromCoordinator for clarity and type safety

- Changed processPositions to be a pure function that takes amount and returns remaining
- Removed closure variable mutation for better code clarity
- Changed verbose position logging from info to debug level
- Added proper TypeScript typing for position parameter

This makes it much clearer how WARMUP positions are processed first,
then ACTIVE positions with the remaining amount.
