/**
 * PR body parser — extracts Post Fiat task IDs from pull request descriptions.
 *
 * Supports multiple task IDs in a single PR body. The default pattern matches:
 *   PFT-TASK: 550e8400-e29b-41d4-a716-446655440000
 *
 * Users can supply a custom regex via the task_id_pattern input.
 */
/**
 * Validate that a string is a well-formed UUID (lowercase hex, 8-4-4-4-12).
 */
export declare function isValidUuid(value: string): boolean;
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
export declare function extractTaskIds(body: string, pattern: string): string[];
