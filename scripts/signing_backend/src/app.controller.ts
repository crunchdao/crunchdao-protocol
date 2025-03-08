import { Controller, Post, Body, BadRequestException } from '@nestjs/common';
import { Transaction, Keypair } from '@solana/web3.js';
import * as base64 from 'base64-js';
import * as dotenv from 'dotenv';
import * as fs from 'fs';

dotenv.config();

@Controller('transactions')
export class TransactionsController {
  private backendSigner: Keypair;

  constructor() {
    // Load backend's fee payer keypair securely
    this.backendSigner = Keypair.fromSecretKey(
      new Uint8Array(
        JSON.parse(
          fs.readFileSync(
            '/Users/boris/projects/crunch/crunchdao-protocol/accounts/deploy-keypair.json',
            'utf-8',
          ),
        ),
      ),
    );
  }

  @Post('sign-tx')
  async signTransaction(@Body() body: { transaction: string }) {
    try {
      if (!body.transaction) {
        throw new BadRequestException('Missing transaction data');
      }

      // Decode and deserialize transaction
      console.log('body.transaction', body.transaction);
      const tx = Transaction.from(base64.toByteArray(body.transaction));
      console.log('tx', tx);
      console.log('backendSigner', this.backendSigner.publicKey.toBase58());
      // Overwrite fee payer with the backend's keypair
      tx.feePayer = this.backendSigner.publicKey;
      
      tx.partialSign(this.backendSigner);
      console.log('tx', tx);
      console.log('tx.signatures', tx.signatures);

      // Serialize the signed transaction
      const signedTx = tx.serialize({
        requireAllSignatures: false, // Allows unsigned transactions to be serialized
        verifySignatures: false,
      });
      return { signedTransaction: Buffer.from(signedTx).toString('base64') };
    } catch (error) {
      throw new BadRequestException(error.message);
    }
  }
}
