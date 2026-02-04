import { Connection, Keypair, PublicKey } from "@solana/web3.js";
import { StakingClient as SDKStakingClient, StakingClientConfig, Network } from "@crunchdao/sdk";
import { GlobalConfig, CliConfig } from "../shared/config";
import fs from "fs";

// Adapter wallet for CLI use
class CliWallet {
  constructor(public readonly publicKey: PublicKey, private readonly keypair: Keypair) {}

  async signTransaction<T extends { serialize(): Uint8Array }>(tx: T): Promise<T> {
    // For transactions that have a sign method
    if ("sign" in tx && typeof (tx as any).sign === "function") {
      (tx as any).sign([this.keypair]);
    }
    return tx;
  }

  async signAllTransactions<T extends { serialize(): Uint8Array }>(txs: T[]): Promise<T[]> {
    return Promise.all(txs.map((tx) => this.signTransaction(tx)));
  }
}

function getNetworkFromConfig(config: CliConfig): Network {
  switch (config.network) {
    case "mainnet-beta":
      return "mainnet";
    case "devnet":
      return "devnet";
    case "testnet":
      return "testnet";
    case "localhost":
    default:
      return "localnet";
  }
}

function getRpcUrl(config: CliConfig): string {
  if (config.rpcUrl) {
    return config.rpcUrl;
  }

  switch (config.network) {
    case "mainnet-beta":
      return "https://api.mainnet-beta.solana.com";
    case "devnet":
      return "https://api.devnet.solana.com";
    case "testnet":
      return "https://api.testnet.solana.com";
    case "localhost":
    default:
      return "http://127.0.0.1:8899";
  }
}

function loadKeypair(walletPath?: string): Keypair {
  const path = walletPath || `${process.env.HOME}/.config/solana/id.json`;

  if (!fs.existsSync(path)) {
    throw new Error(
      `Wallet file not found: ${path}. Please specify a wallet with --wallet or create one.`
    );
  }

  const secretKey = JSON.parse(fs.readFileSync(path, "utf8"));
  return Keypair.fromSecretKey(Uint8Array.from(secretKey));
}

export class StakingClient {
  private sdkClient: SDKStakingClient;
  private connection: Connection;
  private wallet: CliWallet;

  constructor(globalConfig: GlobalConfig) {
    const config = globalConfig.toObject();
    const rpcUrl = getRpcUrl(config);
    const keypair = loadKeypair(config.wallet);

    this.connection = new Connection(rpcUrl, "confirmed");
    this.wallet = new CliWallet(keypair.publicKey, keypair);

    const sdkConfig: StakingClientConfig = {
      connection: this.connection,
      network: getNetworkFromConfig(config),
      wallet: this.wallet as any, // AnchorWallet compatible
    };

    this.sdkClient = new SDKStakingClient(sdkConfig);
  }

  async deposit(amount: number): Promise<{ signature: string; amount: number }> {
    // Convert to lamports (assuming 9 decimals)
    const amountLamports = BigInt(Math.floor(amount * 1_000_000_000));
    const signature = await this.sdkClient.depositAmount(amountLamports);
    return { signature, amount };
  }

  async withdraw(amount: number): Promise<{ signature: string; amount: number }> {
    const amountLamports = BigInt(Math.floor(amount * 1_000_000_000));
    const signature = await this.sdkClient.withdrawAmount(amountLamports);
    return { signature, amount };
  }

  async delegate(
    coordinator: string,
    amount: number
  ): Promise<{ signature: string; coordinator: string; amount: number }> {
    const coordinatorPubkey = new PublicKey(coordinator);
    const amountLamports = BigInt(Math.floor(amount * 1_000_000_000));
    const signature = await this.sdkClient.stakeToCoordinator(coordinatorPubkey, amountLamports);
    return { signature, coordinator, amount };
  }

  async undelegate(
    coordinator: string,
    amount: number
  ): Promise<{ signature: string | null; coordinator: string; amount: number }> {
    const coordinatorPubkey = new PublicKey(coordinator);
    const amountLamports = BigInt(Math.floor(amount * 1_000_000_000));
    const signature = await this.sdkClient.unstakeFromCoordinator(
      coordinatorPubkey,
      amountLamports
    );
    return { signature, coordinator, amount };
  }

  async getPositions(): Promise<Array<{ coordinator: string; amount: string; state: string }>> {
    const positionsData = await this.sdkClient.getStakingPositions();

    if (!positionsData) {
      return [];
    }

    const positions = positionsData.getCoordinatorPositions();
    return positions.map((position) => ({
      coordinator:
        position.targetWithParameters.coordinatorPool?.coordinator?.toBase58() || "unknown",
      amount: (Number(position.amount) / 1_000_000_000).toFixed(9),
      state: "active", // Simplified for now
    }));
  }

  async getAvailableBalance(): Promise<string> {
    const available = await this.sdkClient.getAvailableAmountToStake();
    return (Number(available) / 1_000_000_000).toFixed(9);
  }

  async getRewards(): Promise<{
    total: number;
    rewards: Array<{ coordinator: string; amount: string }>;
  }> {
    try {
      const result = await this.sdkClient.getClaimableRewards();
      const total = Number(result.totalRewards) / 1_000_000_000;
      return {
        total,
        rewards: [{ coordinator: "all", amount: total.toFixed(9) }],
      };
    } catch {
      return { total: 0, rewards: [] };
    }
  }

  async claimRewards(): Promise<{ signature: string; amount: string }> {
    const rewards = await this.getRewards();
    const signature = await this.sdkClient.claimRewards();
    return { signature, amount: rewards.total.toFixed(9) };
  }

  async getStakingAccounts(): Promise<{ stakingAccount: string; depositAccount: string }> {
    const stakingPositionsAddress = await this.sdkClient.getStakingPositionsAddress();
    const depositAccount = this.sdkClient.getDepositCrnchAccount();

    return {
      stakingAccount: stakingPositionsAddress.toBase58(),
      depositAccount: (await depositAccount).address.toBase58(),
    };
  }

  async getPositionAccounts(): Promise<Array<{ address: string; type: string }>> {
    const positionsData = await this.sdkClient.getStakingPositions();

    if (!positionsData) {
      return [];
    }

    const stakingPositionsAddress = await this.sdkClient.getStakingPositionsAddress();
    return [{ address: stakingPositionsAddress.toBase58(), type: "positions" }];
  }
}
