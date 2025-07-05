"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.CrunchAccountServiceWithContext = void 0;
const web3_js_1 = require("@solana/web3.js");
const SEED_CONFIG = "config";
const SEED_CRUNCH = "crunch";
const SEED_CRUNCHER = "cruncher";
const SEED_COORDINATOR = "coordinator";
const SEED_MODEL = "model";
const SEED_CRUNCH_MODELS = "crunch_models";
const SEED_PAYOUT_CHECKPOINT = "payout_checkpoint";
const SEED_PAYOUT_CHECKPOINT_CLAIM_RECORD = "payout_checkpoint_claim_record";
const loglevel_1 = __importDefault(require("loglevel"));
const bytes_1 = require("@coral-xyz/anchor/dist/cjs/utils/bytes");
const CrunchAccountServiceWithContext = function (context) {
    const program = context.program;
    const getCrunchAddress = (name) => {
        return web3_js_1.PublicKey.findProgramAddressSync([Buffer.from(SEED_CRUNCH), Buffer.from(name)], program.programId)[0];
    };
    const getCoordinatorAddress = (wallet) => {
        return web3_js_1.PublicKey.findProgramAddressSync([Buffer.from(SEED_COORDINATOR), wallet.toBuffer()], program.programId)[0];
    };
    async function getCrunch(crunchAddress, commitment) {
        return await program.account.crunch.fetch(crunchAddress, commitment);
    }
    const getCoordinatorConfigAddress = () => {
        return web3_js_1.PublicKey.findProgramAddressSync([Buffer.from(SEED_CONFIG)], program.programId)[0];
    };
    const getCoordinatorConfig = async () => {
        const address = getCoordinatorConfigAddress();
        return await program.account.coordinatorConfig.fetch(address);
    };
    const getCruncherAddress = (wallet) => {
        const [cruncherAddress] = web3_js_1.PublicKey.findProgramAddressSync([Buffer.from(SEED_CRUNCHER), wallet.toBuffer()], program.programId);
        return cruncherAddress;
    };
    const getCruncher = async (wallet, commitment) => {
        const cruncherAddress = getCruncherAddress(wallet);
        return {
            address: cruncherAddress,
            account: await program.account.cruncher.fetch(cruncherAddress, commitment),
        };
    };
    const getModelAddress = (cruncher, modelId) => {
        return web3_js_1.PublicKey.findProgramAddressSync([Buffer.from(SEED_MODEL), cruncher.toBuffer(), Buffer.from(modelId)], program.programId)[0];
    };
    const getModelByAddress = async (modelAddress, commitment) => {
        return await program.account.model.fetchNullable(modelAddress, commitment);
    };
    const getModel = async (cruncher, modelId, commitment) => {
        const modelAddress = getModelAddress(cruncher, modelId);
        return {
            address: modelAddress,
            account: await getModelByAddress(modelAddress, commitment),
        };
    };
    const getCrunchModelsAddress = (crunch) => {
        return web3_js_1.PublicKey.findProgramAddressSync([Buffer.from(SEED_CRUNCH_MODELS), crunch.toBuffer()], program.programId)[0];
    };
    const getCrunchModels = async (crunch, commitment) => {
        const crunchModelsAddress = getCrunchModelsAddress(crunch);
        return {
            address: crunchModelsAddress,
            account: await program.account.crunchModels.fetch(crunchModelsAddress, commitment),
        };
    };
    const getCheckpointAddress = (crunchAddress, checkpointIndex) => {
        const checkpointIndexBytes = Buffer.alloc(2);
        checkpointIndexBytes.writeUInt16LE(checkpointIndex, 0);
        return web3_js_1.PublicKey.findProgramAddressSync([Buffer.from(SEED_PAYOUT_CHECKPOINT), crunchAddress.toBuffer(), checkpointIndexBytes], program.programId)[0];
    };
    const getCheckpoint = async (checkpointAddress, commitment) => {
        return await program.account.checkpoint.fetch(checkpointAddress, commitment);
    };
    const getCurrentCheckpoint = async (crunchAddress, commitment) => {
        const crunch = await getCrunch(crunchAddress, commitment);
        loglevel_1.default.info("getting current payout checkpoint by index", crunch.lastCheckpointIndex);
        loglevel_1.default.info("crunch in service", crunchAddress.toBase58(), crunch);
        const checkpointAddress = getCheckpointAddress(crunchAddress, crunch.lastCheckpointIndex);
        try {
            return {
                address: checkpointAddress,
                account: await program.account.checkpoint.fetch(checkpointAddress, commitment),
            };
        }
        catch (e) {
            loglevel_1.default.error("Error fetching payout checkpoint", e);
            //assume the checkpoint does not exist
            if (e instanceof Error && e.message.includes("Account does not exist")) {
                return null;
            }
            throw e;
        }
    };
    const getCheckpointsForCrunch = async (crunchAddress) => {
        const checkpoints = await program.account.checkpoint.all([
            {
                memcmp: {
                    offset: 8 + 1, // Offset for the `crunch` field in the Checkpoint data, is 8 bytes for the discriminator and 1 byte for the status
                    bytes: bytes_1.bs58.encode(Buffer.from(crunchAddress.toBuffer())), // crunch: crunchAddress
                },
            },
        ]);
        return checkpoints
            .map((checkpoint) => ({
            address: checkpoint.publicKey,
            account: checkpoint.account,
        }))
            .sort((a, b) => a.account.index - b.account.index);
    };
    const getPayoutClaimRecordAddress = (crunchAddress, cruncherAddress) => {
        return web3_js_1.PublicKey.findProgramAddressSync([
            Buffer.from(SEED_PAYOUT_CHECKPOINT_CLAIM_RECORD),
            crunchAddress.toBuffer(),
            cruncherAddress.toBuffer(),
        ], program.programId)[0];
    };
    const getPayoutClaimRecordForCruncher = async (crunchAddress, cruncherAddress, commitment) => {
        const claimRecordAddress = getPayoutClaimRecordAddress(crunchAddress, cruncherAddress);
        return {
            address: claimRecordAddress,
            account: await program.account.checkpointClaimRecord.fetch(claimRecordAddress, commitment),
        };
    };
    const getCruncherIndexInCrunch = (crunch, cruncherAddress) => {
        let cruncher_index = crunch.crunchers.findIndex((cruncher) => cruncher.toBase58() === cruncherAddress.toBase58());
        return cruncher_index;
    };
    return {
        getCheckpointsForCrunch,
        getCoordinatorAddress,
        getCoordinatorConfigAddress,
        getCrunchAddress,
        getCrunch,
        getCoordinatorConfig,
        getCruncherAddress,
        getCruncher,
        getModelAddress,
        getModelByAddress,
        getModel,
        getCrunchModelsAddress,
        getCrunchModels,
        getCheckpointAddress,
        getCurrentCheckpoint,
        getCheckpoint,
        getPayoutClaimRecordForCruncher,
        getCruncherIndexInCrunch,
    };
};
exports.CrunchAccountServiceWithContext = CrunchAccountServiceWithContext;
//# sourceMappingURL=crunch.account.service.js.map