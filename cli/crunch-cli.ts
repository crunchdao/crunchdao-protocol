/* eslint-disable no-case-declarations */
import { Command } from "commander";
import * as anchor from "@coral-xyz/anchor";
import { PublicKey } from "@solana/web3.js";

import {
  CrunchServiceWithContext,
  DesiredState,
  HardwareType,
} from "../lib/services/crunch.service";

import { USDC_TOKEN as USDC_TOKEN_LOCALNET } from "../app/constants_localnet";
import { USDC_TOKEN as USDC_TOKEN_DEVNET } from "../app/constants_devnet";

import log from "../lib/utils/logging";
import { setLevel } from "../lib/utils/logging";

import { Coordinator } from "../target/types/coordinator";
import { createAnchorProvider, readPrizeJsonFile } from "./utils";
import { CrunchAccountServiceWithContext } from "../lib/services/crunch.account.service";
import { CruncherServiceWithContext } from "../lib/services/cruncher.service";
import { signModel } from "../lib/services/model.sign";
import { loadKeypair } from "../app/utils/keys";
import { signRemotePayer } from "../tests/spec.utils";
import { getAccount } from "@solana/spl-token";

const MAX_PRIZES_BATCH_SIZE = 15;

const program = new Command();

program
  .version("0.1.0")
  .description("CLI for Crunch lifecycle operations")
  .option("-n, --network <network>", "Solana network to use", "localnet")
  .option("-c, --command <command>", "Command to execute")
  .option("-w, --wallet <wallet>", "Wallet keypair")
  .option("-l, --loglevel <loglevel>", "Log level for program output")
  .option("-d, --dryrun", "Do not execute the transaction")
  .option("-s, --solscan", "Show solscan links")
  .argument("[args...]", "Arguments for the command");

program.parse(process.argv);

const network = program.opts().network;
const command = program.opts().command;
const wallet = program.opts().wallet;
const dryrun = program.opts().dryrun ?? false;
const showSolscan = program.opts().solscan ?? true;
const loglevel = program.opts().loglevel ?? "debug";

setLevel(loglevel);

const args = program.args;

async function main() {
  log.info("using options", { network, command, wallet });
  const provider = createAnchorProvider(network, wallet);
  anchor.setProvider(provider);
  const coordinatorProgram = anchor.workspace.Coordinator as anchor.Program<Coordinator>;

  const USDC_TOKEN = network === "localnet" ? USDC_TOKEN_LOCALNET : USDC_TOKEN_DEVNET;

  const crunchService = CrunchServiceWithContext({
    program: coordinatorProgram,
    USDC_TOKEN,
  });

  const crunchAccountService = CrunchAccountServiceWithContext({
    program: coordinatorProgram,
  });

  const cruncherService = CruncherServiceWithContext({
    program: coordinatorProgram,
    CRUNCH_FEE_RELAYER_WALLET: new PublicKey("4xnqERu669swTYSTn37XU5ou44Bn9B8HrKXt2XfjcDvj"),
    remoteSigner: signRemotePayer,
  });

  switch (command) {
    case "create-crunch": {
      const [name, payoutAmount, maxModelsPerCruncher] = args;
      log.info("Creating crunch", name, payoutAmount);
      const tx = await crunchService.createCrunch({
        name,
        payoutAmount: parseInt(payoutAmount, 10),
        maxModelsPerCruncher: parseInt(maxModelsPerCruncher, 2),
      });
      const crunchAddress = crunchAccountService.getCrunchAddress(name);
      log.info("Created crunch on address", crunchAddress.toBase58());
      break;
    }
    case "address": {
      const [name] = args;
      const crunchAddress = crunchAccountService.getCrunchAddress(name);
      console.log(crunchAddress.toBase58());
      break;
    }
    case "cruncher-address": {
      const [walletAddress] = args;
      const crunchAddress = crunchAccountService.getCruncherAddress(new PublicKey(walletAddress));
      log.info("Cruncher address", crunchAddress.toBase58());
      const cruncher = await crunchAccountService.getCruncher(new PublicKey(walletAddress));
      log.info("Cruncher", cruncher.account.name);
      break;
    }
    case "start-crunch": {
      const [crunchAddress] = args;
      const tx = await crunchService.startCrunch(new PublicKey(crunchAddress));
      log.info("Started crunch", tx);
      break;
    }
    case "create-cruncher": {
      const [name] = args;
      const tx = await cruncherService.createCruncher(name);
      log.info("Created cruncher", tx);
      break;
    }
    case "register-cruncher": {
      const [crunchAddress, cruncherName] = args;
      const tx = await cruncherService.registerCruncher(new PublicKey(crunchAddress), cruncherName);
      log.info("Registered cruncher", tx);
      break;
    }
    case "add-model": {
      const anchorWallet = provider.wallet as anchor.Wallet;
      const [crunchAddress, modelId, submissionId, resourceId, hardwareType, desiredState] = args;

      const currentTimestampSeconds = Math.floor(Date.now() / 1000);

      const cruncherAddress = crunchAccountService.getCruncherAddress(anchorWallet.publicKey);
      const signature = await signModel(
        loadKeypair("./accounts/api-data-signer-keypair.json"),
        cruncherAddress,
        submissionId,
        resourceId,
        currentTimestampSeconds
      );

      const tx = await cruncherService.addModel(new PublicKey(crunchAddress), modelId, signature, {
        submissionId,
        resourceId,
        hardwareType: hardwareType as HardwareType,
        desiredState: desiredState as DesiredState,
      });
      log.info("Added model", tx);
      break;
    }
    case "update-model": {
      const anchorWallet = provider.wallet as anchor.Wallet;
      const [crunchAddress, model_id, valueToUpdate] = args;
      const argsToUpdate = JSON.parse(valueToUpdate);

      const cruncherAddress = crunchAccountService.getCruncherAddress(anchorWallet.publicKey);

      const currentTimestampSeconds = Math.floor(Date.now() / 1000);
      //not sure how we are going to manager the keypair for the api data signer in production
      //for now it is not sensitive data because we are in test
      const signature = await signModel(
        loadKeypair("./accounts/api-data-signer-keypair.json"),
        cruncherAddress,
        argsToUpdate.submissionId ?? "",
        argsToUpdate.resourceId ?? "",
        currentTimestampSeconds
      );

      const tx = await cruncherService.updateModel(
        new PublicKey(crunchAddress),
        model_id,
        signature,
        {
          submissionId: argsToUpdate.submissionId ?? null,
          resourceId: argsToUpdate.resourceId ?? null,
          hardwareType: argsToUpdate.hardwareType as HardwareType,
          desiredState: argsToUpdate.desiredState as DesiredState,
        }
      );
      log.info("Updated model", tx);
      break;
    }
    case "get-model": {
      const [modelId] = args;
      const anchorWallet = provider.wallet as anchor.Wallet;
      const cruncher = await crunchAccountService.getCruncher(anchorWallet.publicKey);
      const model = await crunchAccountService.getModel(new PublicKey(cruncher.address), modelId);
      log.info("Model", model);
      break;
    }
    case "get-crunch-models": {
      const [crunchAddress] = args;
      const crunchModels = await crunchAccountService.getCrunchModels(new PublicKey(crunchAddress));
      log.info("Crunch models", crunchModels, crunchModels.account.models);
      break;
    }
    case "deposit-reward": {
      const [crunchAddress, amount] = args;
      await crunchService.depositRewardUsdc(new PublicKey(crunchAddress), parseFloat(amount));
      break;
    }
    case "end-crunch": {
      const [crunchAddress] = args;
      await crunchService.endCrunch(new PublicKey(crunchAddress));
      break;
    }
    case "payout-checkpoint-initialize": {
      const [crunchAddress, prize_file_name] = args;

      const currentCheckpointAccountAndAddress =
        await crunchAccountService.getCurrentPayoutCheckpoint(new PublicKey(crunchAddress));

      const checkpoint = currentCheckpointAccountAndAddress?.account;
      log.info(
        "current checkpoint",
        Number(checkpoint?.startTimestamp),
        Number(checkpoint?.endTimestamp)
      );
      if (checkpoint && checkpoint.status.finished === undefined) {
        throw new Error("Last checkpoint should be finished before running another one");
      }

      const start = Number(checkpoint?.endTimestamp ?? 0) + 1;

      log.info("reading prizes from", prize_file_name);

      // eslint-disable-next-line security/detect-non-literal-fs-filename
      const prizes = readPrizeJsonFile(prize_file_name);

      const firstPrizeTimestamp = prizes[0].timestamp;
      const lastPrizeTimestamp = prizes[prizes.length - 1].timestamp;
      if (firstPrizeTimestamp < start) {
        throw new Error(
          "First prize timestamp is less than the start timestamp. The prizes are not consecutive or these prizes already have been paid out"
        );
      }

      if (firstPrizeTimestamp > lastPrizeTimestamp) {
        throw new Error(
          "First prize timestamp is greater than the last prize timestamp. The prizes are not in time order"
        );
      }

      const prizesToPayout = prizes.slice(0, MAX_PRIZES_BATCH_SIZE);
      const lastPrizeToPayout = prizesToPayout[prizesToPayout.length - 1];
      const lastPrizeTimestampToPayout = lastPrizeToPayout.timestamp;

      log.info("top initial new checkpoint", start, Number(lastPrizeTimestamp), dryrun);
      if (!dryrun) {
        const tx = await crunchService.payoutCheckpointInitialize(
          new PublicKey(crunchAddress),
          start,
          lastPrizeTimestampToPayout,
          prizesToPayout
        );
        log.info("payout checkpoint initialized", tx);
      } else {
        log.info("payout checkpoint initialized (dryrun)");
      }
      break;
    }
    case "current-checkpoint": {
      const [crunchAddress] = args;
      const checkpoint = await crunchAccountService.getCurrentPayoutCheckpoint(
        new PublicKey(crunchAddress)
      );
      console.log(JSON.stringify(checkpoint, null, 2));
      break;
    }
    case "payout-checkpoint-transfer": {
      const [crunchAddress] = args;
      await crunchService.payoutCheckpointTransfer(new PublicKey(crunchAddress));
      break;
    }
    case "payout_margin": {
      const [crunchAddress] = args;
      log.info("Paying out margin for crunch", crunchAddress);
      const walletKeypair = loadKeypair(wallet);
      const tx = await crunchService.payoutMargin(new PublicKey(crunchAddress), walletKeypair);
      console.log("withdraw_usdc tx", tx);
      break;
    }
    case "drain_usdc": {
      const [crunchAddress] = args;
      log.info("Draining usdc from crunch", crunchAddress);

      const crunch = await crunchAccountService.getCrunch(new PublicKey(crunchAddress));

      const tokenAccount = await getAccount(provider.connection, crunch.rewardVault);

      console.log("tokenAccount amount", tokenAccount.amount);

      const tx = await crunchService.drainUsdcFromCrunch(new PublicKey(crunchAddress));

      console.log("drain_usdc on token account, tx", crunch.rewardVault.toBase58(), tx);
      showSolscan && console.log("solscan transaction link", solScanTxLink(tx));
      showSolscan && console.log("solscan token account link", solScanAddressLink(crunch.rewardVault.toBase58()));
      break;
    }
    default:
      console.error("Unknown command");
  }
}

const solScanTxLink = (tx: string) => `https://solscan.io/tx/${tx}?cluster=${network}`;
const solScanAddressLink = (address: string) => `https://solscan.io/address/${address}?cluster=${network}`;


main().catch((err) => {
  console.error(err);
  process.exit(1);
});
