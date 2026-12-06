import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import express from 'express';
import { readFileSync, realpathSync } from 'node:fs';
import { createServer } from 'node:https';
import { dirname, join, resolve } from 'node:path';
import { createSecureContext } from 'node:tls';
import { fileURLToPath } from 'node:url';

const serverDistFolder = dirname(fileURLToPath(import.meta.url));
const browserDistFolder = resolve(serverDistFolder, '../browser');

const app = express();
const angularApp = new AngularNodeAppEngine();

/**
 * Example Express Rest API endpoints can be defined here.
 * Uncomment and define endpoints as necessary.
 *
 * Example:
 * ```ts
 * app.get('/api/**', (req, res) => {
 *   // Handle API request
 * });
 * ```
 */

/**
 * Serve static files from /browser
 */
app.use(
  express.static(browserDistFolder, {
    maxAge: '1y',
    index: false,
    redirect: false,
  }),
);

/**
 * Handle all other requests by rendering the Angular application.
 */
app.use((req, res, next) => {
  angularApp.handle(req)
    .then((response) => response ? writeResponseToNodeResponse(response, res) : next())
    .catch(next);
});

/**
 * Start the server if this module is the main entry point.
 * The server uses HTTPS when TLS_CERT_DIR is configured.
 */
function startServer(): void {
  const port = process.env['PORT'] || 4000;
  const certificateDirectory = process.env['TLS_CERT_DIR'];

  if (certificateDirectory !== undefined) {
    if (!certificateDirectory) {
      throw new Error('TLS_CERT_DIR must not be empty');
    }

    const interval = Number(process.env['TLS_RELOAD_INTERVAL_MS'] ?? 60_000);
    if (!Number.isSafeInteger(interval) || interval < 1 || interval > 2_147_483_647) {
      throw new Error('TLS_RELOAD_INTERVAL_MS must be a positive integer');
    }

    const readCertificate = () => {
      const certPath = realpathSync(join(certificateDirectory, 'tls.crt'));
      const keyPath = realpathSync(join(certificateDirectory, 'tls.key'));
      if (dirname(certPath) !== dirname(keyPath)) {
        throw new Error('TLS certificate and key must belong to the same Secret revision');
      }
      const cert = readFileSync(certPath);
      const key = readFileSync(keyPath);
      createSecureContext({ cert, key });
      return { cert, key };
    };

    let currentCertificate = readCertificate();
    const server = createServer(currentCertificate, app);
    server.listen(port, () => {
      console.log(`Node Express server listening on https://localhost:${port}`);
    });
    server.on('error', (error) => {
      console.error('HTTPS server failed:', error);
      process.exitCode = 1;
    });

    setInterval(() => {
      try {
        const nextCertificate = readCertificate();
        if (!currentCertificate.cert.equals(nextCertificate.cert) ||
            !currentCertificate.key.equals(nextCertificate.key)) {
          server.setSecureContext(nextCertificate);
          currentCertificate = nextCertificate;
          console.log('TLS certificate reloaded');
        }
      } catch (error) {
        console.error('Failed to reload TLS certificate:', error);
      }
    }, interval).unref();
  } else {
    const server = app.listen(port, () => {
      console.log(`Node Express server listening on http://localhost:${port}`);
    });
    server.on('error', (error) => {
      console.error('HTTP server failed:', error);
      process.exitCode = 1;
    });
  }
}

if (isMainModule(import.meta.url)) {
  try {
    startServer();
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exitCode = 1;
  }
}

export const reqHandler = createNodeRequestHandler(app);
