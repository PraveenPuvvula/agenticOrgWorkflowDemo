import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { CounterService } from '../src/services/counterService.js';
import { mkdirSync, rmSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

describe('CounterService', () => {
  let tempDir;

  beforeAll(() => {
    tempDir = join(tmpdir(), `counter-service-test-${Date.now()}`);
    mkdirSync(tempDir, { recursive: true });
  });

  afterAll(() => {
    try {
      rmSync(tempDir, { recursive: true, force: true });
    } catch (e) {
      // Ignore cleanup errors
    }
  });

  it('throws TypeError with missing/empty path', () => {
    expect(() => new CounterService()).toThrow(TypeError);
    expect(() => new CounterService('')).toThrow(TypeError);
    expect(() => new CounterService('   ')).toThrow(TypeError);
  });

  it('throws TypeError with non-string name', async () => {
    const testId = `test-nonstring-name-${Math.random()}`;
    const filePath = join(tempDir, testId);
    writeFileSync(filePath, JSON.stringify({ test: 0 }));
    const service = new CounterService(filePath);
    await service.load();
    await expect(service.increment(123)).rejects.toThrow(TypeError);
    rmSync(filePath);
  });

  it('throws TypeError with empty string name', async () => {
    const testId = `test-empty-name-${Math.random()}`;
    const filePath = join(tempDir, testId);
    writeFileSync(filePath, JSON.stringify({ test: 0 }));
    const service = new CounterService(filePath);
    await service.load();
    await expect(service.increment('')).rejects.toThrow(TypeError);
    rmSync(filePath);
  });

  it('throws RangeError with non-integer by (e.g., 1.5)', async () => {
    const testId = `test-nonint-by-${Math.random()}`;
    const filePath = join(tempDir, testId);
    writeFileSync(filePath, JSON.stringify({ test: 0 }));
    const service = new CounterService(filePath);
    await service.load();
    await expect(service.increment('foo', 1.5)).rejects.toThrow(RangeError);
    rmSync(filePath);
  });

  it('throws RangeError with zero or negative by', async () => {
    const testId = `test-neg-by-${Math.random()}`;
    const filePath = join(tempDir, testId);
    writeFileSync(filePath, JSON.stringify({ test: 0 }));
    const service = new CounterService(filePath);
    await service.load();
    await expect(service.increment('foo', 0)).rejects.toThrow(RangeError);
    await expect(service.increment('foo', -1)).rejects.toThrow(RangeError);
    rmSync(filePath);
  });

  it('increments "foo" by default on fresh service (no file)', async () => {
    const testId = `test-fresh-increment-${Math.random()}`;
    const filePath = join(tempDir, testId);
    const service = new CounterService(filePath);
    await service.load();
    const result = await service.increment('foo');
    expect(result).toBe(1);
    expect(service.getSummary()).toEqual({ foo: 1 });
    rmSync(filePath);
  });

  it('increments existing counter "foo" by 3', async () => {
    const testId = `test-exist-increment-${Math.random()}`;
    const filePath = join(tempDir, testId);
    writeFileSync(filePath, JSON.stringify({ foo: 5 }));

    const service = new CounterService(filePath);
    await service.load();
    const result = await service.increment('foo', 3);
    expect(result).toBe(8);
    expect(service.getSummary()).toEqual({ foo: 8 });
    rmSync(filePath);
  });

  it('loads when file does not exist', async () => {
    const testId = `test-noexist-load-${Math.random()}`;
    const filePath = join(tempDir, testId);
    const service = new CounterService(filePath);
    await service.load();
    expect(service.getSummary()).toEqual({});
    expect(existsSync(filePath)).toBe(true);
    rmSync(filePath);
  });

  it('loads when file contains valid JSON { "a":2, "b":5 }', async () => {
    const testId = `test-valid-load-${Math.random()}`;
    const filePath = join(tempDir, testId);
    writeFileSync(filePath, JSON.stringify({ a: 2, b: 5 }));

    const service = new CounterService(filePath);
    await service.load();
    expect(service.getSummary()).toEqual({ a: 2, b: 5 });
    rmSync(filePath);
  });

  it('resets when JSON is well-formed but values are not numbers', async () => {
    const testId = `test-nonnum-load-${Math.random()}`;
    const filePath = join(tempDir, testId);
    writeFileSync(filePath, JSON.stringify({ a: 'x', b: 5 }));

    const service = new CounterService(filePath);
    await service.load();
    expect(service.getSummary()).toEqual({});
    expect(existsSync(filePath)).toBe(true);
    const content = readFileSync(filePath, 'utf8');
    expect(JSON.parse(content)).toEqual({});
    rmSync(filePath);
  });

  it('creates missing directories automatically on save', async () => {
    const testId = `test-dir-save-${Math.random()}`;
    const service = new CounterService(join(tempDir, testId, 'nested', 'dir', 'counters.json'));
    await service.load();
    await service.save();
    expect(service.getSummary()).toEqual({});
    expect(existsSync(join(tempDir, testId, 'nested', 'dir', 'counters.json'))).toBe(true);
    rmSync(join(tempDir, testId, 'nested', 'dir', 'counters.json'), { recursive: true, force: true });
    rmSync(join(tempDir, testId, 'nested', 'dir'), { recursive: true, force: true });
    rmSync(join(tempDir, testId, 'nested'), { recursive: true, force: true });
    rmSync(join(tempDir, testId), { recursive: true, force: true });
  });

  it('getSummary returns a copy, not the internal reference', async () => {
    const testId = `test-copy-${Math.random()}`;
    const service = new CounterService(join(tempDir, testId, 'counters.json'));
    await service.load();
    await service.increment('foo', 5);

    const summary = service.getSummary();
    summary.foo = 999;
    expect(service.getSummary()).toEqual({ foo: 5 });
    rmSync(join(tempDir, testId, 'counters.json'));
  });

  it('concurrent sequential increment calls result in cumulative value', async () => {
    const testId = `test-cumulative-${Math.random()}`;
    const service = new CounterService(join(tempDir, testId, 'counters.json'));
    await service.load();
    await service.increment('clicks', 10);
    await service.increment('clicks', 20);
    expect(service.getSummary()).toEqual({ clicks: 30 });
    rmSync(join(tempDir, testId, 'counters.json'));
  });
});
