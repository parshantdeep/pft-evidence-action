"use strict";
/**
 * Task Node API client — handles evidence upload, pointer preparation,
 * evidence submission, and account summary retrieval.
 *
 * All endpoints require a valid JWT Bearer token.
 * Base URL defaults to https://tasknode.postfiat.org.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.TaskNodeClient = exports.TaskNodeError = void 0;
class TaskNodeError extends Error {
    statusCode;
    constructor(message, statusCode) {
        super(message);
        this.name = "TaskNodeError";
        this.statusCode = statusCode;
    }
}
exports.TaskNodeError = TaskNodeError;
class TaskNodeClient {
    jwt;
    baseUrl;
    timeoutMs;
    constructor(jwt, baseUrl = "https://tasknode.postfiat.org", timeoutMs = 30_000) {
        if (!jwt || !jwt.trim()) {
            throw new Error("JWT token is required for Task Node API authentication.");
        }
        this.jwt = jwt.trim();
        this.baseUrl = baseUrl.replace(/\/+$/, "");
        this.timeoutMs = timeoutMs;
    }
    // ─── Private helpers ───────────────────────────────────────────────
    async requestJson(method, path, body) {
        const url = `${this.baseUrl}${path}`;
        const headers = {
            Authorization: `Bearer ${this.jwt}`,
            Accept: "application/json",
        };
        if (body !== undefined) {
            headers["Content-Type"] = "application/json";
        }
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), this.timeoutMs);
        let res;
        try {
            res = await fetch(url, {
                method,
                headers,
                body: body !== undefined ? JSON.stringify(body) : undefined,
                signal: controller.signal,
            });
        }
        finally {
            clearTimeout(timeoutId);
        }
        if (!res.ok) {
            const text = await res.text().catch(() => "(unable to read response body)");
            const snippet = text.length > 1000 ? `${text.slice(0, 1000)}...` : text;
            throw new TaskNodeError(`Task Node API ${method} ${path} failed: HTTP ${res.status} ${res.statusText} — ${snippet}`, res.status);
        }
        return (await res.json());
    }
    async requestForm(path, form) {
        const url = `${this.baseUrl}${path}`;
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), this.timeoutMs);
        let res;
        try {
            res = await fetch(url, {
                method: "POST",
                headers: {
                    Authorization: `Bearer ${this.jwt}`,
                    Accept: "application/json",
                },
                body: form,
                signal: controller.signal,
            });
        }
        finally {
            clearTimeout(timeoutId);
        }
        if (!res.ok) {
            const text = await res.text().catch(() => "(unable to read response body)");
            const snippet = text.length > 1000 ? `${text.slice(0, 1000)}...` : text;
            throw new TaskNodeError(`Task Node API POST ${path} (form) failed: HTTP ${res.status} ${res.statusText} — ${snippet}`, res.status);
        }
        return (await res.json());
    }
    // ─── Public API ────────────────────────────────────────────────────
    /**
     * Fetch account summary, which includes the tasknode_encryption_pubkey
     * needed for evidence uploads.
     */
    async getAccountSummary() {
        return this.requestJson("GET", "/api/account/summary");
    }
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
    async uploadEvidence(taskId, prUrl, pubkey) {
        const form = new FormData();
        form.set("verification_type", "url");
        form.set("artifact", JSON.stringify({ url: prUrl }));
        if (pubkey) {
            form.set("x25519_pubkey", pubkey);
        }
        return this.requestForm(`/api/tasks/${taskId}/evidence`, form);
    }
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
    async preparePointer(cid, taskId) {
        return this.requestJson("POST", "/api/pointers/prepare", {
            cid,
            task_id: taskId,
            kind: "TASK_SUBMISSION",
            schema: 1,
            flags: 1,
        });
    }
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
    async submitEvidence(taskId, cid, txHash, artifactType, evidenceId) {
        return this.requestJson("POST", `/api/tasks/${taskId}/submit`, {
            cid,
            tx_hash: txHash,
            artifact_type: artifactType,
            evidence_id: evidenceId,
        });
    }
}
exports.TaskNodeClient = TaskNodeClient;
//# sourceMappingURL=tasknode.js.map