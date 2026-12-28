<a href="https://anas9-8.github.io/aria/"><img src="docs/bild.jpg" width="100%" alt="A central hospital laboratory in the evening: analyser, sample tubes, control chart on the wall and a signal light"></a>

<h1 align="center">ARIA: may this analyser measure today?</h1>

<p align="center">Watches a laboratory analyser and says <b>release, watch, stop or check now</b>, always with the reason.</p>

<p align="center"><a href="https://anas9-8.github.io/aria/"><img src="docs/demo.svg" height="48" alt="Try it live in the browser"></a></p>

> [!IMPORTANT]
> **This is a working program, not only a 3D animation.**
> **[▶ Try it yourself](https://anas9-8.github.io/aria/#testen)** – type your own control values and see whether the analyser may measure, and why. No sign-up.
> The 3D room above the tool explains how the process works.

<p align="center"><code>Python</code> <code>pandas</code> <code>FastAPI</code> <code>pytest</code> <code>Docker</code> <code>BPMN 2.0</code> <code>GitHub Actions</code></p>

> [!TIP]
> **A wrong analyser looks exactly like a correct one.** On one day in the demo it starts to read too high after patient 100, between two control samples. ARIA finds it anyway. How many patients does it need?

<table><tr><td width="33%" valign="top"><b>The problem</b><br><br>Control samples with a known value are measured only a few times a day. If the analyser drifts at ten and the next control is at four, hundreds of results may be wrong.</td><td width="33%" valign="top"><b>Two checks</b><br><br>Six Westgard rules look at the control samples. In between, the average of the last 50 patients is watched. On a normal day it hardly moves.</td><td width="33%" valign="top"><b>The result</b><br><br>A clear word, the broken rule and what stands out: warm room, new reagent lot. A person decides what happens next.</td></tr></table>

## How it works

![BPMN plan of the project](docs/prozess.svg)

Control samples and patients are two paths to the same question. Both end with a person. The plan is a real BPMN 2.0 file: [docs/prozess.bpmn](docs/prozess.bpmn). It opens, for example, at [bpmn.io](https://demo.bpmn.io/).

## What I learned

The first version of the rule R-4s compared two results that followed each other. A check against the original source showed that this is wrong: R-4s compares two control samples **of the same run**, one above +2 SD and one below -2 SD. Now it does, and a test makes sure that it stays this way.

## How well does it work?

Measured on 400 invented days for each row, with 400 sodium results a day. From patient 101 on, the analyser reads too high:

| Error of the analyser | Noticed on | Patients until the alarm (median) |
|---|---|---|
| 0.5 mmol/L | 28 of 400 days | too rarely noticed |
| 1 mmol/L | 226 of 400 days | 136 |
| 1.5 mmol/L | 391 of 400 days | 67 |
| 2 mmol/L | 398 of 400 days | 44 |
| 3 mmol/L | 398 of 400 days | 30 |

On normal days there was a false alarm on 3 of 400. Small errors are missed often. That is why the second check completes the control samples and never replaces them.

Hospital laboratories test the same idea under the name patient-based real-time quality control: [IFCC recommendation](https://d-nb.info/1258009153/34), [seven years of experience](https://pubmed.ncbi.nlm.nih.gov/42285339/).

## Files and folders

```text
src/qc/rules.py           the six Westgard rules
src/qc/patient_mean.py    average of the patients, learning its limit, measuring how well it works
src/effects.py            compares warm rooms, reagent lots and time since calibration
src/ingestion/loader.py   reads the control results from a CSV file
src/api/main.py           web service, documented at /docs
data/synthetic/           creates all invented values
dashboard/                the 3D page, the same as in the demo
tests/                    rules, average, web service, page and Python give the same answers
```

## Run it

<details>
<summary><b>On your computer (Python 3.11 or newer)</b></summary>

```bash
git clone https://github.com/Anas9-8/ARIA-Automated-Root-cause-Intelligence-for-Analytical-Laboratories.git aria
cd aria
make start      # installs everything, then open http://localhost:8000
```

Without `make`: `docker compose up --build`.

</details>

<details>
<summary><b>Ask the web service</b></summary>

```bash
curl -X POST localhost:8000/qc/check -H "Content-Type: application/json" -d '{"z_scores": [1.1, 1.2, 1.3, 1.4]}'
# {"status": "FAIL", "rules": ["4-1s"]}
```

Every single value is small. Four of them in a row on the same side are a reason to stop.

</details>

<details>
<summary><b>Tests and new data</b></summary>

```bash
make test       # all tests
make data       # creates the invented values again
```

</details>

## Limits

- All values are invented. ARIA was never used in a laboratory and is not a medical device.
- Limits for the patient average have to be worked out for every test and every laboratory. Here there is only sodium.
- The rules follow [Westgard's description](https://www.westgard.com/mltirule.htm). How far back each rule looks is my own choice.
- The comparison of rooms and reagent lots shows a pattern, not a proven cause.
- There is no login. The service is meant for one computer.

Built with the help of AI tools. Simple explanation in German, with interview questions: [ERKLAERUNG.md](ERKLAERUNG.md).
