# PocketJS Web consumer

This directory is a standalone browser package for **com.codeeagle.logos**. It contains the real pinned PocketJS WebAssembly runtime with the app's admitted QuickJS bytecode and PAK embedded during the build. It does not require Flutter, Dart, Xcode, Android SDK, or a WeChat runtime.

Serve this directory over HTTP(S), then import `pocket-web.js` and load `pocket.config.json`. `PocketWebRuntime` accepts an HTML Canvas2D surface:

```html
<canvas id="pocket" style="width:100%;height:100%"></canvas>
<script type="module">
import { PocketWebRuntime } from './pocket-web.js';
const canvas = document.querySelector('#pocket');
const config = await fetch('./pocket.config.json').then(r => r.json());
const runtime = new PocketWebRuntime({ canvas, engineUrl: './engine/pocketjs.wasm', qjbcUrl: './app.qjbc', pakUrl: './app.pak', config });
await runtime.mount();
</script>
```

The host provides pointer input, a browser IME overlay, resize/visibility lifecycle and app-scoped `localStorage` for manifest-declared `platform.storage.*`. Worker QJBC and its admission descriptor are preserved in the package when declared; a Worker package requires the matching pinned Worker ABI in the engine and an explicit host `workerHttpOrigins` allowlist (manifest capabilities do not grant network origins). Rendering runs on the main thread by default. Enable `pocket-render-worker.js` with `renderWorker: true` or build flag `--render-worker`; this requires `OffscreenCanvas` and fails clearly when the browser or CSP does not allow it. It never silently falls back to a second rendering implementation. Hardware APIs are not silently emulated: register a real capability handler with `PocketWeb.registerCapability(name, handler)`, or the guest receives an explicit unsupported/unconfigured error.
