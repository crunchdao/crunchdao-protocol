"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getOrCreateAssociatedTokenAccountWithWallet = getOrCreateAssociatedTokenAccountWithWallet;
const web3_js_1 = require("@solana/web3.js");
const spl_token_1 = require("@solana/spl-token");
const utils_1 = require("../utils/utils");
async function getOrCreateAssociatedTokenAccountWithWallet(program, WALLET_PUBLIC_KEY, mint, owner, allowOwnerOffCurve, programId, associatedTokenProgramId) {
    const connection = program.provider.connection;
    const associatedToken = await (0, spl_token_1.getAssociatedTokenAddress)(mint, owner, allowOwnerOffCurve, programId, associatedTokenProgramId);
    let account;
    try {
        account = await (0, spl_token_1.getAccount)(connection, associatedToken);
    }
    catch (error) {
        if (error instanceof spl_token_1.TokenAccountNotFoundError ||
            error instanceof spl_token_1.TokenInvalidAccountOwnerError) {
            try {
                const transaction = new web3_js_1.Transaction().add((0, spl_token_1.createAssociatedTokenAccountInstruction)(WALLET_PUBLIC_KEY, associatedToken, owner, mint, programId, associatedTokenProgramId));
                const blockhash = await connection.getLatestBlockhash();
                transaction.recentBlockhash = blockhash.blockhash;
                transaction.feePayer = WALLET_PUBLIC_KEY;
                const signed = await program.provider.wallet.signTransaction(transaction);
                const signature = await connection.sendRawTransaction(signed.serialize());
                await (0, utils_1.waitForConfirmation)(signature, connection);
                // eslint-disable-next-line no-empty
            }
            catch (error) { }
            account = await (0, spl_token_1.getAccount)(connection, associatedToken);
        }
        else {
            throw error;
        }
    }
    return account;
}
//# sourceMappingURL=crunch.token.service.js.map