import { describe, it } from 'vitest';
import assert from 'assert';
import http from 'http';
import https from 'https';
import net from 'net';
import fs from 'fs';
import axios from '../../../index.js';

function listen(server) {
  return new Promise(function (resolve) {
    server.listen(0, '127.0.0.1', function () {
      resolve(server.address().port);
    });
  });
}
function close(server) {
  return new Promise(function (resolve) {
    server.close(resolve);
  });
}
function lookup(hostname, options, callback) {
  if (options && options.all) callback(null, [{ address: '127.0.0.1', family: 4 }]);
  else callback(null, '127.0.0.1', 4);
}

describe('HTTP routing consistency', function () {
  it('restores the configured HTTPS agent when a redirect bypasses the proxy', async function () {
    var keys = ['https_proxy', 'HTTPS_PROXY', 'no_proxy', 'NO_PROXY'];
    var saved = {};
    keys.forEach(function (key) {
      saved[key] = process.env[key];
      delete process.env[key];
    });
    var targets = [];
    var sockets = [];
    var port;
    var origin = https.createServer(
      {
        key: fs.readFileSync(new URL('./key.pem', import.meta.url)),
        cert: fs.readFileSync(new URL('./cert.pem', import.meta.url)),
      },
      function (req, res) {
        if (req.url === '/start') {
          res.writeHead(302, { Location: 'https://direct.example.invalid:' + port + '/end' });
          res.end();
        } else {
          res.end('direct');
        }
      }
    );
    var proxy = http.createServer();
    proxy.on('connect', function (req, socket, head) {
      targets.push(req.url);
      var upstream = net.connect(port, '127.0.0.1', function () {
        socket.write('HTTP/1.1 200 Connection Established\r\n\r\n');
        if (head.length) upstream.write(head);
        upstream.pipe(socket);
        socket.pipe(upstream);
      });
      sockets.push(socket, upstream);
      upstream.on('error', function () {
        socket.destroy();
      });
      socket.on('error', function () {
        upstream.destroy();
      });
    });
    var agent = new https.Agent({ rejectUnauthorized: false, lookup: lookup });
    try {
      port = await listen(origin);
      var proxyPort = await listen(proxy);
      process.env.https_proxy = 'http://127.0.0.1:' + proxyPort;
      process.env.no_proxy = 'direct.example.invalid';
      var response = await axios.get('https://first.example.invalid:' + port + '/start', {
        httpsAgent: agent,
        timeout: 2000,
      });
      assert.strictEqual(response.data, 'direct');
      assert.deepStrictEqual(targets, ['first.example.invalid:' + port]);
    } finally {
      keys.forEach(function (key) {
        if (saved[key] === undefined) delete process.env[key];
        else process.env[key] = saved[key];
      });
      agent.destroy();
      sockets.forEach(function (socket) {
        socket.destroy();
      });
      await close(proxy);
      await close(origin);
    }
  });
});
