# Unified AIOps

A live factory-monitoring demo for smart automobile manufacturing. It combines sensor telemetry, machine and software logs, alerts, incident correlation, and predictive maintenance in one Next.js workspace.

## Run the frontend

Use Node.js 20.19+ or 22.12+ and npm.

```sh
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and choose **Open dashboard**. The mock mode is the default. The demo owner is **owner@demo.local** with password **Demo@12345**. Optional public configuration is listed in `.env.example`.

The demo uses browser storage for owner changes, alert rules, work orders, settings, and incident evidence. Creating a custom owner replaces the demo owner in that browser. To return to the initial demo, clear site data or open a new browser profile. Browser storage and the route cookie simulate an owner session for the demo. Keep production accounts and real API keys on the backend.

For a local demo without on-demand development compilation, run `npm run build` once and then `npm start`. Use `npm run dev` when editing the app. The development server writes to `.next-dev` and the production build writes to `.next-production`, so their generated files stay separate. Once the dashboard opens, switching views uses browser navigation with the existing live demo session. URLs remain shareable and can be refreshed directly.

## Sensor telemetry

Every demo machine streams seven sensor channels. Open a machine, select a sensor reading, and choose a time range to inspect its history.

| Sensor | Reading | Demo threshold |
| --- | --- | --- |
| Temperature | Machine temperature in °C | ≥ 82 °C |
| Vibration | Vibration RMS in mm/s | ≥ 4.5 mm/s |
| Current | Motor or electrical current in A | ≥ 25 A |
| Acoustic | Machine sound level in dB | ≥ 85 dB |
| Pressure | Fluid or air pressure in kPa | ≥ 520 kPa |
| Proximity | Object clearance in mm | ≤ 8 mm |
| Strain | Mechanical deformation in microstrain (µε) | ≥ 175 µε |

Set chart and anomaly limits in **Settings**. Configure independent notification thresholds in **Alerts & Notifications**. **System Health** can simulate abnormal noise, a pressure surge, a proximity obstruction, or excessive strain, in addition to the existing scenarios. All readings and fault events originate in the browser simulator.

## Walk through a fault

1. Open **System Health** and select **Press-4** as the target machine.
2. Choose **Cooling failure** and click **Inject fault**.
3. Open the resulting incident to compare the software error and sensor anomaly on a shared time axis.
4. Open **Machines → Press-4** to see the anomaly marker, health change, and updated prediction. Check the matching event in **Logs** and the alert in **Alerts & Notifications**.
5. In **Maintenance**, create a work order and complete it. The order survives a reload.

The simulator starts with 12 machines across two plants and three lines. It generates seven days of deterministic historical signals and samples live at 1×, 5×, or 20×. Ten fault scenarios generate correlated events. Signal history is bounded to 300 points per machine and charts refresh in batches. Failures and recommendations are rule-based demo outputs.

To try account recovery, use **Forgot password?** and open the **Dev mailbox** on the code screen. The mock sender also logs the code in the browser console. Codes expire after ten minutes, allow five attempts, and can be resent after 30 seconds. Signup verification is optional through `NEXT_PUBLIC_REQUIRE_EMAIL_VERIFICATION_ON_SIGNUP`. The mock mailbox is in memory, so use **Resend code** after a full browser refresh on the verification screen.

## Checks

```sh
npm run typecheck
npm run lint
npm test
npx playwright install chromium
npm run test:e2e
npm run build
```

Set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` to use an installed Chrome or Chromium executable. Set `PLAYWRIGHT_BASE_URL` to test an existing local server. Playwright covers the landing and sign-in journey, route protection, reset, offline handling, and correlated fault injection.

## Frontend service contract for Phase 2

`src/lib/schemas.ts` defines the payloads and `src/lib/services/contracts.ts` defines service interfaces. The factory in `src/lib/services/index.ts` selects the browser simulator or the HTTP and WebSocket adapters. Once the Python service provides these endpoints, set `NEXT_PUBLIC_DATA_MODE=api`. Serve the app and API on the same origin or proxy the API and WebSocket through that origin. The middleware checks for `aiops_access` or `aiops_refresh` cookies, the API validates the session, and the client echoes `aiops_csrf` in the `X-CSRF-Token` header for mutations. Keep the session cookies HttpOnly, Secure, and SameSite=Lax in production.

| Domain | Routes under `/api/v1` |
| --- | --- |
| Auth | POST `/auth/signup`, `/auth/login`, `/auth/logout`, `/auth/refresh`, `/auth/forgot-password`, `/auth/verify-code`, `/auth/reset-password`, `/auth/change-password`; GET `/auth/me` |
| Optional signup verification | POST `/auth/verify-email`, `/auth/resend-verification` |
| Machines | GET `/machines`, `/machines/{id}`, `/machines/{id}/telemetry?range=live\|15m\|1h\|24h\|7d` |
| Events | GET `/logs`, `/anomalies`, `/incidents`, `/incidents/{id}`; PATCH `/anomalies/{id}` |
| Maintenance | GET `/predictions`, `/workorders`; POST `/workorders`; PATCH `/workorders/{id}` |
| Alerting | GET `/alerts`, `/alert-rules`; POST `/alert-rules`; PATCH `/alerts/{id}`, `/alert-rules/{id}`; DELETE `/alert-rules/{id}` |
| System and settings | GET `/system/status`, `/settings`, `/healthz`; PUT `/settings`, `/settings/provider-key`; POST `/simulator/scenario` |
| Ingestion | POST `/ingest/telemetry`, `/ingest/logs` |

`/ws/live` is authenticated by the session cookie and sends typed `{ type, data }` envelopes for `telemetry`, `logs`, `alerts`, `anomalies`, `incidents`, and `heartbeat`. The adapter sends `{ "type": "ping" }`, expects heartbeat replies, and reconnects with bounded exponential backoff. Response errors use `{ "error": { "code": "...", "message": "...", "fields": {} } }` with optional `retry_after` in seconds.

## How to connect real hardware

The planned Phase 2 gateway posts normalized UTC payloads to `factory/{plant}/{line}/{machine_id}/telemetry` (QoS 1), `.../status` (retained, with a Last Will), `.../events`, `factory/{plant}/gateway/{gateway_id}/heartbeat`, and `factory/{plant}/logs/{source}`. Use the exported telemetry and log schemas as the payload contract. Set `DATA_SOURCE=mqtt` on the Python service once MQTT ingestion is in place. Next.js consumes the same REST and stream shapes in either source mode. The gateway publisher example is part of Phase 2.

## How to plug in AI

The Python phase will provide replaceable anomaly detection, prediction, correlation, and recommendation interfaces. To add an Isolation Forest anomaly detector, train it on baseline temperature, vibration, and current, adapt its scores to the anomaly schema, then register its factory in the backend analytics registry. Return `engine: "ml"` for model outputs and preserve the telemetry, anomaly, and incident fields the frontend consumes. LLM providers and key storage belong on the backend. The mock settings disables key entry, and the API adapter supports a write-only provider-key endpoint.

