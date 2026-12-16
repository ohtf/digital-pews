# Development scripts

The chart runtime still needs no build step. Documentation tooling requires Python 3.11+ and Node.js 22+; install its isolated environment once:

```bash
python3 -m venv .venv-docs
.venv-docs/bin/pip install --require-hashes -r requirements.txt
```

| Command | Purpose |
| --- | --- |
| `s/up` / `s/up demo` | Run the standalone demo using Docker Compose |
| `s/up smart` | Run the SMART-on-FHIR sandbox |
| `s/smart-compose` | Pass arguments to Docker Compose using the sandbox defaults and optional local overrides. Example: `s/smart-compose config --quiet`. |
| `s/down` | Stop Docker Compose services |
| `s/docs` | Preview Zensical, open a browser and watch source changes; chooses a free port in 8000-8030 |
| `s/docs --dev-addr localhost:8015` | Override the preview address |
| `s/docs --no-open` | Preview without opening a browser |
| `s/check-docs-nav` | Stage documentation and check missing/unlisted pages, without Python dependencies |
| `s/build-site` | Build `_site/`: Zensical at root, standalone harness at `/demo.html`, old `/docs/` redirects |
| `s/test-playback` | Rebuild `_site/` and check both standalone playback sliders in headless Chromium |
| `s/sync-ohtf-theme [--check] /path/to/openhealthtechnology.org-website` | Deliberately import or verify the pinned OHTF branding snapshot; never needed for normal builds |
| `s/version++ patch --dry-run` | Plan a development version bump without mutations or network calls |
| `s/version++ --initial` | With explicit authorisation and no release tags, publish the current version as the first development snapshot |
| `s/version++ patch` / `s/version++ minor` | After explicit approval, validate and land a release commit; CI tags and publishes a development prerelease |

See [`../spec/releases.md`](../spec/releases.md) for release prerequisites, protection detection, recovery and the deliberate 0.x-only policy. Release commands target the named `ohtf` remote explicitly and require its fetch/push URLs to identify `ohtf/digital-pews`. Rename `origin` to `ohtf` in a fresh official clone before releasing.

`mkdocs.yml` is the source configuration. `s/prepare-docs.mjs` expands its navigation markers from the scenario catalogue and specification headings into ignored `.docs-config.yml`, and stages content in ignored `.docs-source/`. Edit `docs/`, `spec/`, `SAFETY.md` or the original reference register, never the staged copies. Source-relative Markdown links are mapped to published pages where possible; code links point to GitHub. The development watcher refreshes staged copies and reloads the scenario catalogue automatically. Restart it after changing the generator itself.

Scenario pages are generated from `demo/scenarios.js`; neither their patient data nor their navigation entries are maintained twice. Each page embeds `_demo/demo.html?embed=1#scenario-id` in an isolated iframe. Embedded mode hides only the demo picker and starts display controls collapsed; clinical scoring and chart styles remain unchanged. The frame scrolls independently to retain its fixed playback/status controls, with a standalone link available for a larger view.

Refresh documentation dependencies deliberately with `uv pip compile --generate-hashes requirements.in -o requirements.txt`, then reinstall and rebuild. Zensical is an MIT-licensed, documentation-only dependency checked against its official PyPI release. Its pinned transitive tree is recorded in `requirements.txt`; it adds no chart runtime dependencies. If the tool is replaced later, original Markdown and the unbuilt demo remain usable.

## Browser playback checks

Run `s/test-playback` after setting up the docs tools above. It uses an existing Python Playwright installation and serves only the freshly built `_site/` on a temporary loopback port. The command does not install anything or require an existing server. To set up Playwright if needed, activate a separate virtual environment:

```bash
python3 -m venv .cache/playback-venv
source .cache/playback-venv/bin/activate
python3 -m pip install playwright
```

The runner uses `chromium` on `PATH`, or a browser specified by `CHROMIUM_PATH`. Otherwise run `python3 -m playwright install chromium` to use Playwright's browser. These are opt-in local tools, not project or CI dependencies.
