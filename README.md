# ARIA: quality control for laboratory analysers

Before an analyser measures patient samples, the lab measures control samples with a known value. ARIA checks these control values with six Westgard rules, says **release, watch or stop**, and shows which rule was broken.

[![ARIA as a 3D scene: analyser, control chart and signal light](docs/bild.jpg)](https://anas9-8.github.io/aria/)

**[Try it in your browser](https://anas9-8.github.io/aria/)** (German and English, nothing to install)

![Flow from input to output](docs/ablauf.svg)

## The problem

A single control value can look fine while the whole series slowly drifts away. Reading long tables by eye misses that. The rules find it, and the chart shows where.

## Run it on your computer

You need Python 3.11 or newer.

```bash
git clone https://github.com/Anas9-8/ARIA-Automated-Root-cause-Intelligence-for-Analytical-Laboratories.git aria
cd aria
make start      # installs everything and starts http://localhost:8000
```

Without `make`, or with Docker: `docker compose up --build`. Tests: `make test`.

## What is inside

| Part | File | Job |
|---|---|---|
| Rules | `src/qc/rules.py` | the six Westgard rules |
| Comparison | `src/effects.py` | average deviation per temperature, reagent lot and calibration age |
| Web service | `src/api/main.py` | dashboard and a small JSON API, documented at `/docs` |
| AI connection | `src/mcp/server.py` | lets an AI assistant ask the same questions (MCP) |
| Test data | `data/synthetic/generate.py` | creates the synthetic control values |

The browser version uses the same rules in JavaScript. A test compares both on all 72 series.

## Limitations

- All values are synthetic. ARIA was never used in a real laboratory and is not a medical device.
- The comparison of conditions shows a pattern, not a proven cause.
- There is no login. The service is meant for one computer.
- The effect of an old calibration cannot be tested, because the data only contains recently calibrated analysers.

## What changed in version 2

The former AWS deployment, the page for simulated "what if" causes and the SQLite storage were removed. They made the project hard to explain and did not change the verdict. The old version stays in the git history. The optional causal model needs `requirements-causal.txt`.

This project was built with the help of AI tools. Simple explanation in German: [ERKLAERUNG.md](ERKLAERUNG.md).
