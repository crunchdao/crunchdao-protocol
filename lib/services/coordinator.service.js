"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getActiveCoordinator = exports.setupMarginATAs = exports.getCoordinatorConfig = exports.getCoordinatorConfigAddress = exports.getCoordinator = exports.getCoordinatorAddress = void 0;
exports.createCoordinatorConfig = createCoordinatorConfig;
exports.getCrunchesForCoordinator = getCrunchesForCoordinator;
exports.registerCoordinator = registerCoordinator;
exports.approveCoordinator = approveCoordinator;
exports.rejectCoordinator = rejectCoordinator;
exports.updateClaimExpirySeconds = updateClaimExpirySeconds;
const anchor = __importStar(require("@coral-xyz/anchor"));
const web3_js_1 = require("@solana/web3.js");
const bytes_1 = require("@coral-xyz/anchor/dist/cjs/utils/bytes");
const logging_1 = __importDefault(require("../utils/logging"));
const idlutils_1 = require("../utils/idlutils");
const spl_token_1 = require("@solana/spl-token");
const crunch_token_service_1 = require("./crunch.token.service");
const spl_token_2 = require("@solana/spl-token");
const COORDINATOR_SEED = "coordinator";
const COORDINATOR_CONFIG_SEED = "config";
async function createCoordinatorConfig(coordinatorProgram, config) {
    return await coordinatorProgram.methods.initConfig(config).rpc();
}
async function getCrunchesForCoordinator(coordinatorProgram, coordinatorAddress) {
    const crunches = await coordinatorProgram.account.crunch.all([
        {
            memcmp: {
                offset: 8, // Offset for the `coordinator` field in the Crunch data, it is the first field so only 8 bytes for the discriminator
                bytes: bytes_1.bs58.encode(Buffer.from(coordinatorAddress.toBuffer())), // coordinator: coordinatorAddress
            },
        },
    ]);
    return crunches.map((crunch) => crunch.account);
}
async function registerCoordinator(coordinatorProgram, name) {
    const maxCoordinatorNameLength = (0, idlutils_1.getConstantIntValue)(coordinatorProgram, "maxCoordinatorNameLength");
    if (name.length > maxCoordinatorNameLength) {
        throw new Error(`Coordinator name can be maximal ${maxCoordinatorNameLength} characters`);
    }
    return await coordinatorProgram.methods.registerCoordinator(name).rpc();
}
async function approveCoordinator(coordinatorProgram, coordinatorPubkey) {
    return await coordinatorProgram.methods
        .approveCoordinator()
        .accounts({
        coordinatorAuthority: coordinatorPubkey,
    })
        .rpc();
}
async function rejectCoordinator(coordinatorProgram, coordinatorWalletPubkey) {
    const coordinatorPubkey = (0, exports.getCoordinatorAddress)(coordinatorProgram, coordinatorWalletPubkey);
    const crunches = await getCrunchesForCoordinator(coordinatorProgram, coordinatorPubkey);
    logging_1.default.info("found crunches for coordinator", crunches.length);
    const rejectCoordinatorInstruction = await coordinatorProgram.methods
        .rejectCoordinator()
        .accounts({
        coordinatorAuthority: coordinatorWalletPubkey,
    })
        .instruction();
    const tx = new anchor.web3.Transaction();
    tx.add(rejectCoordinatorInstruction);
    for (const crunch of crunches) {
        //not sure what the max amount of slash instructions I can add to a single tx
        logging_1.default.info("Foundation takeover coordinator for crunch", crunch.name);
        const takeoverInstruction = await coordinatorProgram.methods
            .coordinatorFoundationTakeover(crunch.name)
            .instruction();
        tx.add(takeoverInstruction);
    }
    const txSignature = await anchor.web3.sendAndConfirmTransaction(coordinatorProgram.provider.connection, tx, [coordinatorProgram.provider.wallet.payer]);
    return txSignature;
}
async function updateClaimExpirySeconds(coordinatorProgram, claimExpirySeconds) {
    return await coordinatorProgram.methods.updateClaimExpirySeconds(claimExpirySeconds).rpc();
}
const getCoordinatorAddress = (program, ownerKey) => {
    return web3_js_1.PublicKey.findProgramAddressSync([Buffer.from(COORDINATOR_SEED), ownerKey.toBuffer()], program.programId)[0];
};
exports.getCoordinatorAddress = getCoordinatorAddress;
const getCoordinator = async (program, ownerKey) => {
    const address = (0, exports.getCoordinatorAddress)(program, ownerKey);
    logging_1.default.info("coordinatorAccount", address.toBase58());
    return await program.account.coordinator.fetch(address);
};
exports.getCoordinator = getCoordinator;
const getCoordinatorConfigAddress = (program) => {
    return web3_js_1.PublicKey.findProgramAddressSync([Buffer.from(COORDINATOR_CONFIG_SEED)], program.programId)[0];
};
exports.getCoordinatorConfigAddress = getCoordinatorConfigAddress;
const getCoordinatorConfig = async (program) => {
    const address = (0, exports.getCoordinatorConfigAddress)(program);
    return await program.account.coordinatorConfig.fetch(address);
};
exports.getCoordinatorConfig = getCoordinatorConfig;
const setupMarginATAs = async (program) => {
    const config = await (0, exports.getCoordinatorConfig)(program);
    const wallet = program.provider.wallet;
    const foundationWalletAta = await (0, crunch_token_service_1.getOrCreateAssociatedTokenAccountWithWallet)(program, wallet.publicKey, config.usdcMint, config.foundationWallet, true, spl_token_2.TOKEN_PROGRAM_ID, spl_token_1.ASSOCIATED_TOKEN_PROGRAM_ID);
    logging_1.default.info("foundationWalletAta", foundationWalletAta.address.toBase58());
    const burnWalletAta = await (0, crunch_token_service_1.getOrCreateAssociatedTokenAccountWithWallet)(program, wallet.publicKey, config.usdcMint, config.burnWallet, true, spl_token_2.TOKEN_PROGRAM_ID, spl_token_1.ASSOCIATED_TOKEN_PROGRAM_ID);
    logging_1.default.info("burnWalletAta", burnWalletAta.address.toBase58());
};
exports.setupMarginATAs = setupMarginATAs;
const getActiveCoordinator = async (program) => {
    return await program.account.coordinator.all([
        {
            memcmp: {
                offset: 8, // Offset for the `status` field in the coordinator data
                bytes: bytes_1.bs58.encode([1]), // Active status as a single byte
            },
        },
    ]);
};
exports.getActiveCoordinator = getActiveCoordinator;
//# sourceMappingURL=coordinator.service.js.map