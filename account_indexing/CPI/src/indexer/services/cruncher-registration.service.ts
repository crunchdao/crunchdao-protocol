import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PublicKey, Connection } from '@solana/web3.js';
import * as anchor from '@coral-xyz/anchor';
import * as fs from 'fs';
import * as path from 'path';

import { CruncherCrunchEntity } from '../../database/entities/cruncher-crunch.entity';
import { CruncherEntity } from '../../database/entities/cruncher.entity';
import { CrunchEntity } from '../../database/entities/crunch.entity';

/**
 * CheckpointClaimRecord account structure
 * Source: programs_shared/src/checkpoint.rs
 */
interface CheckpointClaimRecord {
  cruncherIndex: number;  // u16
  crunch: string;         // Pubkey
  checkpointIndex: number; // u16
  bump: number;           // u8
}

/**
 * CruncherRegistrationService - Builds cruncher_crunch junction table
 *
 * Uses CheckpointClaimRecord PDAs to derive cruncher registrations:
 * - PDA seeds: ["payout_checkpoint_claim_record", crunch_address, cruncher_address]
 * - Created during register_cruncher instruction for every cruncher registration
 * - Contains cruncher_index field needed for cruncher_index → cruncher_address mapping
 */
@Injectable()
export class CruncherRegistrationService {
  private readonly logger = new Logger(CruncherRegistrationService.name);
  private connection: Connection;
  private programId: PublicKey;
  private coder: anchor.BorshAccountsCoder | null = null;

  constructor(
    private configService: ConfigService,
    @InjectRepository(CruncherCrunchEntity)
    private cruncherCrunchRepo: Repository<CruncherCrunchEntity>,
    @InjectRepository(CruncherEntity)
    private cruncherRepo: Repository<CruncherEntity>,
    @InjectRepository(CrunchEntity)
    private crunchRepo: Repository<CrunchEntity>,
  ) {
    const cluster = this.configService.get<string>('SOLANA_CLUSTER', 'devnet');
    const apiKey = this.configService.get<string>('HELIUS_API_KEY');

    if (!apiKey) {
      throw new Error('HELIUS_API_KEY is required');
    }

    const rpcUrl = `https://${cluster}.helius-rpc.com/?api-key=${apiKey}`;
    this.connection = new Connection(rpcUrl, 'confirmed');

    const programIdStr = this.configService.get<string>(
      'COORDINATOR_PROGRAM_ID',
      'CRGhjZGv6ttKt8AiqEZd2ZBW7Kp14zXUKjUykoR29LbN',
    );
    this.programId = new PublicKey(programIdStr);

    this.loadIDL();
  }

  /**
   * Load Coordinator IDL for decoding CheckpointClaimRecord
   */
  private loadIDL(): void {
    try {
      const idlPaths = [
        path.join(process.cwd(), '..', '..', 'target', 'idl', 'coordinator.json'),
        path.join(process.cwd(), '..', '..', '..', 'target', 'idl', 'coordinator.json'),
        path.join(process.cwd(), 'idl', 'coordinator.json'),
        '/Users/boris/projects/crunch/crunchdao-protocol/target/idl/coordinator.json',
      ];

      for (const idlPath of idlPaths) {
        if (fs.existsSync(idlPath)) {
          const idl = JSON.parse(fs.readFileSync(idlPath, 'utf-8'));
          this.coder = new anchor.BorshAccountsCoder(idl);
          this.logger.log(`Loaded IDL from: ${idlPath}`);
          return;
        }
      }

      this.logger.warn('Could not find Coordinator IDL - CheckpointClaimRecord decoding will fail');
    } catch (error) {
      this.logger.error('Error loading IDL:', error);
    }
  }

  /**
   * Derive CheckpointClaimRecord PDA for a cruncher+crunch pair
   */
  private deriveClaimRecordPDA(
    crunchAddress: string,
    cruncherAddress: string,
  ): PublicKey {
    const [pda] = PublicKey.findProgramAddressSync(
      [
        Buffer.from('payout_checkpoint_claim_record'),
        new PublicKey(crunchAddress).toBuffer(),
        new PublicKey(cruncherAddress).toBuffer(),
      ],
      this.programId,
    );
    return pda;
  }

  /**
   * Fetch and decode a CheckpointClaimRecord account
   */
  private async fetchClaimRecord(
    crunchAddress: string,
    cruncherAddress: string,
  ): Promise<CheckpointClaimRecord | null> {
    if (!this.coder) {
      this.logger.error('IDL not loaded - cannot decode CheckpointClaimRecord');
      return null;
    }

    try {
      const pda = this.deriveClaimRecordPDA(crunchAddress, cruncherAddress);
      const accountInfo = await this.connection.getAccountInfo(pda);

      if (!accountInfo) {
        // Cruncher not registered for this crunch
        return null;
      }

      // Decode the account
      const decoded = this.coder.decode('CheckpointClaimRecord', accountInfo.data);
      if (!decoded) {
        this.logger.warn(
          `Failed to decode CheckpointClaimRecord for crunch=${crunchAddress}, cruncher=${cruncherAddress}`,
        );
        return null;
      }

      return {
        cruncherIndex: decoded.cruncher_index?.toNumber ? decoded.cruncher_index.toNumber() : decoded.cruncher_index,
        crunch: decoded.crunch?.toBase58 ? decoded.crunch.toBase58() : decoded.crunch,
        checkpointIndex: decoded.checkpoint_index?.toNumber ? decoded.checkpoint_index.toNumber() : decoded.checkpoint_index,
        bump: decoded.bump,
      };
    } catch (error) {
      this.logger.error(
        `Error fetching CheckpointClaimRecord for crunch=${crunchAddress}, cruncher=${cruncherAddress}:`,
        error,
      );
      return null;
    }
  }

  /**
   * Build cruncher_crunch mappings for a single cruncher across all crunches
   */
  async buildRegistrationsForCruncher(cruncherAddress: string): Promise<{
    added: number;
    skipped: number;
  }> {
    let added = 0;
    let skipped = 0;

    // Get all crunches
    const crunches = await this.crunchRepo.find();

    this.logger.log(
      `Building registrations for cruncher ${cruncherAddress} across ${crunches.length} crunches...`,
    );

    for (const crunch of crunches) {
      const claimRecord = await this.fetchClaimRecord(crunch.address, cruncherAddress);

      if (!claimRecord) {
        // Cruncher not registered for this crunch
        skipped++;
        continue;
      }

      // Validate cruncherIndex is a valid number
      if (claimRecord.cruncherIndex === undefined || claimRecord.cruncherIndex === null ||  typeof claimRecord.cruncherIndex !== 'number') {
        this.logger.warn(
          `Invalid cruncher_index for ${cruncherAddress} in crunch ${crunch.address}: ${claimRecord.cruncherIndex}`,
        );
        skipped++;
        continue;
      }

      // Look up cruncher UUID from address
      const cruncher = await this.cruncherRepo.findOne({
        where: { address: cruncherAddress },
      });

      if (!cruncher) {
        this.logger.warn(`Cruncher ${cruncherAddress} not found in database`);
        skipped++;
        continue;
      }

      // Check if mapping already exists
      const existing = await this.cruncherCrunchRepo.findOne({
        where: {
          cruncherId: cruncher.id,
          crunchId: crunch.id,
        },
      });

      if (existing) {
        // Update if cruncher_index changed
        if (existing.cruncherIndex !== claimRecord.cruncherIndex) {
          existing.cruncherIndex = claimRecord.cruncherIndex;
          await this.cruncherCrunchRepo.save(existing);
          this.logger.log(
            `Updated cruncher_index for ${cruncherAddress} in crunch ${crunch.address}: ${claimRecord.cruncherIndex}`,
          );
        }
        skipped++;
        continue;
      }

      // Create new mapping
      const mapping = this.cruncherCrunchRepo.create({
        cruncherId: cruncher.id,
        crunchId: crunch.id,
        cruncherIndex: claimRecord.cruncherIndex,
      });

      await this.cruncherCrunchRepo.save(mapping);
      added++;
      this.logger.debug(
        `Added registration: cruncher=${cruncherAddress}, crunch=${crunch.address}, index=${claimRecord.cruncherIndex}`,
      );
    }

    return { added, skipped };
  }

  /**
   * Build cruncher_crunch mappings for all crunchers across all crunches
   * This is used during historical backfill
   */
  async buildAllRegistrations(): Promise<{
    totalProcessed: number;
    totalAdded: number;
    totalSkipped: number;
  }> {
    const crunchers = await this.cruncherRepo.find();

    this.logger.log(
      `Building cruncher_crunch mappings for ${crunchers.length} crunchers...`,
    );

    let totalAdded = 0;
    let totalSkipped = 0;

    for (const cruncher of crunchers) {
      const result = await this.buildRegistrationsForCruncher(cruncher.address);
      totalAdded += result.added;
      totalSkipped += result.skipped;
    }

    this.logger.log(
      `Completed building cruncher_crunch mappings: ${totalAdded} added, ${totalSkipped} skipped`,
    );

    return {
      totalProcessed: crunchers.length,
      totalAdded,
      totalSkipped,
    };
  }

  /**
   * Resolve cruncher_index to cruncher_address for a crunch
   * This is used when processing CheckpointPrize and ActiveModel
   */
  async resolveCruncherIndex(
    crunchAddress: string,
    cruncherIndex: number,
  ): Promise<string | null> {
    // Look up crunch UUID from address
    const crunch = await this.crunchRepo.findOne({
      where: { address: crunchAddress },
    });

    if (!crunch) {
      this.logger.warn(`Crunch ${crunchAddress} not found in database`);
      return null;
    }

    // Find the mapping using UUID foreign key
    const mapping = await this.cruncherCrunchRepo.findOne({
      where: {
        crunchId: crunch.id,
        cruncherIndex,
      },
      relations: ['cruncher'],
    });

    return mapping?.cruncher?.address || null;
  }
}
