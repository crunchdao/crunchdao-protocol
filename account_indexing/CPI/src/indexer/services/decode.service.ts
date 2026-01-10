import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as anchor from '@coral-xyz/anchor';
import * as fs from 'fs';
import * as path from 'path';
import { RawAccountData } from './ingestion.backfill.service';

export interface DecodedAccount {
  address: string;
  accountType: string;
  data: any;
  raw: {
    lamports: number;
    owner: string;
    space: number;
    rentEpoch: number;
    discriminator: string;
  };
}

/**
 * DecodeService - Decodes raw Solana account data using Anchor IDL
 * Handles Borsh deserialization and account type identification
 */
@Injectable()
export class DecodeService implements OnModuleInit {
  private readonly logger = new Logger(DecodeService.name);
  private coder: anchor.BorshAccountsCoder | null = null;
  private accountTypes: string[] = [];
  private idlLoaded = false;

  constructor(private configService: ConfigService) {}

  async onModuleInit() {
    await this.loadIDL();
  }

  /**
   * Load Coordinator IDL and initialize coder
   */
  private async loadIDL(): Promise<void> {
    try {
      const idlPaths = [
        // Try multiple possible IDL locations
        path.join(process.cwd(), '..', '..', 'target', 'idl', 'coordinator.json'),
        path.join(process.cwd(), '..', '..', '..', 'target', 'idl', 'coordinator.json'),
        path.join(process.cwd(), 'idl', 'coordinator.json'),
        '/Users/boris/projects/crunch/crunchdao-protocol/target/idl/coordinator.json',
      ];

      for (const idlPath of idlPaths) {
        if (fs.existsSync(idlPath)) {
          const idl = JSON.parse(fs.readFileSync(idlPath, 'utf-8'));
          this.coder = new anchor.BorshAccountsCoder(idl);
          this.accountTypes = this.extractAccountTypes(idl);
          this.idlLoaded = true;

          this.logger.log(`Loaded IDL from: ${idlPath}`);
          this.logger.log(`Account types: ${this.accountTypes.join(', ')}`);
          return;
        }
      }

      this.logger.warn('Could not find Coordinator IDL file in any expected location');
      this.logger.warn('Tried paths:');
      idlPaths.forEach((p) => this.logger.warn(`  - ${p}`));
    } catch (error) {
      this.logger.error('Error loading IDL:', error);
    }
  }

  /**
   * Extract account type names from IDL
   */
  private extractAccountTypes(idl: any): string[] {
    if (!idl.accounts || !Array.isArray(idl.accounts)) {
      return [];
    }
    return idl.accounts.map((acc: any) => acc.name);
  }

  /**
   * Get discriminator from account data (first 8 bytes)
   */
  private getDiscriminator(dataBase64: string): string {
    try {
      const buffer = Buffer.from(dataBase64, 'base64');
      if (buffer.length < 8) {
        return 'INVALID';
      }
      return buffer.slice(0, 8).toString('hex');
    } catch {
      return 'ERROR';
    }
  }

  /**
   * Decode a single account
   */
  decode(rawAccount: RawAccountData): DecodedAccount | null {
    if (!this.idlLoaded || !this.coder) {
      this.logger.warn('IDL not loaded, cannot decode');
      return null;
    }

    const dataBase64 = rawAccount.account.data[0];
    const discriminator = this.getDiscriminator(dataBase64);

    try {
      const buffer = Buffer.from(dataBase64, 'base64');

      // Try each account type
      for (const accountType of this.accountTypes) {
        try {
          const decoded = this.coder.decode(accountType, buffer);
          if (decoded) {
            return {
              address: rawAccount.pubkey,
              accountType,
              data: this.serializeData(decoded),
              raw: {
                lamports: rawAccount.account.lamports,
                owner: rawAccount.account.owner,
                space: rawAccount.account.space,
                rentEpoch: rawAccount.account.rentEpoch,
                discriminator,
              },
            };
          }
        } catch {
          // This account type didn't match, try next
          continue;
        }
      }

      this.logger.warn(`Could not decode account ${rawAccount.pubkey} with discriminator ${discriminator}`);
      return null;
    } catch (error) {
      this.logger.error(`Error decoding account ${rawAccount.pubkey}:`, error);
      return null;
    }
  }

  /**
   * Decode multiple accounts
   */
  decodeAll(rawAccounts: RawAccountData[]): {
    decoded: DecodedAccount[];
    failed: number;
  } {
    if (!this.idlLoaded) {
      this.logger.error('IDL not loaded, cannot decode accounts');
      return { decoded: [], failed: rawAccounts.length };
    }

    const decoded: DecodedAccount[] = [];
    let failed = 0;

    for (const rawAccount of rawAccounts) {
      const result = this.decode(rawAccount);
      if (result) {
        decoded.push(result);
      } else {
        failed++;
      }
    }

    this.logger.log(`Decoded ${decoded.length} accounts, ${failed} failed`);
    return { decoded, failed };
  }

  /**
   * Serialize decoded data (convert BNs, PublicKeys to strings)
   */
  private serializeData(data: any): any {
    if (data === null || data === undefined) {
      return data;
    }

    // Handle BN (big number)
    if (data._isBN) {
      return data.toString();
    }

    // Handle PublicKey
    if (data.toBase58) {
      return data.toBase58();
    }

    // Handle arrays
    if (Array.isArray(data)) {
      return data.map((item) => this.serializeData(item));
    }

    // Handle objects
    if (typeof data === 'object') {
      const serialized: any = {};
      for (const key of Object.keys(data)) {
        serialized[key] = this.serializeData(data[key]);
      }
      return serialized;
    }

    // Primitives
    return data;
  }

  /**
   * Check if IDL is loaded
   */
  isReady(): boolean {
    return this.idlLoaded;
  }

  /**
   * Get loaded account types
   */
  getAccountTypes(): string[] {
    return [...this.accountTypes];
  }
}
