import { PublicKey } from "@solana/web3.js";

export type NetworkConstants = {
  MULTISIG_ADDRESS: PublicKey;
  MULTISIG_VAULT: PublicKey;
  CRNCH_TOKEN: PublicKey;
  USDC_TOKEN: PublicKey;
};

const NETWORK_CONSTANTS: Record<string, NetworkConstants> = {
  "mainnet-beta": {
    MULTISIG_ADDRESS: new PublicKey("3SHcgiWakTgqbSR7GjvGjC1CmvEfDsreHRvvJjNCmW3E"),
    MULTISIG_VAULT: new PublicKey("CfXdyjEe8uRwxYfuPbpYjUCRMENgxC67GFhGCKaiprnQ"),
    CRNCH_TOKEN: null,
    USDC_TOKEN: new PublicKey("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"),
  },
  "devnet": {
    MULTISIG_ADDRESS: new PublicKey("3SHcgiWakTgqbSR7GjvGjC1CmvEfDsreHRvvJjNCmW3E"),
    MULTISIG_VAULT: new PublicKey("CfXdyjEe8uRwxYfuPbpYjUCRMENgxC67GFhGCKaiprnQ"),
    CRNCH_TOKEN: new PublicKey("C4L4irVHGyuj9KvqaeuFwq6cVmkDw473RwGobM9cnfvC"),
    USDC_TOKEN: new PublicKey("B9yyYFe3S6i2LVrZeEpXtyVVMUr4vzrQquzzb7pLsNhy"),
  },
  "localnet": {
    MULTISIG_ADDRESS: null,
    MULTISIG_VAULT: null,
    CRNCH_TOKEN: new PublicKey("C4L4irVHGyuj9KvqaeuFwq6cVmkDw473RwGobM9cnfvC"),
    USDC_TOKEN: new PublicKey("B9yyYFe3S6i2LVrZeEpXtyVVMUr4vzrQquzzb7pLsNhy"),
  },
} as const;

export const getNetworkConstants = (network: string): NetworkConstants => {
  return NETWORK_CONSTANTS[network];
};