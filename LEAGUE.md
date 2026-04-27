# NPBL Showdown

This workspace contains a Pokémon Showdown client plus the matching custom server data for `[Gen 9] NPBL Champions NatDex Draft`.

## Format

The active league format is `[Gen 9] NPBL Champions NatDex Draft`.

Added restrictions:

- `Dynamax Clause`
- `Z-Move Clause`
- Hidden Power is rejected during team validation, including typed Hidden Power variants

## Local Setup

Install and build everything:

```sh
npm run league:setup
```

Start the league stack manually:

```sh
npm run league:start
```

Open:

```text
http://localhost:8080/
```

The browser will redirect to:

```text
http://localhost:8080/play.pokemonshowdown.com/league-client.html
```

The browser client connects to the same host on port `8000` for battles.

## Keep It Running

Install it as a macOS LaunchAgent:

```sh
npm run league:service:install
```

That starts the league stack now, starts it again when you log in, and restarts it if it crashes.

Check the service:

```sh
npm run league:service:status
```

Stop and remove the service:

```sh
npm run league:service:uninstall
```

LaunchAgent logs are written to:

```text
logs/launchd/stdout.log
logs/launchd/stderr.log
```

## Let Players Connect

This setup runs the league server on this computer. For players outside this computer to connect, you need a public route to this machine.

The current public setup uses Cloudflare Tunnel for:

```text
https://playnpbl.org/
```

Install the tunnel as a macOS LaunchAgent:

```sh
npm run league:tunnel:install
```

Check the tunnel service:

```sh
npm run league:tunnel:status
```

Stop and remove the tunnel service:

```sh
npm run league:tunnel:uninstall
```

Tunnel logs are written to:

```text
logs/cloudflared/stdout.log
logs/cloudflared/stderr.log
```

For a clean one-link setup, use HTTPS on standard port `443` with a reverse proxy. [NPBL_Caddyfile](NPBL_Caddyfile) is a starter Caddy config:

```text
https://npbl.example.com/
```

That single link serves the client and proxies battle WebSocket traffic under `/showdown/` to the local battle server.

If you do not use a reverse proxy, expose:

- client port `8080`
- battle/WebSocket port `8000`

Common options:

- Router port forwarding: forward public TCP `8080` to this computer's `8080`, and public TCP `8000` to this computer's `8000`.
- Tunnel/proxy service: point the public client URL to local `8080`, and make sure WebSocket traffic to local `8000` is also exposed.

Once exposed, players open:

```text
http://<your-public-host-or-ip>:8080/
```

If you use different public ports or a reverse proxy, make sure the client reaches the battle server at the same hostname on port `8000`, or use:

```text
http://<client-host>:8080/play.pokemonshowdown.com/league-client.html?~~<battle-host>:8000
```

## Useful Commands

Run only the battle server:

```sh
npm run league:server
```

Run only the client web server:

```sh
npm run league:client
```

Use a different battle server from the same client page:

```text
http://localhost:8080/play.pokemonshowdown.com/league-client.html?~~host:8000
```

## Notes

`server-asl/config/config.js` enables `noguestsecurity` so players can use names without setting up a Pokémon Showdown login server. That is practical for a trusted private league, but it is not a secure public-auth setup.
