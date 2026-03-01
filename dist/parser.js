"use strict";
/**
 * PR body parser — extracts Post Fiat task IDs from pull request descriptions.
 *
 * Supports multiple task IDs in a single PR body. The default pattern matches:
 *   PFT-TASK: 550e8400-e29b-41d4-a716-446655440000
 *
 * Users can supply a custom regex via the task_id_pattern input.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.isValidUuid = isValidUuid;
exports.extractTaskIds = extractTaskIds;
const UUID_REGEX = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
/**
 * Validate that a string is a well-formed UUID (lowercase hex, 8-4-4-4-12).
 */
function isValidUuid(value) {
    return UUID_REGEX.test(value);
}
/**
 * Extract task IDs from a PR body using the provided regex pattern.
 *
 * The pattern MUST contain exactly one capture group that yields the task UUID.
 * All matches are extracted (global flag is enforced). Duplicate IDs are removed.
 * Only IDs passing UUID validation are returned.
 *
 * @param body     - The pull request body / description text
 * @param pattern  - A regex string with one capture group for the task UUID
 * @returns Array of unique, validated task ID strings
 */
function extractTaskIds(body, pattern) {
    if (!body || !body.trim()) {
        return [];
    }
    let regex;
    try {
        // Always apply global + case-insensitive flags so we find every occurrence
        regex = new RegExp(pattern, "gi");
    }
    catch (err) {
        throw new Error(`Invalid task_id_pattern regex: ${String(err)}`);
    }
    const ids = new Set();
    let match;
    while ((match = regex.exec(body)) !== null) {
        const captured = match[1];
        if (!captured) {
            continue;
        }
        const normalized = captured.toLowerCase().trim();
        if (isValidUuid(normalized)) {
            ids.add(normalized);
        }
    }
    return Array.from(ids);
}
//# sourceMappingURL=parser.js.map