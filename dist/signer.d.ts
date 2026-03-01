/**
 * XRPL transaction signer — creates a wallet from a mnemonic and signs+submits
 * transactions to the Post Fiat XRPL node.
 *
 * Uses xrpl.js Wallet.fromMnemonic() for key derivation and
 * Client.submitAndWait() for reliable submission with finality.
 */
export declare class SigningError extends Error {
    constructor(message: string);
}
export declare class TransactionSigner {
    private client;
    private wallet;
    /**
     * @param mnemonic  - 24-word BIP39 recovery phrase
     * @param nodeUrl   - XRPL WebSocket endpoint (default: Post Fiat testnet)
     */
    constructor(mnemonic: string, nodeUrl?: string);
    /**
     * The classic XRPL address derived from the mnemonic.
     */
    get address(): string;
    /**
     * Connect to the XRPL node if not already connected.
     */
    private connect;
    /**
     * Disconnect from the XRPL node if connected.
     */
    disconnect(): Promise<void>;
    /**
     * Sign and submit a transaction, waiting for validation.
     *
     * @param txJson - The transaction JSON (typically a Payment with memo).
     *                 If txJson lacks an Account field, the wallet address is used.
     * @returns The transaction hash on success
     * @throws SigningError if the transaction fails or no hash is returned
     */
    signAndSubmit(txJson: Record<string, unknown>): Promise<string>;
}
