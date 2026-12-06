# floriangubler.ch

This project uses [Angular CLI](https://github.com/angular/angular-cli) version 22.

## Portfolio landing page

The landing page displays an animated Julia set for `z → z² + c` behind the title. The imaginary part of `c` and the zoom change in a slow loop; visitors who prefer reduced motion see a static fractal instead.

The flower icon in the bottom-left corner opens `/flowers`, a colorful flower made from braille characters that flexes in a breeze alongside a butterfly. The artwork remains still when reduced motion is preferred.

## Development server

Use Node.js 22.23.5 (see `.nvmrc`), or another version supported by Angular 22.
Install dependencies with `npm ci`.

Open the `floriangubler.ch` directory in IntelliJ IDEA. In the built-in
terminal, run:

```bash
npm ci
npm start
```

Alternatively, create an **npm** run configuration in **Run | Edit
Configurations**, select this project's `package.json` and the `start` script,
then run it. Make sure IntelliJ uses the Node.js version above.

Once the server is running, open `http://localhost:4200/` (or
`http://localhost:4200/flowers`). The application automatically reloads when
you modify source files.

## Production SSR and HTTPS

The container builds and runs the production SSR server. The Helm deployment
mounts the cert-manager certificate Secret and serves HTTPS on port 443; its
health probes use HTTPS on the same port. The chart currently uses a self-signed
issuer, so clients must trust its certificate separately.

For a `release/xxx` branch, the build publishes `xxx` and `xxx-<full commit
SHA>` image tags in addition to the existing tags. The deployment workflow uses
the commit-specific tag for the selected branch, so that commit must have been
built and pushed before deployment.

To finish a version, run the **Finish version** workflow on a branch named
`release/x.x.x` or `hotfix/x.x.x`. It creates a tag such as `release-1.2.3`
or `hotfix-1.2.3` on the merge into `main`, publishes a GitHub release with
generated notes, and deletes the finished branch. The workflow token must be
allowed to push to `main` and delete the branch under any branch protection
rules. Existing tags are not overwritten, and a branch that has moved since the
workflow started is not deleted. If a step fails after the merge is pushed,
complete the remaining steps manually; in particular, create the GitHub release
for the existing tag before deleting the branch if release creation fails.

Angular's SSR engine accepts `floriangubler.ch`, the chart's service DNS name,
`localhost`, and `127.0.0.1`. Add any other deployment hostname to
`security.allowedHosts` in `angular.json`; health probes send `floriangubler.ch`
as their Host header.

The server reads `tls.crt` and `tls.key` from `TLS_CERT_DIR`. It checks for
renewed certificates every 60 seconds and applies a valid replacement to new
connections without restarting. Reload failures are logged and the last valid
certificate remains in use; an invalid or missing certificate at startup stops
the server. Set `TLS_RELOAD_INTERVAL_MS` to change the reload interval.

For local SSR, run `npm run build` followed by
`npm run serve:ssr:floriangubler.ch`. Without `TLS_CERT_DIR`, the server uses
HTTP on port 4000. Set `PORT` to choose another port.

## Code scaffolding

Angular CLI includes powerful code scaffolding tools. To generate a new component, run:

```bash
ng generate component component-name
```

For a complete list of available schematics (such as `components`, `directives`, or `pipes`), run:

```bash
ng generate --help
```

## Building

To build the project run:

```bash
ng build
```

This will compile your project and store the build artifacts in the `dist/` directory. By default, the production build optimizes your application for performance and speed.

## Running unit tests

To execute unit tests with the [Karma](https://karma-runner.github.io) test runner, use the following command:

```bash
ng test
```

To build and test the SSR server's HTTP and HTTPS behavior, run `npm run test:ssr`.
These integration tests require OpenSSL.

## Running end-to-end tests

For end-to-end (e2e) testing, run:

```bash
ng e2e
```

Angular CLI does not come with an end-to-end testing framework by default. You can choose one that suits your needs.

## Additional Resources

For more information on using the Angular CLI, including detailed command references, visit the [Angular CLI Overview and Command Reference](https://angular.dev/tools/cli) page.

## Flower artwork inspiration
https://emojicombos.com/flower-ascii-art
