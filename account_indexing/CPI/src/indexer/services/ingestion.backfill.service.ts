import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PublicKey } from '@solana/web3.js';

export interface RawAccountData {
  pubkey: string;
  account: {
    lamports: number;
    owner: string;
    data: [string, string]; // [data, encoding]
    executable: boolean;
    rentEpoch: number;
    space: number;
  };
}

interface HeliusV2Response {
  jsonrpc: string;
  id: string;
  result: {
    accounts: RawAccountData[];
    paginationKey: string | null;
    totalResults: number;
  };
}

/**
 * IngestionBackfillService - Fetches raw account data from Helius API for historical backfill
 * This service handles historical backfill using getProgramAccountsV2
 * For real-time ingestion, see IngestionRealtimeService
 */
@Injectable()
export class IngestionBackfillService {
  private readonly logger = new Logger(IngestionBackfillService.name);
  private readonly heliusEndpoint: string;
  private readonly programId: string;

  constructor(private configService: ConfigService) {
    const apiKey = this.configService.get<string>('HELIUS_API_KEY');
    const cluster = this.configService.get<string>('SOLANA_CLUSTER', 'devnet');
    this.programId = this.configService.get<string>(
      'COORDINATOR_PROGRAM_ID',
      'CRGhjZGv6ttKt8AiqEZd2ZBW7Kp14zXUKjUykoR29LbN',
    );

    if (!apiKey) {
      throw new Error('HELIUS_API_KEY is required');
    }

    this.heliusEndpoint = `https://${cluster}.helius-rpc.com/?api-key=${apiKey}`;
    this.logger.log(`Initialized with cluster: ${cluster}`);
    this.logger.log(`Program ID: ${this.programId}`);
  }

  /**
   * Fetch a single page of program accounts
   */
  async fetchPage(options: {
    encoding?: 'base58' | 'base64' | 'jsonParsed';
    limit?: number;
    paginationKey?: string | null;
    changedSinceSlot?: number;
  } = {}): Promise<{
    accounts: RawAccountData[];
    paginationKey: string | null;
    totalResults: number;
  }> {
    const encoding = options.encoding || 'base64';
    const limit = options.limit || 10000; // Max 10,000 per request

    const params: any = {
      encoding,
      limit,
    };

    if (options.paginationKey) {
      params.paginationKey = options.paginationKey;
    }

    if (options.changedSinceSlot) {
      params.changedSinceSlot = options.changedSinceSlot;
    }

    const requestBody = {
      jsonrpc: '2.0',
      id: '1',
      method: 'getProgramAccountsV2',
      params: [this.programId, params],
    };

    try {
      const response = await fetch(this.heliusEndpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestBody),
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = (await response.json()) as HeliusV2Response;

      if (!data.result) {
        throw new Error(`No result in response: ${JSON.stringify(data)}`);
      }

      return {
        accounts: data.result.accounts,
        paginationKey: data.result.paginationKey,
        totalResults: data.result.totalResults,
      };
    } catch (error) {
      this.logger.error('Error fetching page from Helius', error);
      throw error;
    }
  }

  /**
   * Fetch ALL program accounts with automatic pagination
   */
  async fetchAll(options: {
    encoding?: 'base58' | 'base64' | 'jsonParsed';
    changedSinceSlot?: number;
    onProgress?: (fetched: number, total: number, page: number) => void;
  } = {}): Promise<RawAccountData[]> {
    const allAccounts: RawAccountData[] = [];
    let paginationKey: string | null = null;
    let page = 0;

    this.logger.log('Starting account fetch with pagination');
    this.logger.log(`Encoding: ${options.encoding || 'base64'}`);
    if (options.changedSinceSlot) {
      this.logger.log(`Changed since slot: ${options.changedSinceSlot}`);
    }

    do {
      page++;
      this.logger.log(`Fetching page ${page}...`);

      const result = await this.fetchPage({
        encoding: options.encoding,
        paginationKey,
        changedSinceSlot: options.changedSinceSlot,
        limit: 10000,
      });

      allAccounts.push(...result.accounts);
      paginationKey = result.paginationKey;

      this.logger.log(
        `Page ${page}: ${result.accounts.length} accounts (Total: ${allAccounts.length}/${result.totalResults})`,
      );

      if (options.onProgress) {
        options.onProgress(allAccounts.length, result.totalResults, page);
      }
    } while (paginationKey !== null);

    this.logger.log(`Completed: Fetched ${allAccounts.length} accounts in ${page} page(s)`);
    return allAccounts;
  }

  /**
   * Validate program ID
   */
  validateProgramId(programId: string): boolean {
    try {
      new PublicKey(programId);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Get program ID being indexed
   */
  getProgramId(): string {
    return this.programId;
  }
}
