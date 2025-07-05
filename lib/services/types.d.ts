import { PublicKey } from "@solana/web3.js";
import { ModelAccount } from "./crunch.account.service";
import { DesiredState } from "./crunch.service";
export type AccountWithAddress<T> = {
    address: PublicKey;
    account: T;
};
export type CruncherModelWithDesiredState = ModelAccount & {
    desiredState: DesiredState;
};
export type Prize = {
    prizeId: string;
    timestamp: number;
    model: string;
    prize: number;
};
//# sourceMappingURL=types.d.ts.map