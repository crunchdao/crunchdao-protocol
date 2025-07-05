"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.usdcInLowestDenomination = void 0;
exports.waitForConfirmation = waitForConfirmation;
const COMMITMENT_PROGRESS = ['processed', 'confirmed', 'finalized'];
async function waitForConfirmation(signature, connection, timeout = 30000, commitment) {
    const startTime = Date.now();
    commitment = commitment ? commitment : "confirmed";
    const commitmentIndex = COMMITMENT_PROGRESS.indexOf(commitment);
    // eslint-disable-next-line no-constant-condition
    while (true) {
        // Fetch the signature status
        const { value } = await connection.getSignatureStatuses([signature]);
        const status = value[0];
        if (status) {
            const currentCommitmentIndex = COMMITMENT_PROGRESS.indexOf(status.confirmationStatus);
            if (currentCommitmentIndex >= commitmentIndex) {
                return status;
            }
        }
        // Check for timeout
        if (Date.now() - startTime > timeout) {
            throw new Error(`Transaction confirmation timed out waiting for ${commitment} confirmation`);
        }
        // Delay before retrying
        await new Promise((resolve) => setTimeout(resolve, 500));
    }
}
const usdcInLowestDenomination = (payoutAmount) => payoutAmount * 10 ** 6;
exports.usdcInLowestDenomination = usdcInLowestDenomination;
//# sourceMappingURL=utils.js.map