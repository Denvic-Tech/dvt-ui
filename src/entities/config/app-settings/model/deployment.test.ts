import { describe, expect, it } from 'vitest';

import {
  browserOrigin,
  hasDrift,
  parseWorkers,
  validNetwork,
  workerError,
} from './deployment';

describe('deployment settings validation', () => {
  it.each([
    'http://0.0.0.0',
    'https://[::]',
    'javascript:alert(1)',
    'https://user:pw@example.org',
    'https://example.org/a',
    'http://localhost:0',
    'http://a?',
    'http://a#',
    'http:example.com',
    'http://example.com/..',
  ])('rejects unsafe or invalid origin %s', value =>
    expect(browserOrigin(value)).toBeNull()
  );
  it('compares canonical URLs and rejects duplicate, wildcard and out-of-range bindings', () => {
    const draft = {
      bindings: [
        { address: '192.168.0.1', port: '80' },
        { address: '192.168.0.2', port: '80' },
      ],
      public_urls: ['https://example.org'],
    };
    expect(validNetwork(draft)).toBe(true);
    expect(
      validNetwork({
        ...draft,
        public_urls: ['http://192.168.0.1', ...draft.public_urls],
      })
    ).toBe(false);
    for (const address of ['0.0.0.0', '192.168.0.1']) {
      expect(
        validNetwork({
          ...draft,
          bindings: [draft.bindings[0], { address, port: '80' }],
        })
      ).toBe(false);
    }
    expect(
      validNetwork({
        ...draft,
        public_urls: [...draft.public_urls, 'https://EXAMPLE.org:443/'],
      })
    ).toBe(false);
    expect(
      validNetwork({ ...draft, bindings: [{ address: '::1', port: '65536' }] })
    ).toBe(false);
    expect(validNetwork({ ...draft, bindings: [] })).toBe(false);
  });
  it('ignores binding order but checks the primary URL for drift', () => {
    const network = {
      bindings: [
        { address: '::1', port: 80 },
        { address: '127.0.0.1', port: 8080 },
      ],
      public_urls: ['https://a.example.com', 'https://b.example.com'],
    };
    const expected = { network, workers: { count: 2 } };
    expect(
      hasDrift('network', expected, {
        ...expected,
        network: { ...network, bindings: [...network.bindings].reverse() },
      })
    ).toBe(false);
    expect(
      hasDrift('network', expected, {
        ...expected,
        network: {
          ...network,
          public_urls: [...network.public_urls].reverse(),
        },
      })
    ).toBe(true);
  });
  it('keeps explicit counts and unset limits', () => {
    expect(parseWorkers({ count: '1', cpu_limit: '', memory_mib: '' })).toEqual(
      { count: 1, cpu_limit: null, memory_mib: null }
    );
    expect(workerError('cpu_limit', '0.01')).toBeUndefined();
    expect(workerError('cpu_limit', '0.001')).toBeTruthy();
    expect(workerError('memory_mib', '5')).toBeTruthy();
    expect(workerError('count', '1.2')).toBeTruthy();
    expect(workerError('count', '0')).toBeTruthy();
  });
});
