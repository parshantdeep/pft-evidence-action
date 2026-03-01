"use strict";
/**
 * XRPL transaction signer — creates a wallet from a mnemonic and signs+submits
 * transactions to the Post Fiat XRPL node.
 *
 * Uses xrpl.js Wallet.fromMnemonic() for key derivation and
 * Client.submitAndWait() for reliable submission with finality.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.TransactionSigner = exports.SigningError = void 0;
const xrpl_1 = require("xrpl");
class SigningError extends Error {
    constructor(message) {
        super(message);
        this.name = "SigningError";
    }
}
exports.SigningError = SigningError;
class TransactionSigner {
    client;
    wallet;
    /**
     * @param mnemonic  - 24-word BIP39 recovery phrase
     * @param nodeUrl   - XRPL WebSocket endpoint (default: Post Fiat testnet)
     */
    constructor(mnemonic, nodeUrl = "wss://ws.testnet.postfiat.org") {
        if (!mnemonic || !mnemonic.trim()) {
            throw new SigningError("Wallet mnemonic is required for transaction signing.");
        }
        this.client = new xrpl_1.Client(nodeUrl);
        this.wallet = xrpl_1.Wallet.fromMnemonic(mnemonic.trim());
    }
    /**
     * The classic XRPL address derived from the mnemonic.
     */
    get address() {
        return this.wallet.classicAddress;
    }
    /**
     * Connect to the XRPL node if not already connected.
     */
    async connect() {
        if (!this.client.isConnected()) {
            await this.client.connect();
        }
    }
    /**
     * Disconnect from the XRPL node if connected.
     */
    async disconnect() {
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
    async signAndSubmit(txJson) {
        await this.connect();
        try {
            // Ensure the Account field is set
            const tx = { ...txJson };
            if (!tx.Account) {
                tx.Account = this.wallet.classicAddress;
            }
            const response = await this.client.submitAndWait(tx, {
                wallet: this.wallet,
            });
            const result = response.result;
            // Check transaction outcome — handle both legacy and current response formats
            const meta = result.meta;
            const txResult = result.engine_result ??
                meta?.TransactionResult;
            if (txResult !== "tesSUCCESS") {
                throw new SigningError(`XRPL transaction failed with result: ${txResult ?? "unknown"}. ` +
                    `Full response: ${JSON.stringify(result).slice(0, 500)}`);
            }
            // Extract transaction hash
            const txHash = result.hash ??
                result.tx_json?.hash;
            if (!txHash) {
                throw new SigningError("Transaction submitted successfully but no hash was returned in the response.");
            }
            return txHash;
        }
        catch (err) {
            if (err instanceof SigningError)
                throw err;
            throw new SigningError(`Transaction signing/submission failed: ${String(err)}`);
        }
        finally {
            await this.disconnect();
        }
    }
}
exports.TransactionSigner = TransactionSigner;
//# sourceMappingURL=signer.js.map