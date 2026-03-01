# Post Fiat Evidence Submission

A GitHub Action that automatically submits merged PR URLs as task evidence on the [Post Fiat Task Node](https://tasknode.postfiat.org).

When you merge a pull request that references a Post Fiat task ID in its body, this action uploads the PR URL as evidence, signs an XRPL pointer transaction, and finalizes the submission — all automatically.

## How it works

1. A pull request is merged
2. The action parses the PR body for task IDs matching the pattern `PFT-TASK: <uuid>`
3. For each task ID found:
   - Uploads the PR URL as URL-type evidence to the Task Node API
   - Prepares an XRPL pointer transaction via the Task Node
   - Signs and submits the transaction using your wallet mnemonic
   - Finalizes the evidence submission with the transaction hash
4. Outputs the task IDs, evidence CIDs, and transaction hashes

## Setup

### 1. Add secrets to your repository

Go to **Settings > Secrets and variables > Actions** and add:

| Secret | Description |
|--------|-------------|
| `PFT_JWT` | JWT token from the Task Node (get it from browser DevTools on tasknode.postfiat.org) |
| `PFT_WALLET_MNEMONIC` | 24-word XRPL wallet recovery phrase (from the Post Fiat app: Settings > Export Seed) |

> **Note:** JWT tokens expire after ~24 hours. For long-running automation, you will need a mechanism to refresh the token. Consider using a separate action or cron job to update the secret.

### 2. Add the workflow

Create `.github/workflows/pft-evidence.yml` in your repository:

```yaml
name: Submit PFT Evidence on PR Merge

on:
  pull_request:
    types: [closed]

jobs:
  submit-evidence:
    if: github.event.pull_request.merged == true
    runs-on: ubuntu-latest
    name: Submit PR as Post Fiat Evidence

    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Submit evidence to Post Fiat Task Node
        uses: parshantdeep/pft-evidence-action@v1
        id: pft
        with:
          pft_jwt: ${{ secrets.PFT_JWT }}
          pft_wallet_mnemonic: ${{ secrets.PFT_WALLET_MNEMONIC }}

      - name: Print results
        if: steps.pft.outputs.task_ids != ''
        run: |
          echo "Task IDs: ${{ steps.pft.outputs.task_ids }}"
          echo "Evidence CIDs: ${{ steps.pft.outputs.evidence_cids }}"
          echo "TX Hashes: ${{ steps.pft.outputs.tx_hashes }}"
```

### 3. Reference task IDs in your PR body

When creating a pull request, include the task ID anywhere in the body:

```
## What this PR does

Implements the new feature for the protocol.

PFT-TASK: 550e8400-e29b-41d4-a716-446655440000
```

You can reference multiple tasks in a single PR:

```
PFT-TASK: 550e8400-e29b-41d4-a716-446655440000
PFT-TASK: 6ba7b810-9dad-11d1-80b4-00c04fd430c8
```

## Inputs

| Input | Required | Default | Description |
|-------|----------|---------|-------------|
| `pft_jwt` | Yes | - | JWT token for Task Node API authentication |
| `pft_wallet_mnemonic` | Yes | - | 24-word XRPL wallet mnemonic for signing transactions |
| `task_id_pattern` | No | `PFT-TASK:\s*([a-f0-9-]{36})` | Regex pattern with one capture group for the task UUID |
| `tasknode_url` | No | `https://tasknode.postfiat.org` | Task Node API base URL |
| `xrpl_node_url` | No | `wss://ws.testnet.postfiat.org` | XRPL WebSocket node URL |

## Outputs

| Output | Description |
|--------|-------------|
| `task_ids` | Comma-separated list of task IDs that were successfully processed |
| `evidence_cids` | Comma-separated list of evidence content identifiers (CIDs) |
| `tx_hashes` | Comma-separated list of XRPL transaction hashes |

## Custom task ID patterns

The default pattern matches `PFT-TASK: <uuid>`, but you can customize it:

```yaml
- uses: parshantdeep/pft-evidence-action@v1
  with:
    pft_jwt: ${{ secrets.PFT_JWT }}
    pft_wallet_mnemonic: ${{ secrets.PFT_WALLET_MNEMONIC }}
    task_id_pattern: 'task/([a-f0-9-]{36})'
```

The regex must contain exactly one capture group that yields the task UUID.

## Evidence submission flow

```
PR merged
  |
  v
Parse PR body for task IDs
  |
  v (for each task ID)
POST /api/tasks/{id}/evidence   --> cid, evidence_id
  |
  v
POST /api/pointers/prepare      --> tx_json
  |
  v
XRPL signAndSubmit(tx_json)     --> tx_hash
  |
  v
POST /api/tasks/{id}/submit     --> done
```

## Error handling

- If no task IDs are found in the PR body, the action exits cleanly with a log message.
- If a PR is closed without merging, the action skips execution.
- If evidence submission fails for one task, the action continues processing remaining tasks.
- If all submissions fail, the action is marked as failed.
- If some succeed and some fail, the action completes with a warning.

## Development

```bash
# Install dependencies
npm install

# Type-check
npx tsc --noEmit

# Build (TypeScript compile)
npx tsc

# Bundle for distribution (single file)
npx ncc build src/index.ts -o dist --source-map --license licenses.txt
```

After bundling, commit the `dist/` directory. GitHub Actions loads `dist/index.js` directly.

## License

MIT
