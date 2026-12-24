# Rotor temperature after a restart

[**Open the demo**](https://mustafa-elsherif.github.io/pmsm-restart-demo/) · [Model](thermal.mjs) · [Tests](tests/)

[![check](https://github.com/Mustafa-elsherif/pmsm-restart-demo/actions/workflows/check.yml/badge.svg)](https://github.com/Mustafa-elsherif/pmsm-restart-demo/actions/workflows/check.yml)
[![licence](https://img.shields.io/badge/licence-MIT-3fb29a)](LICENSE)

The magnets in a permanent magnet synchronous motor lose strength, and can be damaged for good, when they run too hot, but a spinning rotor's temperature cannot be measured directly. Controllers estimate it from what they can measure: currents, voltages, speed, ambient and coolant temperatures. Those estimators carry a memory of the motor's thermal state. When the monitor restarts, that memory is gone, and the rotor could be anywhere from cold to near its limit.

This page answers the question that remains: *given only the readings since the restart, how hot can the rotor be now?* It gives an estimate and a 90% interval that covers every possible starting temperature, and shows the interval narrowing as the minutes pass.

![The page: a cut-away motor, the readings since the restart, the rotor temperature of 75.9 °C after 30 minutes of heavy load and the interval narrowing over time](docs/images/page.webp)

<p align="center"><img src="docs/images/phone.webp" width="300" alt="The page on a phone"></p>

## The model

| Part | What it does |
|---|---|
| Features | Current and voltage magnitudes, the squared current and speed terms, which stand for copper and iron losses |
| Thermal paths | Three first-order low-pass filters with time constants of 2, 10 and 30 minutes over every feature, mixed by fitted weights |
| The unknown start | Its trace fades with a time constant of 20 minutes; the interval spans starts from ambient − 3.9 °C to ambient + 84 °C |
| Calibration | A margin of 2.9 °C on each side gives the 90% coverage measured in the course project |

All of it is in [`model.json`](model.json) and runs in [`thermal.mjs`](thermal.mjs), about sixty lines with no dependencies. The tests check that the module gives exactly the answers of the original page for the three examples, that the interval never widens, that the estimate stays inside it, and that bad readings are refused.

## Run it

```bash
python -m http.server 8000      # then open http://localhost:8000
node --test tests/thermal.test.mjs
```

## Background

A course project for CET351 Machine Learning at ElSewedy University of Technology, trained on the Paderborn University PMSM test bench data. The training code and the evaluation are kept in the course repository; this repository is the public demo. Credits for the data, the photograph and the typefaces are in [CREDITS.md](CREDITS.md).

Mustafa ElSherif · MIT licence
