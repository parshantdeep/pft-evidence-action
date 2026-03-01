/**
 * Post Fiat Evidence Submission — GitHub Action entry point.
 *
 * When a PR is merged, this action:
 *   1. Parses task IDs from the PR body using a configurable regex
 *   2. For each task ID:
 *      a. Uploads the PR URL as evidence to the Task Node
 *      b. Prepares an XRPL pointer transaction
 *      c. Signs and submits the transaction
 *      d. Finalizes the evidence submission
 *   3. Sets outputs: task_ids, evidence_cids, tx_hashes
 */

import * as core from "@actions/core";
import * as github from "@actions/github";
import { extractTaskIds } from "./parser";
import { TaskNodeClient } from "./tasknode";
import { TransactionSigner } from "./signer";

type SubmissionResult = {
  taskId: string;
  cid: string;
  evidenceId: string;
  txHash: string;
};

async function run(): Promise<void> {
  try {
    // ── Read inputs ────────────────────────────────────────────────
    const jwt = core.getInput("pft_jwt", { required: true });
    const mnemonic = core.getInput("pft_wallet_mnemonic", { required: true });
    const taskIdPattern = core.getInput("task_id_pattern") || "PFT-TASK:\\s*([a-f0-9-]{36})";
    const tasknodeUrl = core.getInput("tasknode_url") || "https://tasknode.postfiat.org";
    const xrplNodeUrl = core.getInput("xrpl_node_url") || "wss://ws.testnet.postfiat.org";

    // Mask secrets so they never appear in logs
    core.setSecret(jwt);
    core.setSecret(mnemonic);

    // ── Get PR context ─────────────────────────────────────────────
    const { context } = github;
    const pr = context.payload.pull_request;

    if (!pr) {
      core.warning(
        "No pull_request found in the event payload. " +
          "This action should run on pull_request events with type 'closed'."
      );
      return;
    }

    if (!pr.merged) {
      core.info("PR was closed but not merged. Skipping evidence submission.");
      return;
    }

    const prUrl: string = pr.html_url ?? `https://github.com/${context.repo.owner}/${context.repo.repo}/pull/${pr.number}`;
    const prBody: string = (pr.body as string | undefined) ?? "";
    const prNumber: number = pr.number as number;
    const prTitle: string = (pr.title as string | undefined) ?? `PR #${prNumber}`;

    core.info(`Processing merged PR #${prNumber}: ${prTitle}`);
    core.info(`PR URL: ${prUrl}`);

    // ── Parse task IDs ─────────────────────────────────────────────
    const taskIds = extractTaskIds(prBody, taskIdPattern);

    if (taskIds.length === 0) {
      core.info(
        "No Post Fiat task IDs found in PR body. " +
          `Pattern used: ${taskIdPattern}\n` +
          "To link a task, add a line like: PFT-TASK: <uuid>"
      );
      return;
    }

    core.info(`Found ${taskIds.length} task ID(s): ${taskIds.join(", ")}`);

    // ── Initialize clients ─────────────────────────────────────────
    const taskNode = new TaskNodeClient(jwt, tasknodeUrl);
    const signer = new TransactionSigner(mnemonic, xrplNodeUrl);

    // Fetch the encryption public key once (used for all uploads)
    let encryptionPubkey: string | undefined;
    try {
      const summary = await taskNode.getAccountSummary();
      encryptionPubkey = summary.tasknode_encryption_pubkey;
      core.info("Retrieved account summary and encryption public key.");
    } catch (err) {
      core.warning(
        `Could not fetch account summary (encryption pubkey will be omitted): ${String(err)}`
      );
    }

    // ── Process each task ──────────────────────────────────────────
    const results: SubmissionResult[] = [];
    const errors: string[] = [];

    for (const taskId of taskIds) {
      core.info(`\n--- Processing task ${taskId} ---`);

      try {
        // Step 1: Upload evidence (PR URL)
        core.info(`  Uploading PR URL as evidence...`);
        const uploadResult = await taskNode.uploadEvidence(taskId, prUrl, encryptionPubkey);
        const cid = uploadResult.cid;
        const evidenceId = uploadResult.evidence_id;

        if (!cid) {
          throw new Error(
            `Evidence upload did not return a CID. Response: ${JSON.stringify(uploadResult)}`
          );
        }
        if (!evidenceId) {
          throw new Error(
            `Evidence upload did not return an evidence_id. Response: ${JSON.stringify(uploadResult)}`
          );
        }

        core.info(`  Evidence uploaded. CID: ${cid}, Evidence ID: ${evidenceId}`);

        // Step 2: Prepare pointer transaction
        core.info(`  Preparing XRPL pointer transaction...`);
        const pointerResult = await taskNode.preparePointer(cid, taskId);
        const txJson = pointerResult.tx_json;

        if (!txJson || typeof txJson !== "object") {
          throw new Error(
            `Pointer preparation did not return tx_json. Response: ${JSON.stringify(pointerResult)}`
          );
        }

        core.info(`  Pointer transaction prepared.`);

        // Step 3: Sign and submit XRPL transaction
        core.info(`  Signing and submitting XRPL transaction...`);
        const txHash = await signer.signAndSubmit(txJson as Record<string, unknown>);
        core.info(`  Transaction confirmed. Hash: ${txHash}`);

        // Step 4: Finalize evidence submission
        core.info(`  Submitting evidence to Task Node...`);
        const submitResult = await taskNode.submitEvidence(
          taskId,
          cid,
          txHash,
          "url",
          evidenceId
        );
        core.info(
          `  Evidence submitted successfully for task ${taskId}. ` +
            `Status: ${submitResult.status ?? "ok"}`
        );

        results.push({ taskId, cid, evidenceId, txHash });
      } catch (err) {
        const msg = `Failed to submit evidence for task ${taskId}: ${String(err)}`;
        core.error(msg);
        errors.push(msg);
      }
    }

    // ── Disconnect signer ──────────────────────────────────────────
    try {
      await signer.disconnect();
    } catch {
      // Ignore disconnect errors
    }

    // ── Set outputs ────────────────────────────────────────────────
    core.setOutput("task_ids", results.map((r) => r.taskId).join(","));
    core.setOutput("evidence_cids", results.map((r) => r.cid).join(","));
    core.setOutput("tx_hashes", results.map((r) => r.txHash).join(","));

    // ── Summary ────────────────────────────────────────────────────
    core.info(`\n=== Evidence Submission Summary ===`);
    core.info(`  Total tasks found:     ${taskIds.length}`);
    core.info(`  Successfully submitted: ${results.length}`);
    core.info(`  Failed:                 ${errors.length}`);

    for (const r of results) {
      core.info(`  [OK]   ${r.taskId} — tx: ${r.txHash}`);
    }
    for (const e of errors) {
      core.info(`  [FAIL] ${e}`);
    }

    // Write a nice GitHub Actions job summary
    await core.summary
      .addHeading("Post Fiat Evidence Submission", 2)
      .addTable([
        [
          { data: "Task ID", header: true },
          { data: "CID", header: true },
          { data: "TX Hash", header: true },
          { data: "Status", header: true },
        ],
        ...results.map((r) => [
          r.taskId,
          r.cid.slice(0, 16) + "...",
          r.txHash.slice(0, 16) + "...",
          "Submitted",
        ]),
        ...errors.map((e) => [e.slice(0, 36), "-", "-", "Failed"]),
      ])
      .addLink("View on Task Node", `${tasknodeUrl}`)
      .write();

    // If there were any errors, mark the action as failed
    if (errors.length > 0 && results.length === 0) {
      core.setFailed(
        `All ${errors.length} evidence submission(s) failed. See logs for details.`
      );
    } else if (errors.length > 0) {
      core.warning(
        `${errors.length} of ${taskIds.length} evidence submission(s) failed. ` +
          `${results.length} succeeded.`
      );
    }
  } catch (err) {
    core.setFailed(`Action failed with unexpected error: ${String(err)}`);
  }
}

run();
