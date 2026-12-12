# `@adminex/sdk`

Lightweight, zero-dependency, non-blocking TypeScript/JavaScript SDK for connecting applications to **Adminex**.

## Features
- **Asynchronous batching:** Queues events, errors, and metrics in memory and flushes on interval or batch threshold.
- **Zero host-app impact:** Network failures, timeouts, and API outages are caught safely without crashing or blocking the host application.
- **Configurable sampling:** `sampleRate` (`0..1`) controls event/metric volume while ensuring errors and health reports are always captured.
- **Bounded retries:** Exponential backoff up to `maxRetries` on transient network/5xx errors; never retries permanent 4xx errors.
- **Automatic scrubbing:** Recursively redacts sensitive keys (`password`, `token`, `secret`, `apiKey`, `authorization`, `cookie`, etc.) before data leaves the host application.

See [SDK_INTEGRATION_GUIDE.md](../docs/SDK_INTEGRATION_GUIDE.md) for Node.js, Express, React, and REST examples.
