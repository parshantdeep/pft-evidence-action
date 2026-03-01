/**
 * XRPL transaction signer — creates a wallet from a mnemonic and signs+submits
 * transactions to the Post Fiat XRPL node.
 *
 * Uses xrpl.js Wallet.fromMnemonic() for key derivation and
 * Client.submitAndWait() for reliable submission with finality.
 */

import { Client, Wallet, type Payment } from "xrpl";

export class SigningError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SigningError";
  }
}

export class TransactionSigner {
  private client: Client;
  private wallet: Wallet;

  /**
   * @param mnemonic  - 24-word BIP39 recovery phrase
   * @param nodeUrl   - XRPL WebSocket endpoint (default: Post Fiat testnet)
   */
  constructor(mnemonic: string, nodeUrl = "wss://ws.testnet.postfiat.org") {
    if (!mnemonic || !mnemonic.trim()) {
      throw new SigningError("Wallet mnemonic is required for transaction signing.");
    }
    this.client = new Client(nodeUrl);
    this.wallet = Wallet.fromMnemonic(mnemonic.trim());
  }

  /**
   * The classic XRPL address derived from the mnemonic.
   */
  get address(): string {
    return this.wallet.classicAddress;
  }

  /**
   * Connect to the XRPL node if not already connected.
   */
  private async connect(): Promise<void> {
    if (!this.client.isConnected()) {
      await this.client.connect();
    }
  }

  /**
   * Disconnect from the XRPL node if connected.
   */
  async disconnect(): Promise<void> {
    if (this.client.isConnected()) {
      await this.client.disconnect();
    }
  }

  /**
   * Sign and submit a transaction, waiting for validation.
   *
   * @param txJson - The transaction JSON (typically a Payment with memo).
   *                 If txJson lacks an Account field, the wallet address is used.
   * @returns The transaction hash on success
   * @throws SigningError if the transaction fails or no hash is returned
   */
  async signAndSubmit(txJson: Record<string, unknown>): Promise<string> {
    await this.connect();
    try {
      // Ensure the Account field is set
      const tx = { ...txJson };
      if (!tx.Account) {
        tx.Account = this.wallet.classicAddress;
      }

      const response = await this.client.submitAndWait(tx as Payment, {
        wallet: this.wallet,
      });

      const result = response.result as unknown as Record<string, unknown>;

      // Check transaction outcome — handle both legacy and current response formats
      const meta = result.meta as Record<string, unknown> | undefined;
      const txResult =
        (result.engine_result as string | undefined) ??
        (meta?.TransactionResult as string | undefined);

      if (txResult !== "tesSUCCESS") {
        throw new SigningError(
          `XRPL transaction failed with result: ${txResult ?? "unknown"}. ` +
            `Full response: ${JSON.stringify(result).slice(0, 500)}`
        );
      }

      // Extract transaction hash
      const txHash =
        (result.hash as string | undefined) ??
        ((result.tx_json as Record<string, unknown> | undefined)?.hash as string | undefined);

      if (!txHash) {
        throw new SigningError(
          "Transaction submitted successfully but no hash was returned in the response."
        );
      }

      return txHash;
    } catch (err) {
      if (err instanceof SigningError) throw err;
      throw new SigningError(`Transaction signing/submission failed: ${String(err)}`);
    } finally {
      await this.disconnect();
    }
  }
}
