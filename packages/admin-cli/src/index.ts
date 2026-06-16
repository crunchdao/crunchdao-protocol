#!/usr/bin/env node
import { Command } from "commander";
import { PublicKey } from "@solana/web3.js";
import { CreateConfigCommand } from "./commands/coordinator/create-config";
import { ApproveCommand } from "./commands/approve";
import { SetupMarginAtasCommand } from "./commands/setup-margin-atas";
import { UpdateClaimExpiryCommand } from "./commands/update-claim-expiry";
import packageJson from "../package.json";
import { ShowConfigCommand } from "./commands/show-config";
import { ProposeCoordinatorAuthorityCommand } from "./commands/coordinator/propose-coordinator-authority";
import { AcceptCoordinatorAuthorityCommand } from "./commands/accept-coordinator-authority";
import { UpdateBurnMarginPercentageCommand } from "./commands/update-burn-margin-percentage";
import { UpdateFoundationMarginPercentageCommand } from "./commands/update-foundation-margin-percentage";
import { UpdateFoundationWalletCommand } from "./commands/update-foundation-wallet";
import { UpdateBurnWalletCommand } from "./commands/update-burn-wallet";
import { ListCoordinatorsCommand } from "./commands/coordinator/list-coordinators";
import { ListCrunchesCommand } from "./commands/coordinator/list-crunches";
import { PurgeUnusedCrunchersCommand } from "./commands/coordinator/purge-unused-crunchers";
import { CompactUnusedCrunchersCommand } from "./commands/coordinator/compact-unused-crunchers";
import { ResetCrunchCrunchersCommand } from "./commands/coordinator/reset-crunch-crunchers";
import { InitCrunchRegistrationStateCommand } from "./commands/coordinator/init-crunch-registration-state";
import { ExportCrunchersCommand } from "./commands/coordinator/export-crunchers";
import { ShowClaimRecordCommand } from "./commands/coordinator/show-claim-record";
import { CreateHotkeysForAllCrunchersCommand } from "./commands/coordinator/create-hotkeys-for-all-crunchers";
import { CreateHotkeysForAllCoordinatorsCommand } from "./commands/coordinator/create-hotkeys-for-all-coordinators";
import { SetupCrunchModelsCommand } from "./commands/coordinator/setup-crunch-models";
import { createRealmCommand, getRealmCommand, createGovernanceCommand } from "./commands/realms";
import { addAdminConfigCommands } from "./commands/config/admin-config-commands";

// Coordinator commands
import { CoordinatorUpgradeCommand } from "./commands/coordinator/upgrade";
import { CoordinatorUpgradeIdlCommand } from "./commands/coordinator/upgrade-idl";
import { CoordinatorDeployProgramCommand } from "./commands/coordinator/deploy-program";

// Staking commands
import { StakingPoolSetupCommand } from "./commands/staking/setup-config";
import { SlashStakingPoolCommand } from "./commands/staking/slash-pool";
import { StakingUpgradeCommand } from "./commands/staking/upgrade";
import { StakingUpgradeIdlCommand } from "./commands/staking/upgrade-idl";
import { StakingDeployProgramCommand } from "./commands/staking/deploy-program";
import { UpdateStakingConfigCommand } from "./commands/staking/update-config";
import { ShowStakingConfigCommand } from "./commands/staking/show-config";
import { GetEpochRewardsCommand } from "./commands/staking/get-epoch-rewards";
import { ProposeStakingAuthorityCommand } from "./commands/staking/propose-authority";
import { AcceptStakingAuthorityCommand } from "./commands/staking/accept-authority";

// Token commands
import { SetupTokenCommand } from "./commands/token/setup";
import { SetTokenMetadataCommand } from "./commands/token/set-metadata";
import { TransferTokenAuthorityCommand } from "./commands/token/transfer-authority";
import { UpdateMetadataAuthorityCommand } from "./commands/token/update-metadata-authority";
import { AirdropCommand } from "./commands/token/airdrop";

// Tournament commands
import { TournamentPayoutCommand } from "./commands/tournament/payout";
import { FetchTournamentPayoutCommand } from "./commands/tournament/fetch-payout";
import { MarkPayoutPaidCommand } from "./commands/tournament/mark-paid";

// Coordinator pool commands
import { SetupCoordinatorDataPool } from "./commands/coordinator-pool/initialize-coordinator-pool-data";
import { AddCoordinatorCommand } from "./commands/coordinator-pool/add-coordinator";
import { AdvanceEpochCommand } from "./commands/coordinator-pool/advance-epoch";
import { GetCoordinatorPoolDataCommand } from "./commands/coordinator-pool/get-coordinator-pool-data";
import { MarkAsCoordinatorCommand } from "./commands/coordinator-pool/mark-as-coordinator";
import { CreateRewardCustodyCommand } from "./commands/coordinator-pool/create-reward-custody";
import { MintRewardsCommand } from "./commands/coordinator-pool/mint-rewards";
import { InitialiseSeasonsCommand } from "./commands/coordinator-pool/initialise-seasons";
import { CreateSeasonCommand } from "./commands/coordinator-pool/create-season";
import { LockSeasonCommand } from "./commands/coordinator-pool/lock-season";
import { GetSeasonsCommand } from "./commands/coordinator-pool/get-seasons";
import { SetDelegationCommand } from "./commands/coordinator-pool/set-delegation";
import { ShowCoordinatorPoolConfigCommand } from "./commands/coordinator-pool/show-config";
import { CoordinatorPoolUpgradeIdlCommand } from "./commands/coordinator-pool/upgrade-idl";
import { CoordinatorPoolDeployProgramCommand } from "./commands/coordinator-pool/deploy-program";
import { ShowCoordinatorStatusCommand } from "./commands/coordinator-pool/show-coordinator-status";
import { CreateSlashEventCommand } from "./commands/coordinator-pool/create-slash-event";
import { SlashDelegationsCommand } from "./commands/coordinator-pool/slash-delegations";
import { ProposePoolAuthorityCommand } from "./commands/propose-pool-authority";
import { AcceptPoolAuthorityCommand } from "./commands/accept-pool-authority";

const program = new Command();

program
  .name("crunch-admin")
  .description("Crunch Protocol Admin CLI")
  .version(packageJson.version)
  .option(
    "-u, --url <URL_OR_MONIKER>",
    "URL for Solana's JSON RPC or moniker (or their first letter): [mainnet-beta, testnet, devnet, localhost]"
  )
  .option("-w, --wallet <wallet>", "Path to wallet keypair")
  .option("-l, --loglevel <loglevel>", "Log level for program output")
  .option("-o, --output <format>", "Output format (json)")
  .option("-m, --multisig <address>", "Squads multisig address for admin operations");

// Crunch management commands
const coordinatorCommand = program.command("coordinator").description("Coordinator Management");

coordinatorCommand
  .command("show-config")
  .description("Show Coordinator Contract Config")
  .action(async () => {
    const opts = program.opts();
    const cmd = new ShowConfigCommand(opts);
    await cmd.execute();
  });

coordinatorCommand
  .command("propose-authority")
  .description("Propose Coordinator Authority")
  .argument("<key>", "Base58 encoded public key")
  .action(async (configData) => {
    const opts = program.opts();
    const cmd = new ProposeCoordinatorAuthorityCommand(opts);
    await cmd.execute(new PublicKey(configData));
  });

coordinatorCommand
  .command("accept-authority")
  .description("Accept Coordinator Authority")
  .action(async () => {
    const opts = program.opts();
    const cmd = new AcceptCoordinatorAuthorityCommand(opts);
    await cmd.execute();
  });

coordinatorCommand
  .command("setup-margin-atas")
  .description("Setup margin ATAs")
  .action(async () => {
    const opts = program.opts();
    const cmd = new SetupMarginAtasCommand(opts);
    await cmd.execute();
  });

coordinatorCommand
  .command("update-claim-expiry")
  .description("Update claim expiry seconds")
  .argument("<expiry>", "Expiry time in seconds")
  .action(async (expiry) => {
    const opts = program.opts();
    const cmd = new UpdateClaimExpiryCommand(opts);
    await cmd.execute(expiry);
  });

coordinatorCommand
  .command("update-burn-margin-percentage")
  .description("Update burn margin percentage")
  .argument("<percentage>", "Burn margin percentage (0-100)")
  .action(async (percentage) => {
    const opts = program.opts();
    const cmd = new UpdateBurnMarginPercentageCommand(opts);
    await cmd.execute(parseInt(percentage));
  });

coordinatorCommand
  .command("update-foundation-margin-percentage")
  .description("Update foundation margin percentage")
  .argument("<percentage>", "Foundation margin percentage (0-100)")
  .action(async (percentage) => {
    const opts = program.opts();
    const cmd = new UpdateFoundationMarginPercentageCommand(opts);
    await cmd.execute(parseInt(percentage));
  });

coordinatorCommand
  .command("update-foundation-wallet")
  .description("Update foundation wallet address")
  .argument("<wallet>", "Base58 encoded public key of the foundation wallet")
  .action(async (wallet) => {
    const opts = program.opts();
    const cmd = new UpdateFoundationWalletCommand(opts);
    await cmd.execute(new PublicKey(wallet));
  });

coordinatorCommand
  .command("update-burn-wallet")
  .description("Update burn wallet address")
  .argument("<wallet>", "Base58 encoded public key of the burn wallet")
  .action(async (wallet) => {
    const opts = program.opts();
    const cmd = new UpdateBurnWalletCommand(opts);
    await cmd.execute(new PublicKey(wallet));
  });

coordinatorCommand
  .command("setup-config")
  .description("Setup Coordinator Contract Config")
  .argument("<config>", "Configuration JSON string")
  .action(async (configData) => {
    const opts = program.opts();
    const cmd = new CreateConfigCommand(opts);
    await cmd.execute(configData);
  });

coordinatorCommand
  .command("approve")
  .description("Approve coordinator")
  .argument("<coordinator-authority-pubkey>", "Coordinator Authority Pubkey (Base58)")
  .action(async (coordinatorAddress) => {
    const opts = program.opts();
    const cmd = new ApproveCommand(opts);
    await cmd.execute(coordinatorAddress);
  });

coordinatorCommand
  .command("list")
  .description("List all coordinators with their details")
  .action(async () => {
    const opts = program.opts();
    const cmd = new ListCoordinatorsCommand(opts);
    await cmd.execute();
  });

coordinatorCommand
  .command("list-crunches")
  .description("List all crunch accounts with their details")
  .action(async () => {
    const opts = program.opts();
    const cmd = new ListCrunchesCommand(opts);
    await cmd.execute();
  });

coordinatorCommand
  .command("upgrade")
  .description("Upgrade Coordinator Program")
  .argument("<buffer>", "Buffer address containing the new program")
  .option("--idl-buffer <address>", "Optional IDL buffer address for IDL upgrade")
  .action(async (buffer, options) => {
    const opts = program.opts();
    const cmd = new CoordinatorUpgradeCommand(opts);
    await cmd.execute({ buffer, idlBuffer: options.idlBuffer });
  });

coordinatorCommand
  .command("upgrade-idl")
  .description("Upgrade Coordinator Program IDL only (without program upgrade)")
  .argument("[idl-buffer]", "IDL buffer address (optional if using --idl-file)")
  .option("--idl-file <path>", "Path to IDL JSON file (creates buffer automatically)")
  .option("--buffer-wallet <path>", "Wallet for creating buffer (defaults to --wallet)")
  .action(async (idlBuffer, cmdOptions) => {
    const opts = program.opts();
    const cmd = new CoordinatorUpgradeIdlCommand(opts);
    await cmd.execute(idlBuffer, {
      idlFile: cmdOptions.idlFile,
      bufferWallet: cmdOptions.bufferWallet,
    });
  });

coordinatorCommand
  .command("deploy-program")
  .description("Deploy Coordinator program to network")
  .option("--buffer-wallet <path>", "Wallet for creating buffer (defaults to --wallet)")
  .option(
    "--build",
    "Build program before deploying (removes existing binary and runs yarn build:anchor)"
  )
  .action(async (cmdOptions) => {
    const opts = program.opts();
    const cmd = new CoordinatorDeployProgramCommand(opts);
    await cmd.execute({
      bufferWallet: cmdOptions.bufferWallet,
      build: cmdOptions.build,
    });
  });

coordinatorCommand
  .command("purge-unused-crunchers")
  .description("Truncate trailing crunchers without active models")
  .argument("<crunch>", "Crunch name or address")
  .action(async (crunch) => {
    const opts = program.opts();
    const cmd = new PurgeUnusedCrunchersCommand(opts);
    await cmd.execute(crunch);
  });

coordinatorCommand
  .command("compact-unused-crunchers")
  .description("Remove crunchers without models and remap model indices")
  .argument("<crunch>", "Crunch name or address")
  .action(async (crunch) => {
    const opts = program.opts();
    const cmd = new CompactUnusedCrunchersCommand(opts);
    await cmd.execute(crunch);
  });

coordinatorCommand
  .command("init-crunch-registration-state")
  .description("Initialize CrunchRegistrationState PDA with current cruncher count")
  .argument("<crunch>", "Crunch name or address")
  .action(async (crunch) => {
    const opts = program.opts();
    const cmd = new InitCrunchRegistrationStateCommand(opts);
    await cmd.execute(crunch);
  });

coordinatorCommand
  .command("reset-crunch-crunchers")
  .description("Force reset the crunchers list on the Crunch account")
  .argument("<crunch>", "Crunch name or address")
  .action(async (crunch) => {
    const opts = program.opts();
    const cmd = new ResetCrunchCrunchersCommand(opts);
    await cmd.execute(crunch);
  });

coordinatorCommand
  .command("export-crunchers")
  .description("Export the list of cruncher addresses from a crunch")
  .argument("<crunch>", "Crunch name or address")
  .argument("<output-file>", "Output file path for the cruncher addresses")
  .action(async (crunch, outputFile) => {
    const opts = program.opts();
    const cmd = new ExportCrunchersCommand(opts);
    await cmd.execute(crunch, outputFile);
  });

coordinatorCommand
  .command("show-claim-record")
  .description("Show CheckpointClaimRecord for a wallet address and crunch")
  .argument("<crunch>", "Crunch name or address")
  .argument("<wallet>", "Wallet address (Base58)")
  .action(async (crunch, wallet) => {
    const opts = program.opts();
    const cmd = new ShowClaimRecordCommand(opts);
    await cmd.execute(crunch, wallet);
  });

coordinatorCommand
  .command("create-hotkeys-for-all-crunchers")
  .description("Create SMP hotkeys for all existing cruncher accounts owned by admin")
  .action(async () => {
    const opts = program.opts();
    const cmd = new CreateHotkeysForAllCrunchersCommand(opts);
    await cmd.execute();
  });

coordinatorCommand
  .command("create-hotkeys-for-all-coordinators")
  .description("Create SMP hotkeys for all existing coordinator accounts")
  .action(async () => {
    const opts = program.opts();
    const cmd = new CreateHotkeysForAllCoordinatorsCommand(opts);
    await cmd.execute();
  });

coordinatorCommand
  .command("setup-crunch-models")
  .description("Setup CrunchModelsConfig for all existing crunches that don't have it")
  .action(async () => {
    const opts = program.opts();
    const cmd = new SetupCrunchModelsCommand(opts);
    await cmd.execute();
  });

// Staking pool management commands
const stakingPoolCommands = program.command("staking").description("Staking Management");

stakingPoolCommands
  .command("setup-config")
  .description("Setup Staking Contract Config")
  .argument("<config>", "Configuration JSON string")
  .action(async () => {
    const opts = program.opts();
    const cmd = new StakingPoolSetupCommand(opts);
    await cmd.execute();
  });

stakingPoolCommands
  .command("slash")
  .description("Slash Staking Pool")
  .argument("<coordinator-account>", "Coordinator Account Address (Base58)")
  .action(async (configData) => {
    const opts = program.opts();
    const cmd = new SlashStakingPoolCommand(opts);
    await cmd.execute(configData);
  });

stakingPoolCommands
  .command("upgrade")
  .description("Upgrade Staking Program")
  .argument("<buffer>", "Buffer address containing the new program")
  .argument("<spill-address>", "Address to receive rent refund")
  .option("--idl-buffer <address>", "Optional IDL buffer address for IDL upgrade")
  .action(async (buffer, spillAddress, options) => {
    const opts = program.opts();
    const cmd = new StakingUpgradeCommand(opts);
    await cmd.execute({ buffer, spillAddress, idlBuffer: options.idlBuffer });
  });

stakingPoolCommands
  .command("upgrade-idl")
  .description("Upgrade Staking Program IDL only (without program upgrade)")
  .argument("[idl-buffer]", "IDL buffer address (optional if using --idl-file)")
  .option("--idl-file <path>", "Path to IDL JSON file (creates buffer automatically)")
  .option("--buffer-wallet <path>", "Wallet for creating buffer (defaults to --wallet)")
  .action(async (idlBuffer, cmdOptions) => {
    const opts = program.opts();
    const cmd = new StakingUpgradeIdlCommand(opts);
    await cmd.execute(idlBuffer, {
      idlFile: cmdOptions.idlFile,
      bufferWallet: cmdOptions.bufferWallet,
    });
  });

stakingPoolCommands
  .command("deploy-program")
  .description("Deploy Staking program to network")
  .option("--buffer-wallet <path>", "Wallet for creating buffer (defaults to --wallet)")
  .option(
    "--build",
    "Build program before deploying (removes existing binary and runs yarn build:anchor)"
  )
  .action(async (cmdOptions) => {
    const opts = program.opts();
    const cmd = new StakingDeployProgramCommand(opts);
    await cmd.execute({
      bufferWallet: cmdOptions.bufferWallet,
      build: cmdOptions.build,
    });
  });

stakingPoolCommands
  .command("update-config")
  .description("Update staking config parameters")
  .option("--crnch-mint <address>", "Update CRNCH mint address")
  .option("--admin-authority <address>", "Update admin authority address")
  .option("--pool-authority <address>", "Update pool authority address")
  .option("--governance-realm <address>", "Update governance realm address")
  .action(async (options) => {
    const opts = program.opts();
    const cmd = new UpdateStakingConfigCommand(opts);
    await cmd.execute({
      crnchMint: options.crnchMint,
      adminAuthority: options.adminAuthority,
      poolAuthority: options.poolAuthority,
      governanceRealm: options.governanceRealm,
    });
  });

stakingPoolCommands
  .command("mark-as-coordinator")
  .description("Mark a staking account as belonging to a coordinator")
  .argument("<staking-account>", "Staking account address (Base58)")
  .action(async (stakingAccount) => {
    const opts = program.opts();
    const cmd = new MarkAsCoordinatorCommand(opts);
    await cmd.execute(stakingAccount);
  });

stakingPoolCommands
  .command("show-config")
  .description("Show staking configuration")
  .action(async () => {
    const opts = program.opts();
    const cmd = new ShowStakingConfigCommand(opts);
    await cmd.execute();
  });

stakingPoolCommands
  .command("get-epoch-rewards")
  .description("Get rewards per cruncher for a specific epoch")
  .argument("[epoch]", "Epoch number to query (defaults to last completed epoch)")
  .action(async (epoch) => {
    const opts = program.opts();
    const cmd = new GetEpochRewardsCommand(opts);
    await cmd.execute(epoch);
  });

stakingPoolCommands
  .command("propose-authority")
  .description("Propose a new admin authority for the staking program")
  .argument("<key>", "Public key of the proposed authority (Base58)")
  .action(async (key) => {
    const opts = program.opts();
    const cmd = new ProposeStakingAuthorityCommand(opts);
    await cmd.execute(key);
  });

stakingPoolCommands
  .command("accept-authority")
  .description("Accept the admin authority for the staking program")
  .action(async () => {
    const opts = program.opts();
    const cmd = new AcceptStakingAuthorityCommand(opts);
    await cmd.execute();
  });

// CRNCH token management commands
const tokenCommand = program.command("token").description("Token Management");

tokenCommand
  .command("setup")
  .description("Setup Token")
  .action(async () => {
    const opts = program.opts();
    const cmd = new SetupTokenCommand(opts);
    await cmd.execute();
  });

tokenCommand
  .command("set-metadata")
  .description("Setup Token Metadata")
  .action(async () => {
    const opts = program.opts();
    const cmd = new SetTokenMetadataCommand(opts);
    await cmd.execute();
  });

tokenCommand
  .command("transfer-authority-to-multisig")
  .argument("<new-authority>", "New authority address")
  .description("Setup Token")
  .action(async (newAuthority) => {
    const opts = program.opts();
    const cmd = new TransferTokenAuthorityCommand(opts);
    await cmd.execute(newAuthority);
  });

tokenCommand
  .command("airdrop")
  .description("Mint and airdrop CRNCH tokens to a wallet (devnet only)")
  .argument("<recipient>", "Recipient wallet address (Base58)")
  .argument("<amount>", "Amount of CRNCH tokens to airdrop (in whole tokens)")
  .action(async (recipient, amount) => {
    const opts = program.opts();
    const cmd = new AirdropCommand(opts);
    await cmd.execute(recipient, parseFloat(amount));
  });

tokenCommand
  .command("update-metadata-authority")
  .description("Transfer metadata update authority to a new address")
  .argument("<new-authority>", "New metadata update authority address (Base58)")
  .action(async (newAuthority) => {
    const opts = program.opts();
    const cmd = new UpdateMetadataAuthorityCommand(opts);
    await cmd.execute(newAuthority);
  });

tokenCommand
  .command("revoke-mint-authority")
  .description("Permanently revoke mint authority (set to null) - IRREVERSIBLE")
  .action(async () => {
    const opts = program.opts();
    const cmd = new TransferTokenAuthorityCommand(opts);
    await cmd.revokeAuthority("mint");
  });

tokenCommand
  .command("revoke-freeze-authority")
  .description("Permanently revoke freeze authority (set to null) - IRREVERSIBLE")
  .action(async () => {
    const opts = program.opts();
    const cmd = new TransferTokenAuthorityCommand(opts);
    await cmd.revokeAuthority("freeze");
  });

tokenCommand
  .command("revoke-all-authorities")
  .description("Permanently revoke both mint and freeze authorities (set to null) - IRREVERSIBLE")
  .action(async () => {
    const opts = program.opts();
    const cmd = new TransferTokenAuthorityCommand(opts);
    await cmd.revokeAuthority("both");
  });

// Governance commands
const governanceCommand = program.command("governance").description("Governance Management");

governanceCommand.addCommand(createRealmCommand());
governanceCommand.addCommand(getRealmCommand());
governanceCommand.addCommand(createGovernanceCommand());

// Tournament management commands
const tournamentCommand = program.command("tournament").description("Tournament Management");

tournamentCommand
  .command("payout")
  .description("Process tournament payouts from JSON file")
  .option("-f, --file <file>", "Path to payout JSON file")
  .action(async (options) => {
    if (!options.file) {
      console.error("Error: --file option is required");
      process.exit(1);
    }
    const opts = program.opts();
    const cmd = new TournamentPayoutCommand(opts);
    await cmd.execute(options.file);
  });

tournamentCommand
  .command("check-usdc-accounts")
  .description("Check if wallets in payout file have USDC Associated Token Accounts")
  .option("-f, --file <file>", "Path to payout JSON file")
  .option("-c, --create", "Create missing USDC Associated Token Accounts")
  .action(async (options) => {
    if (!options.file) {
      console.error("Error: --file option is required");
      process.exit(1);
    }
    const opts = program.opts();
    const cmd = new TournamentPayoutCommand(opts);
    await cmd.checkUsdcAccounts(options.file, options.create || false);
  });

tournamentCommand
  .command("fetch-payout")
  .description("Fetch payout data from tournament API and convert to CLI format")
  .argument("<payout-id>", "Tournament payout ID to fetch")
  .option("-o, --output <path>", "Output file path (optional - will auto-generate if not provided)")
  .option(
    "--prod",
    "Use production API (api.hub.crunchdao.com) instead of staging (api.hub.crunchdao.io)"
  )
  .action(async (payoutId, options) => {
    const opts = program.opts();
    const cmd = new FetchTournamentPayoutCommand(opts);
    await cmd.execute(payoutId, options.output, options.prod);
  });

tournamentCommand
  .command("mark-payout-paid")
  .description("Mark tournament payout as PAID in the tournament system")
  .argument("<payout-id>", "Tournament payout ID to mark as paid")
  .argument("<transaction-hash>", "Solana transaction hash of the completed payout")
  .argument("[api-key]", "API key for tournament system authentication (optional if configured)")
  .option(
    "--prod",
    "Use production API (api.hub.crunchdao.com) instead of staging (api.hub.crunchdao.io)"
  )
  .action(async (payoutId, transactionHash, apiKey, options) => {
    const opts = program.opts();
    const cmd = new MarkPayoutPaidCommand(opts);
    await cmd.execute(payoutId, transactionHash, apiKey, options.prod);
  });

// Coordinator pool management commands
const coordinatorPoolCommand = program
  .command("coordinator-pool")
  .description("Coordinator Pool Management");

coordinatorPoolCommand
  .command("initialize-pool-data")
  .description("Initialize Coordinator Pool Data")
  .requiredOption("--reward-authority <address>", "Reward authority public key (Base58)")
  .requiredOption("--slash-custody <address>", "Slash custody token account address (Base58)")
  .requiredOption("--base-emission <amount>", "Base emission per epoch (in whole CRNCH tokens)")
  .requiredOption(
    "--min-activation-selfstake <amount>",
    "Min self-stake for activation (in whole CRNCH tokens)"
  )
  .requiredOption(
    "--min-active-stake <amount>",
    "Min total stake for activation (in whole CRNCH tokens)"
  )
  .requiredOption("--max-effective-stake <amount>", "Max effective stake (in whole CRNCH tokens)")
  .requiredOption("--coordinator-fund-pct <percentage>", "Coordinator fund percentage (0-100)")
  .requiredOption("--staker-fund-pct <percentage>", "Staker fund percentage (0-100)")
  .requiredOption(
    "--max-delegator-slash-ratio <ratio>",
    "Max delegator slash ratio (0-1, scaled by 1,000,000)"
  )
  .action(async (cmdOptions) => {
    const opts = program.opts();
    const cmd = new SetupCoordinatorDataPool(opts);
    const { BN } = await import("@coral-xyz/anchor");

    // CRUNCH token decimals multiplier
    const CRUNCH_DECIMALS_MULTIPLIER = 1_000_000;
    // Percentage multiplier to convert percentage to ratio (scaled by 1,000,000)
    const PERCENTAGE_MULTIPLIER = 10_000_000; // 100% = 1,000,000,000, so 1% = 10,000,000

    await cmd.execute({
      rewardAuthority: new PublicKey(cmdOptions.rewardAuthority),
      baseEmission: new BN(cmdOptions.baseEmission).mul(new BN(CRUNCH_DECIMALS_MULTIPLIER)),
      coordinatorMinActivationSelfstake: new BN(cmdOptions.minActivationSelfstake).mul(
        new BN(CRUNCH_DECIMALS_MULTIPLIER)
      ),
      coordinatorMinActiveStake: new BN(cmdOptions.minActiveStake).mul(
        new BN(CRUNCH_DECIMALS_MULTIPLIER)
      ),
      coordinatorMaxEffectiveStake: new BN(cmdOptions.maxEffectiveStake).mul(
        new BN(CRUNCH_DECIMALS_MULTIPLIER)
      ),
      coordinatorFundPct: new BN(cmdOptions.coordinatorFundPct).mul(new BN(PERCENTAGE_MULTIPLIER)),
      stakerFundPct: new BN(cmdOptions.stakerFundPct).mul(new BN(PERCENTAGE_MULTIPLIER)),
      slashCustody: new PublicKey(cmdOptions.slashCustody),
      maxDelegatorSlashRatio: new BN(cmdOptions.maxDelegatorSlashRatio).mul(
        new BN(PERCENTAGE_MULTIPLIER)
      ),
    });
  });

coordinatorPoolCommand
  .command("add-coordinator")
  .description("Add a coordinator to the coordinator pool data")
  .argument("<coordinator-pubkey>", "Coordinator public key (Base58)")
  .action(async (coordinatorPubkey) => {
    const opts = program.opts();
    const cmd = new AddCoordinatorCommand(opts);
    await cmd.execute(new PublicKey(coordinatorPubkey));
  });

coordinatorPoolCommand
  .command("advance-epoch")
  .description("Advance the epoch for the coordinator pool")
  .action(async () => {
    const opts = program.opts();
    const cmd = new AdvanceEpochCommand(opts);
    await cmd.execute();
  });

coordinatorPoolCommand
  .command("get-pool-data")
  .description("Get coordinator pool data account details")
  .action(async () => {
    const opts = program.opts();
    const cmd = new GetCoordinatorPoolDataCommand(opts);
    await cmd.execute();
  });

coordinatorPoolCommand
  .command("show-coordinator-status")
  .description("Show stake and activation status for a coordinator")
  .argument("<coordinator-pubkey>", "Coordinator public key (Base58)")
  .action(async (coordinatorPubkey) => {
    const opts = program.opts();
    const cmd = new ShowCoordinatorStatusCommand(opts);
    await cmd.execute(coordinatorPubkey);
  });

coordinatorPoolCommand
  .command("show-config")
  .description("Show coordinator pool configuration")
  .action(async () => {
    const opts = program.opts();
    const cmd = new ShowCoordinatorPoolConfigCommand(opts);
    await cmd.execute();
  });

coordinatorPoolCommand
  .command("create-reward-custody")
  .description("Create the coordinator pool reward custody token account (ATA)")
  .action(async () => {
    const opts = program.opts();
    const cmd = new CreateRewardCustodyCommand(opts);
    await cmd.execute();
  });

coordinatorPoolCommand
  .command("mint-rewards")
  .description("Mint CRNCH tokens to the reward custody account (devnet only)")
  .argument("<amount>", "Amount of CRNCH tokens to mint (in whole tokens, not smallest units)")
  .action(async (amount) => {
    const opts = program.opts();
    const cmd = new MintRewardsCommand(opts);
    await cmd.execute(parseFloat(amount));
  });

coordinatorPoolCommand
  .command("initialise-seasons")
  .description("Initialize the seasons account (one-time setup)")
  .action(async () => {
    const opts = program.opts();
    const cmd = new InitialiseSeasonsCommand(opts);
    await cmd.execute();
  });

coordinatorPoolCommand
  .command("create-season")
  .description("Create a new season for the coordinator pool")
  .argument("<start-epoch>", "Starting epoch for the season")
  .argument("<end-epoch>", "Ending epoch for the season")
  .argument("<epoch-emission>", "CRNCH tokens to emit per epoch")
  .action(async (startEpoch, endEpoch, epochEmission) => {
    const opts = program.opts();
    const cmd = new CreateSeasonCommand(opts);
    await cmd.execute(startEpoch, endEpoch, epochEmission);
  });

coordinatorPoolCommand
  .command("lock-season")
  .description("Lock a season with specific coordinators")
  .argument("<season-index>", "Index of the season to lock (0-based)")
  .argument("<coordinator-indices>", "Comma-separated coordinator indices (e.g., '0,1,2')")
  .action(async (seasonIndex, coordinatorIndices) => {
    const opts = program.opts();
    const cmd = new LockSeasonCommand(opts);
    await cmd.execute(seasonIndex, coordinatorIndices);
  });

coordinatorPoolCommand
  .command("get-seasons")
  .description("Get and display all seasons from the seasons account")
  .action(async () => {
    const opts = program.opts();
    const cmd = new GetSeasonsCommand(opts);
    await cmd.execute();
  });

coordinatorPoolCommand
  .command("set-delegation")
  .description("Set delegation values for a coordinator by index")
  .argument("<coordinator-index>", "Coordinator index (0-based)")
  .argument("<total-delegation>", "Total delegation amount")
  .argument("<delta-delegation>", "Delta delegation amount (can be negative)")
  .argument("<total-self-delegation>", "Total self delegation amount")
  .argument("<delta-self-delegation>", "Delta self delegation amount (can be negative)")
  .action(
    async (
      coordinatorIndex,
      totalDelegation,
      deltaDelegation,
      totalSelfDelegation,
      deltaSelfDelegation
    ) => {
      const opts = program.opts();
      const cmd = new SetDelegationCommand(opts);
      await cmd.execute(
        parseInt(coordinatorIndex),
        parseInt(totalDelegation),
        parseInt(deltaDelegation),
        parseInt(totalSelfDelegation),
        parseInt(deltaSelfDelegation)
      );
    }
  );

coordinatorPoolCommand
  .command("create-slash-event")
  .description("Create a slash event for a coordinator")
  .argument("<coordinator-pubkey>", "Coordinator public key (Base58)")
  .argument("<slash-ratio>", "Slash ratio for coordinator's own stake (0-100%)")
  .argument("<delegate-slash-ratio>", "Slash ratio for delegated stakes (0-100%)")
  .action(async (coordinatorPubkey, slashRatio, delegateSlashRatio) => {
    const opts = program.opts();
    const cmd = new CreateSlashEventCommand(opts);
    await cmd.execute(coordinatorPubkey, parseFloat(slashRatio), parseFloat(delegateSlashRatio));
  });

coordinatorPoolCommand
  .command("slash-delegations")
  .description("Slash all delegation records for a coordinator using a slash event")
  .argument("<coordinator-pubkey>", "Coordinator public key (Base58)")
  .argument("<slash-event-index>", "Slash event index to apply")
  .action(async (coordinatorPubkey, slashEventIndex) => {
    const opts = program.opts();
    const cmd = new SlashDelegationsCommand(opts);
    await cmd.execute(coordinatorPubkey, parseInt(slashEventIndex));
  });

coordinatorPoolCommand
  .command("upgrade-idl")
  .description("Upgrade Coordinator Pool Program IDL only (without program upgrade)")
  .argument("[idl-buffer]", "IDL buffer address (optional if using --idl-file)")
  .option("--idl-file <path>", "Path to IDL JSON file (creates buffer automatically)")
  .option("--buffer-wallet <path>", "Wallet for creating buffer (defaults to --wallet)")
  .action(async (idlBuffer, cmdOptions) => {
    const opts = program.opts();
    const cmd = new CoordinatorPoolUpgradeIdlCommand(opts);
    await cmd.execute(idlBuffer, {
      idlFile: cmdOptions.idlFile,
      bufferWallet: cmdOptions.bufferWallet,
    });
  });

coordinatorPoolCommand
  .command("deploy-program")
  .description("Deploy Coordinator Pool program to network")
  .option("--buffer-wallet <path>", "Wallet for creating buffer (defaults to --wallet)")
  .option(
    "--build",
    "Build program before deploying (removes existing binary and runs yarn build:anchor)"
  )
  .action(async (cmdOptions) => {
    const opts = program.opts();
    const cmd = new CoordinatorPoolDeployProgramCommand(opts);
    await cmd.execute({
      bufferWallet: cmdOptions.bufferWallet,
      build: cmdOptions.build,
    });
  });

coordinatorPoolCommand
  .command("propose-authority")
  .description("Propose a new reward program authority for the coordinator pool")
  .argument("<key>", "Public key of the proposed authority (Base58)")
  .action(async (key) => {
    const opts = program.opts();
    const cmd = new ProposePoolAuthorityCommand(opts);
    await cmd.execute(key);
  });

coordinatorPoolCommand
  .command("accept-authority")
  .description("Accept the reward program authority for the coordinator pool")
  .action(async () => {
    const opts = program.opts();
    const cmd = new AcceptPoolAuthorityCommand(opts);
    await cmd.execute();
  });

addAdminConfigCommands(program);

program.parse(process.argv);

if (!process.argv.slice(2).length) {
  program.outputHelp();
}
