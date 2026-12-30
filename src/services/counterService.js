import { promises as fs } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Service that persists named counters to a JSON file.
 *
 * @class CounterService
 * @param {string} filePath – absolute or relative path to the JSON storage file.
 */
export class CounterService {
  /**
   * @param {string} filePath
   */
  constructor(filePath) {
    if (typeof filePath !== 'string' || filePath.trim() === '') {
      throw new TypeError('filePath must be a non-empty string');
    }
    // Resolve relative paths against the caller's cwd for predictability.
    this.filePath = resolve(process.cwd(), filePath);
    /** @type {Record<string, number>} */
    this.counters = {}; // in-memory cache
  }

  /** Load counters from disk. Creates an empty file if missing or malformed. */
  async load() {
    try {
      const data = await fs.readFile(this.filePath, 'utf8');
      const parsed = JSON.parse(data);
      if (typeof parsed !== 'object' || parsed === null) {
        throw new Error('Malformed JSON');
      }
      // Ensure all values are numbers; otherwise treat as malformed.
      for (const [k, v] of Object.entries(parsed)) {
        if (typeof v !== 'number' || !Number.isFinite(v)) {
          throw new Error('Malformed JSON');
        }
      }
      this.counters = parsed;
    } catch (err) {
      // ENOENT → file does not exist → start with empty counters.
      // Any other error (parse error, malformed data) → reset file.
      if (err.code !== 'ENOENT') {
        // Log the issue (optional) – but do not re-throw.
        // console.warn(`CounterService: resetting corrupted file ${this.filePath}`, err);
      }
      this.counters = {};
      // Ensure directory exists before writing
      const dir = dirname(this.filePath);
      await fs.mkdir(dir, { recursive: true });
      // Overwrite the file with an empty object to ensure a clean state
      await fs.writeFile(this.filePath, JSON.stringify({}), 'utf8');
    }
  }

  /** Persist the current in-memory counters to disk. */
  async save() {
    const dir = dirname(this.filePath);
    await fs.mkdir(dir, { recursive: true });
    const payload = JSON.stringify(this.counters, null, 2);
    await fs.writeFile(this.filePath, payload, 'utf8');
  }

  /**
   * Increment a named counter.
   *
   * @param {string} name – counter identifier (non-empty string).
   * @param {number} [by=1] – positive integer increment (defaults to 1).
   * @returns {number} – the new value after increment.
   * @throws {TypeError} if `name` is not a string or empty.
   * @throws {RangeError} if `by` is not a positive finite integer.
   */
  async increment(name, by = 1) {
    if (typeof name !== 'string' || name.trim() === '') {
      throw new TypeError('name must be a non-empty string');
    }
    if (
      typeof by !== 'number' ||
      !Number.isInteger(by) ||
      by <= 0 ||
      !Number.isFinite(by)
    ) {
      throw new RangeError('by must be a positive integer');
    }

    const current = this.counters[name] ?? 0;
    const next = current + by;
    this.counters[name] = next;
    await this.save();
    return next;
  }

  /**
   * Return a shallow copy of all counters.
   *
   * @returns {Record<string, number>}
   */
  getSummary() {
    // Return a copy to prevent external mutation.
    return { ...this.counters };
  }
}
