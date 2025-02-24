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
import { createAnchorProvider } from "./utils";
import { CrunchAccountServiceWithContext } from "../lib/services/crunch.account.service";
import {
  connectRedis,
  disconnectRedis,
  getLastPrizeTimestamp,
  getPrizes,
} from "../lib/services/repository/payoutprizes.redis";
import { signModel } from "../lib/services/crunch.sign";
import { loadKeypair } from "../app/utils/keys";
setLevel("debug");

const MAX_PRIZES_BATCH_SIZE = 15;

const program = new Command();

program
  .version("0.1.0")
  .description("CLI for Crunch lifecycle operations")
  .option("-n, --network <network>", "Solana network to use", "localnet")
  .option("-c, --command <command>", "Command to execute")
  .option("-w, --wallet <wallet>", "Wallet keypair")
  .option("-d, --dryrun", "Do not execute the transaction")
  .argument("[args...]", "Arguments for the command");

program.parse(process.argv);

const network = program.opts().network;
const command = program.opts().command;
const wallet = program.opts().wallet;
const dryrun = program.opts().dryrun ?? false;

const args = program.args;

async function main() {
  log.info("using options", { network, command, wallet });
  const provider = createAnchorProvider(network, wallet);
  anchor.setProvider(provider);
  const coordinatorProgram = anchor.workspace
    .Coordinator as anchor.Program<Coordinator>;

  const USDC_TOKEN =
    network === "localnet" ? USDC_TOKEN_LOCALNET : USDC_TOKEN_DEVNET;

  const crunchService = CrunchServiceWithContext({
    program: coordinatorProgram,
    USDC_TOKEN,
  });

  const crunchAccountService = CrunchAccountServiceWithContext({
    program: coordinatorProgram,
  });

  switch (command) {
    case "create-crunch": {
      const [name, description, payoutAmount] = args;
      log.info("Creating crunch", name, description, payoutAmount);
      const tx = await crunchService.createCrunch({
        name,
        payoutAmount: parseInt(payoutAmount, 10),
      });
      const crunchAddress = crunchAccountService.getCrunchAddress(name);
      log.info("Created crunch on address", crunchAddress.toBase58());
      break;
    }
    case "address": {
      const [name] = args;
      const crunchAddress = crunchAccountService.getCrunchAddress(name);
      const crunchModelsAddress =
        crunchAccountService.getCrunchModelsAddress(crunchAddress);
      log.info("Crunch address", crunchAddress.toBase58());
      log.info("Crunch models address", crunchModelsAddress.toBase58());
      break;
    }
    case "cruncher-address": {
      const [walletAddress] = args;
      const crunchAddress = crunchAccountService.getCruncherAddress(
        new PublicKey(walletAddress)
      );
      log.info("Cruncher address", crunchAddress.toBase58());
      const cruncher = await crunchAccountService.getCruncher(
        new PublicKey(walletAddress)
      );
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
      const tx = await crunchService.createCruncher(name);
      log.info("Created cruncher", tx);
      break;
    }
    case "register-cruncher": {
      const [crunchAddress] = args;
      const anchorWallet = provider.wallet as anchor.Wallet;
      const tx = await crunchService.registerCruncher(
        anchorWallet.publicKey,
        new PublicKey(crunchAddress)
      );
      log.info("Registered cruncher", tx);
      break;
    }
    case "add-model": {
      const anchorWallet = provider.wallet as anchor.Wallet;
      const [
        crunchAddress,
        modelId,
        submissionId,
        resourceId,
        hardwareType,
        desiredState,
      ] = args;

      const currentTimestampSeconds = Math.floor(Date.now() / 1000);

      const cruncherAddress = crunchAccountService.getCruncherAddress(
        anchorWallet.publicKey
      );
      const signature = await signModel(
        loadKeypair("./accounts/api-data-signer-keypair.json"),
        cruncherAddress,
        submissionId,
        resourceId,
        currentTimestampSeconds
      );

      const tx = await crunchService.addModel(
        anchorWallet.publicKey,
        new PublicKey(crunchAddress),
        modelId,
        signature,
        submissionId,
        resourceId,
        hardwareType as HardwareType,
        desiredState as DesiredState
      );
      log.info("Added model", tx);
      break;
    }
    case "update-model": {
      const anchorWallet = provider.wallet as anchor.Wallet;
      const [crunchAddress, model_id, valueToUpdate] = args;
      const argsToUpdate = JSON.parse(valueToUpdate);

      const cruncherAddress = crunchAccountService.getCruncherAddress(
        anchorWallet.publicKey
      );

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

      const tx = await crunchService.updateModel(
        anchorWallet.publicKey,
        new PublicKey(crunchAddress),
        model_id,
        signature,
        argsToUpdate.submissionId ?? null,
        argsToUpdate.resourceId ?? null,
        (argsToUpdate.desiredState as DesiredState | null) ?? null
      );
      log.info("Updated model", tx);
      break;
    }
    case "get-model": {
      const [modelId] = args;
      const anchorWallet = provider.wallet as anchor.Wallet;
      const cruncher = await crunchAccountService.getCruncher(
        anchorWallet.publicKey
      );
      const model = await crunchAccountService.getModel(
        new PublicKey(cruncher.address),
        modelId
      );
      log.info("Model", model);
      break;
    }
    case "get-crunch-models": {
      const [crunchAddress] = args;
      const crunchModels = await crunchAccountService.getCrunchModels(
        new PublicKey(crunchAddress)
      );
      log.info("Crunch models", crunchModels, crunchModels.account.models);
      break;
    }
    case "deposit-reward": {
      const [crunchAddress, amount] = args;
      await crunchService.depositRewardUsdc(
        new PublicKey(crunchAddress),
        parseFloat(amount)
      );
      break;
    }
    case "end-crunch": {
      const [crunchAddress] = args;
      await crunchService.endCrunch(new PublicKey(crunchAddress));
      break;
    }
    case "upload-leaderboard": {
      const [crunchAddress, cruncherKey, model, pointsStr] = args.slice(1);
      const points = parseInt(pointsStr, 10);
      const entries = [
        {
          cruncher: new PublicKey(cruncherKey),
          position: 1,
          model,
          points,
          paidout: false,
          reward: points * 100,
        },
      ];
      await crunchService.uploadLeaderboard(
        new PublicKey(crunchAddress),
        entries
      );
      break;
    }
    case "payout-checkpoint-initialize": {
      const [crunchAddress, redisHost, redisStream] = args;

      const currentCheckpointAccountAndAddress =
        await crunchAccountService.getCurrentPayoutCheckpoint(
          new PublicKey(crunchAddress)
        );

      const checkpoint = currentCheckpointAccountAndAddress?.account;
      log.info(
        "current checkpoint",
        Number(checkpoint?.startTimestamp),
        Number(checkpoint?.endTimestamp)
      );
      if (checkpoint && checkpoint.status.finished === undefined) {
        throw new Error(
          "Last checkpoint should be finished before running another one"
        );
      }

      //end of the last finished checkpoint is the start of the new checkpoint
      //we need to add 1 to the end timestamp to start from the next prize
      //because the XRANGE interval in redis is a closed interval
      //it includes items in both the start and end timestamps
      const start = Number(checkpoint?.endTimestamp ?? 0) + 1;

      log.info("connecting to redis", redisHost, redisStream);

      try {
        await connectRedis(redisHost, redisStream);
        const lastPrizeTimestamp = await getLastPrizeTimestamp();
        const prizes = await getPrizes(start.toString(), lastPrizeTimestamp);
        //only take the first MAX_PRIZES_BATCH_SIZE prizes
        const prizesToPayout = prizes.slice(0, MAX_PRIZES_BATCH_SIZE);
        const lastPrizeIdToPayout =
          prizesToPayout[prizesToPayout.length - 1].externalId;
        const lastPrizeTimestampToPayout = Number(
          lastPrizeIdToPayout.split("-")[0]
        );

        log.info(
          "top initial new checkpoint",
          start,
          Number(lastPrizeTimestamp),
          dryrun
        );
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
      } finally {
        log.info("disconnecting from redis");
        await disconnectRedis();
      }
      break;
    }
    case "payout-checkpoint-transfer": {
      const [crunchAddress] = args;
      await crunchService.payoutCheckpointTransfer(
        new PublicKey(crunchAddress)
      );
      break;
    }
    default:
      console.error("Unknown command");
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
