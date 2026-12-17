# Modern Combat Online — multiplayer foundation

This is a deployable two-player online prototype. Players can create a room, share its five-character code, and join from different Wi-Fi networks or mobile data. The server relays player positions and validates basic hit/health/score events.

## Run locally

Requires Node.js 20+.

```bash
npm install
npm start
```

Open `http://localhost:3000` on the host device. For testing on another device in the same LAN, use the host's LAN IP. This LAN test is optional; cross-network play requires public deployment.

## Deploy publicly (Render)

1. Upload this folder to a GitHub repository.
2. In Render, create a **Web Service** from that repository.
3. Runtime: Node. Build command: `npm install`. Start command: `npm start`.
4. Deploy. Open the HTTPS address Render gives you. Both players use that same address, but can be on completely different networks.

The app uses Socket.IO WebSocket with polling fallback. HTTPS is provided by the hosting platform.

## Current prototype limits

- This is the online connection/gameplay foundation, not the finished WAREHOUSE map.
- The current arena is a lightweight greybox layout. The detailed approved WAREHOUSE geometry, props, route balancing, and final materials still need to be integrated.
- The prototype supports two players, basic movement replication, simple player silhouettes, firing, 25 damage per hit, 100 HP, and score on elimination.
- The hit test is a basic player-ray check. It does not yet account for cover/line-of-sight; that must be added alongside authoritative map collision before competitive play.
- Mobile controls are experimental. Desktop mouse/keyboard should be used for the first connectivity test.
- Do not expose this prototype as a public competitive server without adding rate limits, stronger server-side movement validation, room expiry, and anti-cheat protections.

## Health check

`/health` returns a small JSON status response.
