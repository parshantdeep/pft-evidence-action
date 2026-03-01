/**
 * Task Node API client — handles evidence upload, pointer preparation,
 * evidence submission, and account summary retrieval.
 *
 * All endpoints require a valid JWT Bearer token.
 * Base URL defaults to https://tasknode.postfiat.org.
 */
export type EvidenceUploadResult = {
    cid?: string;
    evidence_id?: string;
    [key: string]: unknown;
};
export type PreparePointerResult = {
    tx_json?: Record<string, unknown>;
    [key: string]: unknown;
};
export type SubmitEvidenceResult = {
    status?: string;
    [key: string]: unknown;
};
export type AccountSummary = {
    tasknode_encryption_pubkey?: string;
    address?: string;
    [key: string]: unknown;
};
export declare class TaskNodeError extends Error {
    statusCode: number;
    constructor(message: string, statusCode: number);
}
export declare class TaskNodeClient {
    private jwt;
    private baseUrl;
    private timeoutMs;
    constructor(jwt: string, baseUrl?: string, timeoutMs?: number);
    private requestJson;
    private requestForm;
    /**
     * Fetch account summary, which includes the tasknode_encryption_pubkey
     * needed for evidence uploads.
     */
    getAccountSummary(): Promise<AccountSummary>;
    /**
     * Upload evidence for a task.
     *
     * For URL-type evidence (the primary use case for this action), the artifact
     * is a JSON object like `{"url": "https://github.com/..."}`.
     *
     * @param taskId    - The task UUID
     * @param prUrl     - The pull request URL to submit as evidence
     * @param pubkey    - x25519 public key from account summary (optional)
     * @returns Upload result containing `cid` and `evidence_id`
     */
    uploadEvidence(taskId: string, prUrl: string, pubkey?: string): Promise<EvidenceUploadResult>;
    /**
     * Prepare a pointer transaction for the given CID and task.
     *
     * Returns a transaction JSON blob that must be signed and submitted
     * to the XRPL network.
     *
     * @param cid     - Content identifier from the evidence upload
     * @param taskId  - The task UUID
     * @returns Prepared transaction JSON
     */
    preparePointer(cid: string, taskId: string): Promise<PreparePointerResult>;
    /**
     * Submit evidence after the XRPL transaction has been signed and confirmed.
     *
     * @param taskId       - The task UUID
     * @param cid          - Content identifier from the evidence upload
     * @param txHash       - Transaction hash from the XRPL submission
     * @param artifactType - Type of artifact (default: "url")
     * @param evidenceId   - Evidence ID from the upload step
     * @returns Submission result
     */
    submitEvidence(taskId: string, cid: string, txHash: string, artifactType: string, evidenceId: string): Promise<SubmitEvidenceResult>;
}
