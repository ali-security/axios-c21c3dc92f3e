import { describe, it } from 'vitest';
import assert from 'assert';
import axios from '../../../index.js';

describe('runtime option consistency', function () {
  [
    'data:',
    'DATA:',
    'DaTa:',
    ' \tDATA:',
    'd\na\rt\ta:',
    'data://',
    'DATA://',
    'DaTa://',
    ' \tDATA://',
    'd\na\rt\ta://',
  ].forEach(function (scheme) {
    it.skipIf(typeof fetch !== 'function' || typeof Response !== 'function')(
      'checks the size of ' + JSON.stringify(scheme) + ' URLs before fetch',
      async function () {
        var calls = 0;
        var fetch = function () {
          calls++;
          return Promise.resolve(new Response('unexpected'));
        };
        await assert.rejects(
          axios.get(scheme + 'text/plain,' + 'a'.repeat(64), {
            adapter: 'fetch',
            maxContentLength: 16,
            env: { fetch: fetch },
          }),
          function (error) {
            return error.code === 'ERR_BAD_RESPONSE';
          }
        );
        assert.strictEqual(calls, 0);
      }
    );
  });
});
