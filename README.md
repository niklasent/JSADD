# JSADD — JavaScript Anti-Debugging Detection

JSADD is a Manifest V3 browser extension that reports evidence of JavaScript techniques which can impede, alter, or detect debugging. A finding is an **indicator, not proof that a website is malicious**: monitoring, compatibility libraries, analytics, and ordinary layout code can produce similar signals.

## Supported indicators

| Indicator | Category | Confidence | What JSADD observes |
| --- | --- | --- | --- |
| ShortCut | Impediment | High | A trusted developer-tools shortcut or context-menu event was prevented. |
| TrigBreak | Impediment | High | Chrome paused repeatedly at the same source location during a short debugger scan. |
| ConClear | Impediment | High | The console was cleared at least three times in two seconds. |
| ModBuilt | Alteration | Low | A monitored built-in object was changed. Polyfills and instrumentation may do this legitimately. |
| WidthDiff | Detection | Low | All inner and outer window dimensions were read within one second. Responsive layout code may do this legitimately. |
| LogGet | Detection | Medium | A console argument exposed an inspection-related getter or custom string conversion hook. |
| Firebug Lite | Detection | Low | The historical Firebug Lite global was present. This legacy detector is retained for compatibility research. |

The popup groups findings by category and shows their strongest confidence, observation count, and source. Repeated observations of the same technique are aggregated rather than treated as independent verdicts.

## How it works

JSADD separates page instrumentation from trusted extension state:

1. An isolated content script creates a random channel for the current document.
2. small, idempotent detectors run in the page's `MAIN` world and publish structured evidence through that channel.
3. The isolated bridge validates the channel, message shape, technique identifier, origin, and payload size.
4. The service worker derives the tab, frame, URL, and document identity from Chrome's trusted sender metadata and stores aggregated findings in `storage.session`.
5. The popup requests findings from the service worker. TrigBreak is measured separately through a short, bounded Chrome Debugger Protocol scan.

Detector scripts use stable dynamic-registration IDs. Disabling JSADD unregisters the page-world detectors and stops active debugger scans; enabling it reconciles registrations again. The current page is reloaded after using the popup switch so instrumentation starts consistently at `document_start`.

## Privacy and stored data

JSADD contains no telemetry and sends no browsing data to a remote service.

- Settings (`active`, badge, dark mode, and silent mode) are stored in `storage.sync` and may be synchronized by Chrome.
- Findings, page URLs, document IDs, counts, confidence, and short detector details are kept in memory-backed `storage.session`.
- Per-tab findings are removed on navigation or when the tab closes. Session storage survives service-worker suspension but is cleared when the extension is disabled, reloaded, or updated, and when the browser restarts.
- Page scripts cannot read `storage.session`; only trusted extension contexts use it.

## Permissions

| Permission | Why it is required |
| --- | --- |
| `scripting` | Registers the detectors in the page's `MAIN` world and removes them when JSADD is disabled. |
| `storage` | Stores synchronized settings and in-memory session findings. |
| `debugger` | Runs the bounded TrigBreak scan and resumes only pauses identified as detector candidates. Silent mode disables these attachments, although Chrome still displays the install-time permission warning. |
| `http://*/*`, `https://*/*` | Runs the isolated bridge and page detectors on web pages. Chrome-internal and other restricted pages are not scanned. |

The broader `tabs` permission is intentionally not requested; the extension only uses tab operations that do not require it and relies on declared host access for matching page URLs.

## Compatibility

The current implementation targets **Chromium 106 or newer**. Chrome 106 is the minimum because JSADD uses trusted `MessageSender.documentId` and `documentLifecycle` metadata; dynamic `MAIN`-world scripts and `storage.session` were introduced earlier in Chrome 102.

Firefox is not currently packaged by this repository. Modern Firefox supports main-world execution mechanisms, so the historical lack of a `MAIN` world is no longer the primary blocker. A Firefox port still needs replacements for Chrome-specific dynamic-script behavior, sender/lifecycle assumptions, session-storage details, and especially the `chrome.debugger`-based TrigBreak scanner.

## Limitations

- Page-world instrumentation is observable and can be modified by a hostile page. JSADD is an analysis aid, not a tamper-proof security boundary.
- Low- and medium-confidence indicators have plausible benign causes. Review the page behavior and source before drawing conclusions.
- TrigBreak scans for two seconds, only one scan runs per tab, and the scanner detaches on completion, timeout, navigation, deactivation, or error.
- Explicit breakpoints and exception pauses are never resumed automatically. If another debugger already controls the tab, TrigBreak may be unavailable.
- Restricted URLs such as `chrome://` pages and the Chrome Web Store cannot be instrumented.
- New frames and documents are isolated by Chrome-provided document and frame identities; popup results describe the current top-level document and any accepted frame evidence associated with it.

## Installation

To load a development build in Chrome:

1. Open `chrome://extensions`.
2. Enable **Developer mode**.
3. Choose **Load unpacked**.
4. Select `platforms/chrome` from this repository.

## Development and tests

Node.js 24 is used by CI.

```sh
npm ci
npm run check
```

`npm run check` validates JavaScript and JSON sources and runs the deterministic unit suite. The end-to-end suite uses an installed local Chrome and loads the unpacked extension:

```sh
npm run test:e2e
```

On non-macOS systems, set `JSADD_CHROME_PATH` to the Chrome or Chromium executable. The fixtures under `tests/fixtures` include positive detector cases and benign counterexamples.

## Possible future detectors

Further research could cover timing-based debugger detection, console flooding and output suppression, dynamically generated or obfuscated `debugger` statements, DevTools-specific getters on errors/images/regular expressions, source-map or custom-formatter side effects, stack-trace inspection, and repeated focus/visibility probes. Each should be introduced with a concrete evidence schema, transparent instrumentation, benign counterexamples, and a calibrated confidence level.

## References

1. Marius Musch and Martin Johns. [“U Can't Debug This: Detecting JavaScript Anti-Debugging Techniques in the Wild”](https://www.usenix.org/conference/usenixsecurity21/presentation/musch). 30th USENIX Security Symposium, 2021.
2. Sindre Sorhus. [devtools-detect](https://github.com/sindresorhus/devtools-detect).
3. Chrome documentation: [`chrome.runtime` sender metadata](https://developer.chrome.com/docs/extensions/reference/api/runtime), [`chrome.scripting`](https://developer.chrome.com/docs/extensions/reference/api/scripting), and [`chrome.storage`](https://developer.chrome.com/docs/extensions/reference/api/storage).

## License

[GPLv3](LICENSE.txt)
