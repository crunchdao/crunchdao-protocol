import * as anchor from "@coral-xyz/anchor";
import { IdlAccounts } from "@coral-xyz/anchor";
import { PublicKey } from "@solana/web3.js";
import { Coordinator } from "../../target/types/coordinator";
type CoordinatorConfig = IdlAccounts<Coordinator>["coordinatorConfig"];
import { CrunchAccount } from "./crunch.account.service";
export declare function createCoordinatorConfig(coordinatorProgram: anchor.Program<Coordinator>, config: CoordinatorConfig): Promise<string>;
export declare function getCrunchesForCoordinator(coordinatorProgram: anchor.Program<Coordinator>, coordinatorAddress: PublicKey): Promise<CrunchAccount[]>;
export declare function registerCoordinator(coordinatorProgram: anchor.Program<Coordinator>, name: string): Promise<string>;
export declare function approveCoordinator(coordinatorProgram: anchor.Program<Coordinator>, coordinatorPubkey: PublicKey): Promise<string>;
export declare function rejectCoordinator(coordinatorProgram: anchor.Program<Coordinator>, coordinatorWalletPubkey: PublicKey): Promise<string>;
export declare function updateClaimExpirySeconds(coordinatorProgram: anchor.Program<Coordinator>, claimExpirySeconds: number): Promise<string>;
export declare const getCoordinatorAddress: (program: anchor.Program<Coordinator>, ownerKey: PublicKey) => anchor.web3.PublicKey;
export declare const getCoordinator: (program: anchor.Program<Coordinator>, ownerKey: PublicKey) => Promise<{
    state: ({
        approved?: undefined;
        rejected?: undefined;
    } & {
        pending: Record<string, never>;
    }) | ({
        pending?: undefined;
        rejected?: undefined;
    } & {
        approved: Record<string, never>;
    }) | ({
        pending?: undefined;
        approved?: undefined;
    } & {
        rejected: Record<string, never>;
    });
    owner: anchor.web3.PublicKey;
    bump: number;
    name: string;
}>;
export declare const getCoordinatorConfigAddress: (program: anchor.Program<Coordinator>) => anchor.web3.PublicKey;
export declare const getCoordinatorConfig: (program: anchor.Program<Coordinator>) => Promise<{
    bump: number;
    coordinatorAdminAuthority: anchor.web3.PublicKey;
    proposedCoordinatorAdminAuthority: anchor.web3.PublicKey | null;
    rewardProgramAuthority: anchor.web3.PublicKey;
    slashCustody: anchor.web3.PublicKey;
    usdcMint: anchor.web3.PublicKey;
    burnMarginPercentage: number;
    foundationMarginPercentage: number;
    foundationWallet: anchor.web3.PublicKey;
    burnWallet: anchor.web3.PublicKey;
    claimExpirySeconds: number;
}>;
export declare const setupMarginATAs: (program: anchor.Program<Coordinator>) => Promise<void>;
export declare const getActiveCoordinator: (program: anchor.Program<Coordinator>) => Promise<anchor.ProgramAccount<{
    state: ({
        approved?: undefined;
        rejected?: undefined;
    } & {
        pending: Record<string, never>;
    }) | ({
        pending?: undefined;
        rejected?: undefined;
    } & {
        approved: Record<string, never>;
    }) | ({
        pending?: undefined;
        approved?: undefined;
    } & {
        rejected: Record<string, never>;
    });
    owner: anchor.web3.PublicKey;
    bump: number;
    name: string;
}>[]>;
export {};
//# sourceMappingURL=coordinator.service.d.ts.map