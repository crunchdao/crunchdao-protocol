import { IdlAccounts, Program } from "@coral-xyz/anchor";
import { PublicKey } from "@solana/web3.js";
import { Coordinator } from "../../target/types/coordinator";
import { CrunchAccountService, CrunchAccount } from "./crunch.account.service";
export type HardwareType = "GPU" | "CPU";
export type DesiredState = "START" | "STOP";
type PayoutCheckpoint = IdlAccounts<Coordinator>["checkpoint"];
import { Prize } from "./types";
type CrunchData = {
    name: string;
    payoutAmount: number;
    maxModelsPerCruncher: number;
};
type PayoutCheckpointInitializeOptions = {
    groupPrizesByCruncherIndex: boolean;
};
export type CrunchService = {
    getProgram: () => Program<Coordinator>;
    getAccountService: () => CrunchAccountService;
    createCrunch: (crunchData: CrunchData) => Promise<CrunchAccount>;
    startCrunch: (crunchName: string) => Promise<string>;
    endCrunch: (crunchName: string) => Promise<string>;
    checkpointInitialize: (crunchName: string, prizes: Prize[], options?: PayoutCheckpointInitializeOptions) => Promise<string>;
    getCheckpointsForStakingRewardProcessing: (limit: number) => Promise<PayoutCheckpoint[]>;
    payoutMargin: (crunchName: string) => Promise<string>;
    depositRewardUsdc: (crunchAddress: PublicKey, amount: number) => Promise<string>;
    drainUsdcFromCrunch: (crunchName: string) => Promise<string>;
};
type CrunchContext = {
    program: Program<Coordinator>;
};
export declare const CrunchServiceWithContext: (context: CrunchContext) => CrunchService;
export {};
//# sourceMappingURL=crunch.service.d.ts.map