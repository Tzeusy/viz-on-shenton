import { describe, expect, it } from 'vitest';
import { canonicalStringify, fnv1aHex } from '../../src/utils/canonical-json';

describe('canonical-json', () => {
  it('stringifies nested objects with deterministic key ordering', () => {
    const payload = {
      z: 1,
      a: {
        d: 4,
        b: 2
      },
      list: [{ y: 2, x: 1 }, 3]
    };

    expect(canonicalStringify(payload)).toBe('{"a":{"b":2,"d":4},"list":[{"x":1,"y":2},3],"z":1}');
  });

  it('supports formatted output while preserving canonical key ordering', () => {
    const payload = { b: 1, a: { d: 4, c: 3 } };

    expect(canonicalStringify(payload, 2)).toBe(
      ['{', '  "a": {', '    "c": 3,', '    "d": 4', '  },', '  "b": 1', '}'].join('\n')
    );
  });

  it('accepts string indentation tokens', () => {
    const payload = { b: 1, a: 2 };

    expect(canonicalStringify(payload, '  ')).toBe(['{', '  "a": 2,', '  "b": 1', '}'].join('\n'));
  });

  it('produces stable FNV-1a hex digests', () => {
    expect(fnv1aHex('hello world')).toBe('d58b3fa7');
  });
});
