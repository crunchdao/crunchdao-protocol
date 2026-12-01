# @crunchdao/sdk

## 9.1.1

### Patch Changes

- [`1975b51`](https://github.com/crunchdao/crunchdao-protocol/commit/1975b512b688052e7e91f4c65327249c88711ee0) Thanks [@Caceresenzo](https://github.com/Caceresenzo)! - fix(sdk): link the Squads proposals by the address of their account, the Squads app no longer finds them by number

## 9.1.0

### Minor Changes

- [`97e50af`](https://github.com/crunchdao/crunchdao-protocol/commit/97e50af6efd610dbfc525f673baa0e5b317c3453) Thanks [@Caceresenzo](https://github.com/Caceresenzo)! - feat(sdk): report the progress of `proposeBatch` before each signature, and retry its RPC errors

- [#402](https://github.com/crunchdao/crunchdao-protocol/pull/402) [`4bab05d`](https://github.com/crunchdao/crunchdao-protocol/commit/4bab05d527cc9923676aa49f84e8b5660916ade8) Thanks [@Caceresenzo](https://github.com/Caceresenzo)! - feat(coordinator): add rescue-funds instruction when tokens accidentally got transfered to the ada address instead of the reward vault

### Patch Changes

- Updated dependencies [[`4bab05d`](https://github.com/crunchdao/crunchdao-protocol/commit/4bab05d527cc9923676aa49f84e8b5660916ade8)]:
  - @crunchdao/programs@12.1.0

## 9.0.1

### Patch Changes

- [#392](https://github.com/crunchdao/crunchdao-protocol/pull/392) [`268fd1c`](https://github.com/crunchdao/crunchdao-protocol/commit/268fd1cfcfc8815289d7747a150af2826448dbb1) Thanks [@borisnieuwenhuis](https://github.com/borisnieuwenhuis)! - Fixed sweep to use the correct seed for reward vault, refactored to pdas.ts to reuse the seed

## 9.0.0

### Major Changes

- [#389](https://github.com/crunchdao/crunchdao-protocol/pull/389) [`ec296fa`](https://github.com/crunchdao/crunchdao-protocol/commit/ec296fa51402f671486ad7ee652d9e6407d9edd3) Thanks [@borisnieuwenhuis](https://github.com/borisnieuwenhuis)! - Coordinator 2.0.0 mainnet deploy

## 8.5.1

### Patch Changes

- Updated dependencies [[`192c3ef`](https://github.com/crunchdao/crunchdao-protocol/commit/192c3eff077349221f994f537d9f623702400ca3)]:
  - @crunchdao/programs@12.0.0

## 8.5.0

### Minor Changes

- [#385](https://github.com/crunchdao/crunchdao-protocol/pull/385) [`f61c55c`](https://github.com/crunchdao/crunchdao-protocol/commit/f61c55c63d35cb8f817f7aed43d456e6e3c7408f) Thanks [@borisnieuwenhuis](https://github.com/borisnieuwenhuis)! - Added SetCoordinatorCertificate instructions cli

### Patch Changes

- Updated dependencies [[`f61c55c`](https://github.com/crunchdao/crunchdao-protocol/commit/f61c55c63d35cb8f817f7aed43d456e6e3c7408f)]:
  - @crunchdao/programs@11.1.0

## 8.4.0

### Minor Changes

- [#375](https://github.com/crunchdao/crunchdao-protocol/pull/375) [`ea41267`](https://github.com/crunchdao/crunchdao-protocol/commit/ea4126782a8b80821059e5b7bdea8b13092e20f3) Thanks [@borisnieuwenhuis](https://github.com/borisnieuwenhuis)! - Added multisig support to staking client

## 8.3.5

### Patch Changes

- Updated dependencies [[`66fa1dd`](https://github.com/crunchdao/crunchdao-protocol/commit/66fa1dd3245798e0a23a7c24ca34296827fa078b)]:
  - @crunchdao/programs@11.0.0

## 8.3.4

### Patch Changes

- Updated dependencies [[`0fd5d8c`](https://github.com/crunchdao/crunchdao-protocol/commit/0fd5d8c6ca081def93aa981627531f25cf8f8a40)]:
  - @crunchdao/programs@10.0.0

## 8.3.3

### Patch Changes

- [#333](https://github.com/crunchdao/crunchdao-protocol/pull/333) [`143673b`](https://github.com/crunchdao/crunchdao-protocol/commit/143673be753f73c8a2d25fe0c9f96cecc5b6e892) Thanks [@borisnieuwenhuis](https://github.com/borisnieuwenhuis)! - Added migration instruction and admin command for hotkeys

- [#333](https://github.com/crunchdao/crunchdao-protocol/pull/333) [`143673b`](https://github.com/crunchdao/crunchdao-protocol/commit/143673be753f73c8a2d25fe0c9f96cecc5b6e892) Thanks [@borisnieuwenhuis](https://github.com/borisnieuwenhuis)! - Create hotkey on cruncher register

- Updated dependencies [[`143673b`](https://github.com/crunchdao/crunchdao-protocol/commit/143673be753f73c8a2d25fe0c9f96cecc5b6e892), [`143673b`](https://github.com/crunchdao/crunchdao-protocol/commit/143673be753f73c8a2d25fe0c9f96cecc5b6e892)]:
  - @crunchdao/programs@9.1.1

## 8.3.2

### Patch Changes

- [#328](https://github.com/crunchdao/crunchdao-protocol/pull/328) [`10280d3`](https://github.com/crunchdao/crunchdao-protocol/commit/10280d359d5223176a39dbe971076ae3da9c7056) Thanks [@borisnieuwenhuis](https://github.com/borisnieuwenhuis)! - Generate new random hotkey value from keypair. unique is just a counterl

## 8.3.1

### Patch Changes

- [#325](https://github.com/crunchdao/crunchdao-protocol/pull/325) [`5ce1f47`](https://github.com/crunchdao/crunchdao-protocol/commit/5ce1f4787e6676ab8fea96acf02c9ae1101ee603) Thanks [@borisnieuwenhuis](https://github.com/borisnieuwenhuis)! - Added smp hotkey client libraries

- Updated dependencies [[`5ce1f47`](https://github.com/crunchdao/crunchdao-protocol/commit/5ce1f4787e6676ab8fea96acf02c9ae1101ee603), [`d982465`](https://github.com/crunchdao/crunchdao-protocol/commit/d9824659b5ea71394f5484319fc089f42d5190bf)]:
  - @crunchdao/programs@9.1.0

## 8.3.0

### Minor Changes

- [#299](https://github.com/crunchdao/crunchdao-protocol/pull/299) [`ba0f25f`](https://github.com/crunchdao/crunchdao-protocol/commit/ba0f25ff34764e6f09a31bc041181e40104a726f) Thanks [@borisnieuwenhuis](https://github.com/borisnieuwenhuis)! - Coordinator pool emissions

### Patch Changes

- [#296](https://github.com/crunchdao/crunchdao-protocol/pull/296) [`1dcd517`](https://github.com/crunchdao/crunchdao-protocol/commit/1dcd517c4a58df78e3f6037e6add68ea11062d1f) Thanks [@borisnieuwenhuis](https://github.com/borisnieuwenhuis)! - Added getAmountsGroupedByState and make sdk cooldown aware

- Updated dependencies [[`ba0f25f`](https://github.com/crunchdao/crunchdao-protocol/commit/ba0f25ff34764e6f09a31bc041181e40104a726f)]:
  - @crunchdao/programs@9.0.0

## 8.2.0

### Minor Changes

- [#278](https://github.com/crunchdao/crunchdao-protocol/pull/278) [`b6cafa1`](https://github.com/crunchdao/crunchdao-protocol/commit/b6cafa16abf472c0b29d50f46944d1898e33267f) Thanks [@borisnieuwenhuis](https://github.com/borisnieuwenhuis)! - before transferring the claim verify that USDC ATA exists if not create

## 8.1.2

### Patch Changes

- [#274](https://github.com/crunchdao/crunchdao-protocol/pull/274) [`cccd6c6`](https://github.com/crunchdao/crunchdao-protocol/commit/cccd6c65079057bc34580797bea0ad228c54245f) Thanks [@borisnieuwenhuis](https://github.com/borisnieuwenhuis)! - Added getApyForCoordinator in staking client

## 8.1.1

### Patch Changes

- [#272](https://github.com/crunchdao/crunchdao-protocol/pull/272) [`b4f3986`](https://github.com/crunchdao/crunchdao-protocol/commit/b4f398608568a6ca1efee5743278ca02fc45b129) Thanks [@borisnieuwenhuis](https://github.com/borisnieuwenhuis)! - Added calculateCrunchApy

## 8.1.0

### Minor Changes

- [#262](https://github.com/crunchdao/crunchdao-protocol/pull/262) [`2ce88fe`](https://github.com/crunchdao/crunchdao-protocol/commit/2ce88fe6950dc2fbd4c0ee0824009d016f3a5bc9) Thanks [@Hunscuzzy](https://github.com/Hunscuzzy)! - Add getTopStakersForCoordinator method in staking client

## 8.0.1

### Patch Changes

- Updated dependencies [[`2305eea`](https://github.com/crunchdao/crunchdao-protocol/commit/2305eeaf813c37823eb34d7c6caa20e28dd04b2b)]:
  - @crunchdao/programs@8.0.0

## 8.0.0

### Major Changes

- [#210](https://github.com/crunchdao/crunchdao-protocol/pull/210) [`8361647`](https://github.com/crunchdao/crunchdao-protocol/commit/8361647dd3dafe605a05a41c876f31613cd46c7d) Thanks [@borisnieuwenhuis](https://github.com/borisnieuwenhuis)! - Moved getUserStakingAmountPerCoordinator from stakingService to stakingClient

## 7.0.1

### Patch Changes

- [#252](https://github.com/crunchdao/crunchdao-protocol/pull/252) [`60108fe`](https://github.com/crunchdao/crunchdao-protocol/commit/60108fe5ea6d1c76fa54d9eb0022d2d7cd5d8faf) Thanks [@borisnieuwenhuis](https://github.com/borisnieuwenhuis)! - bring back coordinator_stake_accounts in idl

- Updated dependencies [[`60108fe`](https://github.com/crunchdao/crunchdao-protocol/commit/60108fe5ea6d1c76fa54d9eb0022d2d7cd5d8faf)]:
  - @crunchdao/programs@7.0.1

## 7.0.0

### Major Changes

- [#225](https://github.com/crunchdao/crunchdao-protocol/pull/225) [`7bb5ba0`](https://github.com/crunchdao/crunchdao-protocol/commit/7bb5ba03f562320628717ff45c2f2d3ab55e4082) Thanks [@borisnieuwenhuis](https://github.com/borisnieuwenhuis)! - Cleanup unnecessary instructions

### Patch Changes

- Updated dependencies [[`7bb5ba0`](https://github.com/crunchdao/crunchdao-protocol/commit/7bb5ba03f562320628717ff45c2f2d3ab55e4082)]:
  - @crunchdao/programs@7.0.0

## 6.1.1

### Patch Changes

- [#248](https://github.com/crunchdao/crunchdao-protocol/pull/248) [`535b6f6`](https://github.com/crunchdao/crunchdao-protocol/commit/535b6f6473842e31b73f05d3c91ccde83356fd0e) Thanks [@borisnieuwenhuis](https://github.com/borisnieuwenhuis)! - Added get-cruncher coordinator command

## 6.1.0

### Minor Changes

- [#245](https://github.com/crunchdao/crunchdao-protocol/pull/245) [`b461e9f`](https://github.com/crunchdao/crunchdao-protocol/commit/b461e9f92be9da22e724a70aa3f28f4537a15164) Thanks [@borisnieuwenhuis](https://github.com/borisnieuwenhuis)! - Updated rewards simulation to compile a legacy TransactionMessage

## 6.0.0

### Major Changes

- [#238](https://github.com/crunchdao/crunchdao-protocol/pull/238) [`3012761`](https://github.com/crunchdao/crunchdao-protocol/commit/301276164d92304cc001349aeadd64e94bcb348d) Thanks [@borisnieuwenhuis](https://github.com/borisnieuwenhuis)! - Move to cruncher_index reading from claimrecord in stead of crunch.crunchers

### Patch Changes

- Updated dependencies [[`3012761`](https://github.com/crunchdao/crunchdao-protocol/commit/301276164d92304cc001349aeadd64e94bcb348d)]:
  - @crunchdao/programs@6.0.0

## 5.0.1

### Patch Changes

- [`a30f677`](https://github.com/crunchdao/crunchdao-protocol/commit/a30f677a856f7ea89715e292e3731dd8adb28414) Thanks [@borisnieuwenhuis](https://github.com/borisnieuwenhuis)! - Bump

- Updated dependencies [[`a30f677`](https://github.com/crunchdao/crunchdao-protocol/commit/a30f677a856f7ea89715e292e3731dd8adb28414)]:
  - @crunchdao/programs@5.0.1

## 5.0.0

### Major Changes

- [#233](https://github.com/crunchdao/crunchdao-protocol/pull/233) [`7b24418`](https://github.com/crunchdao/crunchdao-protocol/commit/7b24418dcf3cbdb4661d246cdc61c531272d79bb) Thanks [@borisnieuwenhuis](https://github.com/borisnieuwenhuis)! - New program IDL release with purge_unused_crunchers instruction

### Patch Changes

- Updated dependencies [[`7b24418`](https://github.com/crunchdao/crunchdao-protocol/commit/7b24418dcf3cbdb4661d246cdc61c531272d79bb)]:
  - @crunchdao/programs@5.0.0

## 4.0.4

### Patch Changes

- Updated dependencies [[`87fdfef`](https://github.com/crunchdao/crunchdao-protocol/commit/87fdfef2091695c0bc36046ffbea5a60fecdd66a)]:
  - @crunchdao/programs@4.0.0

## 4.0.3

### Patch Changes

- [#221](https://github.com/crunchdao/crunchdao-protocol/pull/221) [`b7cb4a2`](https://github.com/crunchdao/crunchdao-protocol/commit/b7cb4a294447c57f2ab3c41c5647a3979c620f19) Thanks [@borisnieuwenhuis](https://github.com/borisnieuwenhuis)! - return token account and not address from staking client getUserCrnchATA

## 4.0.2

### Patch Changes

- [#218](https://github.com/crunchdao/crunchdao-protocol/pull/218) [`a4038c1`](https://github.com/crunchdao/crunchdao-protocol/commit/a4038c1d55cf655f89f5bf8061b05bea3e16dde5) Thanks [@borisnieuwenhuis](https://github.com/borisnieuwenhuis)! - Use correct bigint type for amount values

- Updated dependencies [[`a4038c1`](https://github.com/crunchdao/crunchdao-protocol/commit/a4038c1d55cf655f89f5bf8061b05bea3e16dde5)]:
  - @crunchdao/programs@3.0.2

## 4.0.1

### Patch Changes

- [#216](https://github.com/crunchdao/crunchdao-protocol/pull/216) [`f71bde1`](https://github.com/crunchdao/crunchdao-protocol/commit/f71bde14c0e8e0c088a580a145820084d23d011d) Thanks [@borisnieuwenhuis](https://github.com/borisnieuwenhuis)! - Made attributes private and provide staking-clients methods

## 4.0.0

### Major Changes

- [#214](https://github.com/crunchdao/crunchdao-protocol/pull/214) [`175d4d2`](https://github.com/crunchdao/crunchdao-protocol/commit/175d4d23e38ad7559f3ea158169e96ec746eac5e) Thanks [@borisnieuwenhuis](https://github.com/borisnieuwenhuis)! - Made attributes private and provide staking-clients methods

## 3.1.2

### Patch Changes

- [#212](https://github.com/crunchdao/crunchdao-protocol/pull/212) [`06a04bd`](https://github.com/crunchdao/crunchdao-protocol/commit/06a04bdbad0a81f5843b2e7a23f5f9cddcc57192) Thanks [@borisnieuwenhuis](https://github.com/borisnieuwenhuis)! - Bring back Unlocking Start

- [#212](https://github.com/crunchdao/crunchdao-protocol/pull/212) [`06a04bd`](https://github.com/crunchdao/crunchdao-protocol/commit/06a04bdbad0a81f5843b2e7a23f5f9cddcc57192) Thanks [@borisnieuwenhuis](https://github.com/borisnieuwenhuis)! - Added stakeToCoordinator to staking client

- Updated dependencies [[`06a04bd`](https://github.com/crunchdao/crunchdao-protocol/commit/06a04bdbad0a81f5843b2e7a23f5f9cddcc57192)]:
  - @crunchdao/programs@3.0.1

## 3.1.1

### Patch Changes

- [#208](https://github.com/crunchdao/crunchdao-protocol/pull/208) [`684959d`](https://github.com/crunchdao/crunchdao-protocol/commit/684959df40808ffd272820186bbd531c74fe768c) Thanks [@borisnieuwenhuis](https://github.com/borisnieuwenhuis)! - Added claimRewards to staking client

## 3.1.0

### Minor Changes

- [#204](https://github.com/crunchdao/crunchdao-protocol/pull/204) [`31a5b91`](https://github.com/crunchdao/crunchdao-protocol/commit/31a5b91d7c1131ba4871070e15fd7722c6d1f4ee) Thanks [@borisnieuwenhuis](https://github.com/borisnieuwenhuis)! - Refactor unstakeFromCoordinator so it does not take posistrion state anymore but figure it out itself

### Patch Changes

- [#206](https://github.com/crunchdao/crunchdao-protocol/pull/206) [`7c2a142`](https://github.com/crunchdao/crunchdao-protocol/commit/7c2a1422fcbe1a70f62a0346d778809ae1e4ab4b) Thanks [@borisnieuwenhuis](https://github.com/borisnieuwenhuis)! - Moved crunch formatting to sdk package

- [#205](https://github.com/crunchdao/crunchdao-protocol/pull/205) [`18357d5`](https://github.com/crunchdao/crunchdao-protocol/commit/18357d53fef42794aed661a97c908b17ff47e526) Thanks [@borisnieuwenhuis](https://github.com/borisnieuwenhuis)! - New mint for CRNCH with 6 decimals on devnet

- [#205](https://github.com/crunchdao/crunchdao-protocol/pull/205) [`18357d5`](https://github.com/crunchdao/crunchdao-protocol/commit/18357d53fef42794aed661a97c908b17ff47e526) Thanks [@borisnieuwenhuis](https://github.com/borisnieuwenhuis)! - Added UpdateStakingConfigCommand admin-cli command

- Updated dependencies [[`971c5e8`](https://github.com/crunchdao/crunchdao-protocol/commit/971c5e83b86ee6556428983cf5a0bc79b6426add)]:
  - @crunchdao/programs@3.0.0

## 3.0.0

### Major Changes

- [#193](https://github.com/crunchdao/crunchdao-protocol/pull/193) [`d39a7f9`](https://github.com/crunchdao/crunchdao-protocol/commit/d39a7f9b98cb50784727de4cf6670a94d573293e) Thanks [@borisnieuwenhuis](https://github.com/borisnieuwenhuis)! - Introduced StakingClient, this is the class clients should use to access staking functionality.
  First phase moved depositAmount and withdrawAmount to StakingClient
  Added getClaimableRewards

  Also a lot of internal changes and refactorings, eg. introducing pdas.ts for all pda calculation

## 2.0.5

### Patch Changes

- [#187](https://github.com/crunchdao/crunchdao-protocol/pull/187) [`13239bf`](https://github.com/crunchdao/crunchdao-protocol/commit/13239bf28e974c01e3e91b530b01515379e1426d) Thanks [@borisnieuwenhuis](https://github.com/borisnieuwenhuis)! - Added season managment admin cli commands

## 2.0.4

### Patch Changes

- [#182](https://github.com/crunchdao/crunchdao-protocol/pull/182) [`8f220cc`](https://github.com/crunchdao/crunchdao-protocol/commit/8f220cc4fb3a7b4b3c9a17468ba973f5358a8f10) Thanks [@borisnieuwenhuis](https://github.com/borisnieuwenhuis)! - Use bigint as external values, also added unstakeFromCoordinator

- [#183](https://github.com/crunchdao/crunchdao-protocol/pull/183) [`b4ca7be`](https://github.com/crunchdao/crunchdao-protocol/commit/b4ca7be83eef2307a486e08c78d9c84698197f23) Thanks [@Hunscuzzy](https://github.com/Hunscuzzy)! - Add claimAll method in coordinator pool

## 2.0.3

### Patch Changes

- [#176](https://github.com/crunchdao/crunchdao-protocol/pull/176) [`dfa9125`](https://github.com/crunchdao/crunchdao-protocol/commit/dfa9125a6a857c5d03d405aaca9978caaad45730) Thanks [@borisnieuwenhuis](https://github.com/borisnieuwenhuis)! - Added createRewardCustodyAccount, getRewardCustodyAddress and claim to coordinator-pool service
  Added admin commands to manage the reward custody
- Updated dependencies [[`dfa9125`](https://github.com/crunchdao/crunchdao-protocol/commit/dfa9125a6a857c5d03d405aaca9978caaad45730)]:
  - @crunchdao/programs@2.0.2

## 2.0.2

### Patch Changes

- [#179](https://github.com/crunchdao/crunchdao-protocol/pull/179) [`43e1007`](https://github.com/crunchdao/crunchdao-protocol/commit/43e1007baa887f3e5d3aee9a4a7c65f1f8e7f53c) Thanks [@Hunscuzzy](https://github.com/Hunscuzzy)! - Add getAvailableAmountToStake

## 2.0.1

### Patch Changes

- [#177](https://github.com/crunchdao/crunchdao-protocol/pull/177) [`b5c5b5b`](https://github.com/crunchdao/crunchdao-protocol/commit/b5c5b5bf05475858b0718dd4e4258e1126a8b636) Thanks [@Hunscuzzy](https://github.com/Hunscuzzy)! - Unlink SDK & programs packages

- Updated dependencies [[`b5c5b5b`](https://github.com/crunchdao/crunchdao-protocol/commit/b5c5b5bf05475858b0718dd4e4258e1126a8b636)]:
  - @crunchdao/programs@2.0.1

## 2.0.0

### Major Changes

- [#172](https://github.com/crunchdao/crunchdao-protocol/pull/172) [`669a025`](https://github.com/crunchdao/crunchdao-protocol/commit/669a025d4c66e9f287b94d7dbdcb380d183aaea8) Thanks [@borisnieuwenhuis](https://github.com/borisnieuwenhuis)! - Removed deprecated StakingPool and the related instructions

### Patch Changes

- Updated dependencies [[`669a025`](https://github.com/crunchdao/crunchdao-protocol/commit/669a025d4c66e9f287b94d7dbdcb380d183aaea8)]:
  - @crunchdao/programs@2.0.0

## 1.6.3

### Patch Changes

- [#168](https://github.com/crunchdao/crunchdao-protocol/pull/168) [`ccb7bec`](https://github.com/crunchdao/crunchdao-protocol/commit/ccb7beccc27e7f3e293d568e4cfd1e0f5a1f129c) Thanks [@borisnieuwenhuis](https://github.com/borisnieuwenhuis)! - added getCoordinatorPoolDataProxy to the CoordinatorPoolService

## 1.6.2

### Patch Changes

- [#165](https://github.com/crunchdao/crunchdao-protocol/pull/165) [`bda4974`](https://github.com/crunchdao/crunchdao-protocol/commit/bda4974768fccb0171f96cb006dc1d3efaecbc1e) Thanks [@borisnieuwenhuis](https://github.com/borisnieuwenhuis)! - Make the TokenAccountNotFoundError catching more robust

## 1.6.1

### Patch Changes

- [#159](https://github.com/crunchdao/crunchdao-protocol/pull/159) [`51fee53`](https://github.com/crunchdao/crunchdao-protocol/commit/51fee53537ce6201a6c30f44d37aa20001f61127) Thanks [@borisnieuwenhuis](https://github.com/borisnieuwenhuis)! - Proxied all addModel and updateModel calls to addOrUpdateModel

- [#163](https://github.com/crunchdao/crunchdao-protocol/pull/163) [`320b4e7`](https://github.com/crunchdao/crunchdao-protocol/commit/320b4e77ea3ccf95447e0c4409678fc569067da8) Thanks [@borisnieuwenhuis](https://github.com/borisnieuwenhuis)! - Compute a coordinator’s self and delegated stake
  Add aggregation method returning the user’s staked amount per coordinator

## 1.6.0

### Minor Changes

- [#155](https://github.com/crunchdao/crunchdao-protocol/pull/155) [`1a1f9de`](https://github.com/crunchdao/crunchdao-protocol/commit/1a1f9dec7751d8d084ff6d1e46747152e058b0fc) Thanks [@Hunscuzzy](https://github.com/Hunscuzzy)! - Replace all the crunchName to use the crunchAdress in cruncher service

### Patch Changes

- [#155](https://github.com/crunchdao/crunchdao-protocol/pull/155) [`1a1f9de`](https://github.com/crunchdao/crunchdao-protocol/commit/1a1f9dec7751d8d084ff6d1e46747152e058b0fc) Thanks [@Hunscuzzy](https://github.com/Hunscuzzy)! - Update programs package

- Updated dependencies [[`1a1f9de`](https://github.com/crunchdao/crunchdao-protocol/commit/1a1f9dec7751d8d084ff6d1e46747152e058b0fc)]:
  - @crunchdao/programs@1.6.0

## 1.5.1

### Patch Changes

- [#147](https://github.com/crunchdao/crunchdao-protocol/pull/147) [`e280160`](https://github.com/crunchdao/crunchdao-protocol/commit/e28016062a2631560bbd1ce82c709f76556d39cd) Thanks [@Hunscuzzy](https://github.com/Hunscuzzy)! - Add delegate & undelegate methods

## 1.5.0

### Minor Changes

- [#150](https://github.com/crunchdao/crunchdao-protocol/pull/150) [`ba0826e`](https://github.com/crunchdao/crunchdao-protocol/commit/ba0826e8f2bcd3a5833593eb6a4b5d029fff571f) Thanks [@borisnieuwenhuis](https://github.com/borisnieuwenhuis)! - addOrUpdateModel method using modelData object

### Patch Changes

- Updated dependencies [[`ba0826e`](https://github.com/crunchdao/crunchdao-protocol/commit/ba0826e8f2bcd3a5833593eb6a4b5d029fff571f)]:
  - @crunchdao/programs@1.5.0

## 1.3.0

### Minor Changes

- [#141](https://github.com/crunchdao/crunchdao-protocol/pull/141) [`b2f5ead`](https://github.com/crunchdao/crunchdao-protocol/commit/b2f5ead84afff105804c794977c14e21c1a8e665) Thanks [@Hunscuzzy](https://github.com/Hunscuzzy)! - Remove bigint-buffer

## 1.2.2

### Patch Changes

- [#138](https://github.com/crunchdao/crunchdao-protocol/pull/138) [`fd3e448`](https://github.com/crunchdao/crunchdao-protocol/commit/fd3e448bba91986117bcbc0992714ac7aab3b94b) Thanks [@Hunscuzzy](https://github.com/Hunscuzzy)! - Update package.json description

## 1.2.1

### Patch Changes

- upgraded crunchdao programs dependency

## 1.2.0

### Minor Changes

- Staking config seed changed in the staking program IDL

## 1.1.0

### Minor Changes

- 905da95: renamed stakeAmount to depositAmount

## 1.0.5

### Patch Changes

- Create 2 dist for browser and node environments

## 1.0.4

### Patch Changes

- Fix the dynamic usage of require

## 1.0.3

### Patch Changes

- f2be9e1: externalize bigint-buffer to fix native bindings issues

## 1.0.1

### Patch Changes

- Rename crunch-client into sdk
- Updated dependencies
  - @crunchdao/programs@1.1.1

## 2.0.0

### Major Changes

- 4063793: Add Turborepo to manage mono repository & publish shared-cli & pograms

### Patch Changes

- Updated dependencies [4063793]
  - @crunchdao/programs@2.0.0

## 1.1.0

### Minor Changes

- 3cd66b2: Fix the waitForConfirmation util in order to improve the polling
- Packages refactoring and repository cleanning

### Patch Changes

- Updated dependencies
  - @crunchdao/programs@1.1.0

# @crunchdao/crunchdao

## 1.0.1

### Patch Changes

- 7e9e280: touch to release

## 1.0.0

### Major Changes

- c5f649b: Release crunch client package with the programId CRGhjZGv6ttKt8AiqEZd2ZBW7Kp14zXUKjUykoR29LbN for mainnet

## 0.10.0

### Minor Changes

- f33474f: Upgrade to coordinator program id CR663njpPNg8FN4G3ouqw5Sj3Kg3JV5UpCdSiaXVJwDi

### Patch Changes

- cb24d39: Added claimNextCheckpoint methond in cruncher service.
  Can be used by the FE to report on progress to the user, when claiming checkpoints.
- e335479: Add prizeAmount in claimProgress callback in claimNextCheckpoint

## 0.9.8

### Patch Changes

- return prizeAmount from claimNextCheckpoint

## 0.9.7

### Patch Changes

- read recent blockhash with finalized commitment

## 0.9.6

### Patch Changes

- # rereleas without fully claimed prizes where a bool field was added onchain to CheckpointPrize

## 0.9.5

### Patch Changes

- b0e7af3: Added claimNextCheckpoint methond in cruncher service.
  Can be used by the FE to report on progress to the user, when claiming checkpoints.

## 0.9.4

### Patch Changes

- b2d60d5: export programId from coordinator program

## 0.9.3

### Patch Changes

- 6ad5c89: return currency info in claimablecheckpoint
- bdc3766: Add method that claim all open checkpoints over all crunches the cruncher is registered for

## 0.9.2

### Patch Changes

- 80e8af0: Export coordinator type from crunchdao package

## 0.9.1

### Patch Changes

- 734758f: Use program id CRodwzSkAtuFaMt7axw9QW3Umb6RtXf7X73fqHBFYW8b

## 0.9.0

### Minor Changes

- 63a658e: Switch from crunchAddress to crunchName in crunch.service methods

### Patch Changes

- b75cd21: Use whole amounts in all api calls that take an amount
- 6aa8511: Upgrade anchor to 0.31.0
- ab17c6d: Add commitment argument to fetch account methods
- b75cd21: Renamed withdrawUsdcFromCrunch to drainUsdcFromCrunch

## 0.8.1

### Patch Changes

- e27c785: Renamed CrunchDaoPayer to CrunchFeeRelayerWallet
- e27c785: Added payer account to registerCruncher program call
- e27c785: made useCrunchFeeRelayerWallet work with wallets by bypassing the wallet instructions and use lower level transaction handling

## 0.8.0

### Minor Changes

- d9b2570: Separated the payer from the signer for cruncher instructions, so CrunchDAO can be the payer for the crunchers transactions
  Also the cruncher operations have been split up from the crunch.service to the cruncher.service

### Patch Changes

- a6c1e0c: export createRemoteSigner

## 0.7.1

### Patch Changes

- 8e9af74: Added string length validation everywhere

## 0.7.0

### Minor Changes

- c3fe629: release client library for coordinator CRYU3sMo9LajAkBoyfBNZjQcL1j3pMjyN9vFvfRcBVhH
  added signature to the add_model and update_model functions
  removed leaderboard from the client library
- 588c2d5: Added optional updating of the model hardward type in update_model

### Patch Changes

- 9b165e5: Rebuild after rebase master
- 588c2d5: update versions of vulnerable dependencies
- 9b165e5: Add an export for CrunchAccount

## 0.6.0

### Minor Changes

- release client library for coordinator CRYU3sMo9LajAkBoyfBNZjQcL1j3pMjyN9vFvfRcBVhH
  added signature to the add_model and update_model functions
  removed leaderboard from the client library

### Patch Changes

- Rebuild after rebase master
- Add an export for CrunchAccount

## 0.5.9

### Patch Changes

- Rebuild after rebase master
- Add an export for CrunchAccount

## 0.5.8

### Patch Changes

- Add an export for CrunchAccount

## 0.5.7

### Patch Changes

- Implement addOrUpdateModel method

## 0.5.6

### Patch Changes

- Try remove getCruncherModels
- getCruncherModels working
- Fix the getCruncherModels

## 0.5.5

### Patch Changes

- Try remove getCruncherModels
- Fix the getCruncherModels

## 0.5.4

### Patch Changes

- Fix the getCruncherModels

## 0.5.3

### Patch Changes

- add getcrunchermodels
- Add an export for getRegisteredCruncher
- Add export for errors
- Add getCruncherModels methods

## 0.5.2

### Patch Changes

- add getcrunchermodels
- Add an export for getRegisteredCruncher
- Add export for errors

## 0.5.1

### Patch Changes

- Add an export for getRegisteredCruncher
- Add export for errors

## 0.5.0

### Minor Changes

- Better export of new crunch account service

### Patch Changes

- Add an export for getRegisteredCruncher

## 0.4.0

### Minor Changes

- Better export of new crunch account service
- Add some methods (eg: updateModel)

## 0.3.0

### Minor Changes

- Add some methods (eg: updateModel)

## 0.2.0

### Minor Changes

- Initial release of crunchDAO package with minimal interface for coordinator and staking
