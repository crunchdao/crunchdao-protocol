"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.CrunchServiceWithContext = void 0;
const anchor_1 = require("@coral-xyz/anchor");
const web3_js_1 = require("@solana/web3.js");
const spl_token_1 = require("@solana/spl-token");
const loglevel_1 = __importDefault(require("loglevel"));
const bytes_1 = require("@coral-xyz/anchor/dist/cjs/utils/bytes");
const crunch_token_service_1 = require("./crunch.token.service");
const crunch_account_service_1 = require("./crunch.account.service");
const utils_1 = require("../utils/utils");
const idlutils_1 = require("../utils/idlutils");
const CrunchServiceWithContext = function (context) {
    const { program } = context;
    const crunchAccountService = (0, crunch_account_service_1.CrunchAccountServiceWithContext)({
        program,
    });
    const WALLET_PUBLIC_KEY = program.provider.wallet.publicKey;
    const getProgram = () => program;
    const getAccountService = () => crunchAccountService;
    async function createCrunch(crunchData) {
        const maxCrunchNameLength = (0, idlutils_1.getConstantIntValue)(program, "maxCrunchNameLength");
        if (crunchData.name.length > maxCrunchNameLength) {
            throw new Error(`Crunch name can be maximal ${maxCrunchNameLength} characters`);
        }
        const config = await crunchAccountService.getCoordinatorConfig();
        loglevel_1.default.info("creating crunch", crunchData.name);
        await program.methods
            .createCrunch(crunchData.name, new anchor_1.BN((0, utils_1.usdcInLowestDenomination)(crunchData.payoutAmount)), crunchData.maxModelsPerCruncher)
            .accounts({
            usdcMint: config.usdcMint,
        })
            .rpc();
        const crunchAddress = crunchAccountService.getCrunchAddress(crunchData.name);
        return await crunchAccountService.getCrunch(crunchAddress);
    }
    async function depositRewardUsdc(crunchAddress, amount) {
        const config = await crunchAccountService.getCoordinatorConfig();
        loglevel_1.default.info("depositing usdc", crunchAddress.toBase58(), amount, WALLET_PUBLIC_KEY.toBase58(), config.usdcMint.toBase58());
        const fromAta = await (0, spl_token_1.getAssociatedTokenAddress)(config.usdcMint, WALLET_PUBLIC_KEY);
        const crunch = await crunchAccountService.getCrunch(crunchAddress);
        loglevel_1.default.info("fromAta Address", fromAta.toBase58(), "to Address", crunch.rewardVault.toBase58());
        const ix = (0, spl_token_1.createTransferInstruction)(fromAta, crunch.rewardVault, WALLET_PUBLIC_KEY, // user must be the signer
        (0, utils_1.usdcInLowestDenomination)(amount));
        const connection = program.provider.connection;
        // Sign transaction, broadcast, and confirm
        const blockhash = await connection.getLatestBlockhash();
        const transaction = new web3_js_1.Transaction().add(ix);
        transaction.recentBlockhash = blockhash.blockhash;
        transaction.feePayer = WALLET_PUBLIC_KEY;
        const signed = await program.provider.wallet.signTransaction(transaction);
        const signature = await connection.sendRawTransaction(signed.serialize());
        loglevel_1.default.debug("Transaction sent: ", signature);
        return signature;
    }
    async function startCrunch(crunchName) {
        loglevel_1.default.info("starting crunch", crunchName, program.provider.wallet.publicKey.toBase58());
        const crunchAddress = crunchAccountService.getCrunchAddress(crunchName);
        const crunch = await crunchAccountService.getCrunch(crunchAddress);
        loglevel_1.default.info("crunch", crunch);
        const config = await crunchAccountService.getCoordinatorConfig();
        const tx = await program.methods
            .startCrunch(crunchName)
            .accounts({
            usdcMint: config.usdcMint,
        })
            .rpc();
        return tx;
    }
    async function endCrunch(crunchName) {
        const endCrunchTx = await program.methods.endCrunch(crunchName).rpc();
        const payoutMarginTx = await payoutMargin(crunchName);
        return endCrunchTx;
    }
    const getModelMap = async () => {
        const allModels = await program.account.model.all();
        //create a map of modelId to modelKey
        const modelIdToModelKey = new Map();
        allModels.forEach((model) => {
            modelIdToModelKey.set(model.account.id, {
                account: model.account,
                address: model.publicKey,
            });
        });
        return modelIdToModelKey;
    };
    async function checkpointInitialize(crunchName, prizes, options) {
        if (prizes.length == 0) {
            throw new Error("No prizes provided");
        }
        const groupPrizesByCruncherIndex = options?.groupPrizesByCruncherIndex ?? true;
        const crunchAddress = crunchAccountService.getCrunchAddress(crunchName);
        const crunch = await crunchAccountService.getCrunch(crunchAddress);
        const config = await crunchAccountService.getCoordinatorConfig();
        const lastCheckpointIndex = crunch.lastCheckpointIndex;
        const maxPrizesInCheckpoint = (0, idlutils_1.getConstantIntValue)(program, "maxPrizesInCheckpoint");
        if (prizes.length > maxPrizesInCheckpoint) {
            throw new Error(`Too many prizes: ${prizes.length} > ${maxPrizesInCheckpoint}`);
        }
        //there is no direct access from modelId to modelKey, so we need to iterate over all models
        //TODO find a better way to do this
        const modelIdToModelKey = await getModelMap();
        loglevel_1.default.info("payoutCheckpointInitialize::lastCheckpointIndex::length", lastCheckpointIndex, prizes.length);
        const tokenAccountCache = new Set();
        //initialize the token accounts for all crunchers that are in the prizes
        //do it here because then the coordinator will pay for the account creation
        prizes.forEach(async (prize) => {
            const modelWithAddress = modelIdToModelKey.get(prize.model);
            if (!modelWithAddress) {
                throw new Error(`Model address not found for modelId ${prize.model}`);
            }
            const cruncherAddress = modelWithAddress.account.owner;
            if (tokenAccountCache.has(cruncherAddress)) {
                return;
            }
            const cruncher = await program.account.cruncher.fetch(cruncherAddress);
            await (0, crunch_token_service_1.getOrCreateAssociatedTokenAccountWithWallet)(program, WALLET_PUBLIC_KEY, config.usdcMint, cruncher.wallet, true, spl_token_1.TOKEN_PROGRAM_ID, spl_token_1.ASSOCIATED_TOKEN_PROGRAM_ID);
            tokenAccountCache.add(cruncherAddress);
        });
        const onChainPrizes = prizes.map((prize) => {
            loglevel_1.default.debug("payoutCheckpointInitialize::prize", prize);
            const modelWithAddress = modelIdToModelKey.get(prize.model);
            if (modelWithAddress == undefined) {
                throw new Error(`Model address not found for modelId ${prize.model}`);
            }
            loglevel_1.default.debug("payoutCheckpointInitialize::modelAddress", modelWithAddress.address.toBase58());
            const cruncher_index = crunchAccountService.getCruncherIndexInCrunch(crunch, modelWithAddress.account.owner);
            if (cruncher_index == -1) {
                throw new Error(`Cruncher not found for modelId ${prize.model}`);
            }
            return {
                prize: (0, utils_1.usdcInLowestDenomination)(prize.prize),
                cruncherIndex: cruncher_index,
            };
        });
        //group the prizes by cruncherIndex and sum the prize amounts
        const prizesSummedByCruncherIndex = onChainPrizes.reduce((acc, prize) => {
            acc[prize.cruncherIndex] = (acc[prize.cruncherIndex] || 0) + prize.prize;
            return acc;
        }, {});
        const onChainPrizesWithSummedAmounts = groupPrizesByCruncherIndex
            ? Object.entries(prizesSummedByCruncherIndex).map(([cruncherIndex, prize]) => ({
                prize: new anchor_1.BN(prize),
                cruncherIndex: parseInt(cruncherIndex),
            }))
            : onChainPrizes.map((prize) => ({
                prize: new anchor_1.BN(prize.prize),
                cruncherIndex: prize.cruncherIndex,
            }));
        loglevel_1.default.info("payoutCheckpointInitialize::creating checkpoint len prizes = ", onChainPrizesWithSummedAmounts.length);
        const maxPrizesInBatch = (0, idlutils_1.getConstantIntValue)(program, "maxPrizesInBatch");
        //slice the prizes into batches of maxPrizesInCheckpoint
        const batches = [];
        for (let i = 0; i < onChainPrizesWithSummedAmounts.length; i += maxPrizesInBatch) {
            batches.push(onChainPrizesWithSummedAmounts.slice(i, i + maxPrizesInBatch));
        }
        loglevel_1.default.info("payoutCheckpointInitialize::batches", batches.length);
        const checkPointPda = crunchAccountService.getCheckpointAddress(crunchAddress, crunch.lastCheckpointIndex + 1);
        const tx = await program.methods
            .checkpointInitialize(crunchName, batches[0], batches.length == 1)
            .accounts({
            checkpoint: checkPointPda,
        })
            .rpc();
        loglevel_1.default.info("payoutCheckpointInitialize::batches:initialize", batches[0].length);
        for (let i = 1; i < batches.length; i++) {
            loglevel_1.default.info("payoutCheckpointInitialize::batches:adding", batches[i].length);
            await program.methods
                .checkpointAddPrizes(crunchName, batches[i], i == batches.length - 1)
                .rpc();
            loglevel_1.default.info("payoutCheckpointInitialize::batches:added", batches[i].length);
        }
        loglevel_1.default.info("payoutCheckpointInitialize::batches:all", batches.length);
        return tx;
    }
    async function getCheckpointsForStakingRewardProcessing(limit) {
        const accounts = await program.account.checkpoint.all([
            {
                memcmp: {
                    offset: 8, // Offset for the `status` field in the coordinator data
                    bytes: bytes_1.bs58.encode([2]), // status: CheckpointStatus.Finished
                },
            },
        ]);
        return accounts.map((account) => account.account).slice(0, limit);
    }
    async function drainUsdcFromCrunch(crunchName) {
        const config = await crunchAccountService.getCoordinatorConfig();
        const toAta = await (0, spl_token_1.getAssociatedTokenAddress)(config.usdcMint, WALLET_PUBLIC_KEY);
        const crunchAddress = crunchAccountService.getCrunchAddress(crunchName);
        const crunch = await crunchAccountService.getCrunch(crunchAddress);
        const vaultAddress = crunch.rewardVault;
        await (0, spl_token_1.getAccount)(program.provider.connection, vaultAddress);
        const tx = await program.methods
            .drainUsdc(crunchName)
            .accounts({
            usdcMint: config.usdcMint,
            rewardVault: crunch.rewardVault,
            userAta: toAta,
        })
            .rpc();
        return tx;
    }
    async function payoutMargin(crunchName) {
        const config = await crunchAccountService.getCoordinatorConfig();
        const foundationWalletAta = (0, spl_token_1.getAssociatedTokenAddressSync)(config.usdcMint, config.foundationWallet);
        const burnWalletAta = (0, spl_token_1.getAssociatedTokenAddressSync)(config.usdcMint, config.burnWallet);
        loglevel_1.default.info("payout margin to wallets", foundationWalletAta.toBase58(), burnWalletAta.toBase58(), config.foundationWallet.toBase58(), config.burnWallet.toBase58());
        const tx = await program.methods
            .payoutMargin(crunchName)
            .accounts({
            usdcMint: config.usdcMint,
            foundationWalletAta: foundationWalletAta,
            burnWalletAta: burnWalletAta,
        })
            .rpc();
        return tx;
    }
    return {
        getProgram,
        getAccountService,
        createCrunch,
        startCrunch,
        endCrunch,
        checkpointInitialize,
        getCheckpointsForStakingRewardProcessing,
        payoutMargin,
        depositRewardUsdc,
        drainUsdcFromCrunch,
    };
};
exports.CrunchServiceWithContext = CrunchServiceWithContext;
//# sourceMappingURL=crunch.service.js.map