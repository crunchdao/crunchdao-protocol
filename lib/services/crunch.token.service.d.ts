import { Program } from "@coral-xyz/anchor";
import { PublicKey } from "@solana/web3.js";
import { Account } from "@solana/spl-token";
import { Coordinator } from "../../target/types/coordinator";
export declare function getOrCreateAssociatedTokenAccountWithWallet(program: Program<Coordinator>, WALLET_PUBLIC_KEY: PublicKey, mint: PublicKey, owner: PublicKey, allowOwnerOffCurve: boolean, programId: PublicKey, associatedTokenProgramId: PublicKey): Promise<Account>;
//# sourceMappingURL=crunch.token.service.d.ts.map