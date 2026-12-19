# Leguliant

## Running with Docker (recommended)

Start the development server using the provided script:

```bash
./run.sh
```

This runs `docker compose up` using [docker-compose.yml](./docker-compose.yml) and serves the app at `http://localhost:3000`.

### Options

Override the port:

```bash
PORT=8080 ./run.sh
```

Stop the server with `Ctrl+C`, or if running in the background (`./run.sh -d`):

```bash
./run.sh --down
```

## Develop

Just open your vscode to run inside a devcontainer if you have
docker or podman installed.

### Inside the devcontainer or on your host

To install dependencies

```bash
bun install
```

Start the development server:

```bash
bun dev
```

Build for production:

```bash
bun run build
```

Run in production mode:

```bash
bun start
```

## Verification & Formatting

Run unit tests:

```bash
bun test
```

Type check:

```bash
bun check
```

Format code:

```bash
bun format
```

## License

This project is licensed under the GNU Affero General Public License v3.0 or later (AGPL-3.0-or-later). See [LICENSE](./LICENSE) for the full text.
