import { Commitment, Connection, SignatureStatus } from "@solana/web3.js";
export declare function waitForConfirmation(signature: string, connection: Connection, timeout?: number, commitment?: Commitment): Promise<SignatureStatus>;
export declare const usdcInLowestDenomination: (payoutAmount: number) => number;
//# sourceMappingURL=utils.d.ts.map