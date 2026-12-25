<p align="center"><img src="icon.svg" width="88" alt=""></p>

<h1 align="center">Rotor temperature after a restart</h1>

<p align="center"><b>The monitor restarted. How hot is the rotor?</b></p>

<p align="center">
<a href="https://mustafa-elsherif.github.io/pmsm-restart-demo/"><b>Open the recorder</b></a> &nbsp;
<a href="README.ar.md">العربية</a> &nbsp;
<a href="embedded/">C version for the controller</a> &nbsp;
<a href="docs/model.md">The model</a>
</p>

<p align="center">
<a href="https://github.com/Mustafa-elsherif/pmsm-restart-demo/actions/workflows/check.yml"><img src="https://github.com/Mustafa-elsherif/pmsm-restart-demo/actions/workflows/check.yml/badge.svg" alt="check"></a>
<a href="LICENSE"><img src="https://img.shields.io/badge/licence-MIT-571a22" alt="MIT licence"></a>
<img src="https://img.shields.io/badge/dependencies-none-1f6d7d" alt="No dependencies">
</p>

![The page: a chart recorder with seven possible starting temperatures running into one line](docs/images/page-en.webp)

A spinning rotor cannot carry a thermometer on a wire. The controller of a permanent magnet motor therefore keeps a running sum of the heat it has put in, and works the rotor's temperature out from currents, voltages, speed and cooling water. If the controller restarts, that sum is gone. The magnets may be cold, or close to the temperature that ruins them for good.

This project answers the question that is left: **given only the readings since the restart, how hot can the rotor be?**

- It draws every start the model considers and shows them running into each other.
- It says from which minute even the hottest start is under your magnet limit.
- It takes a programme of loads, or [a log from a real motor](#read-your-own-log).
- It runs in the browser, in English and Arabic, and as [164 bytes of state on a microcontroller](embedded/).

## How it works

![How it works. Seven starts: From cold to hot, because nobody knows which is true. Load: Current and speed, from blocks or a log. Thermal model: Three time constants, 39 weights. The range narrows: Every start is pulled towards the same answer. Two answers: When it is narrow enough, and when the magnets are safe.](docs/diagrams/how-it-works.webp)

## Read your own log

![A log on the recorder, with the invented rotor line running into the estimate](docs/images/log.webp)

Give the page a table with the columns `ambient, coolant, motor_speed, i_d, i_q, u_d, u_q`, the names used by the Paderborn dataset. Rows are averaged to the model's ten-second step. If there is a `pm` column, the magnet temperature measured on a test bench, it is drawn beside the answer and the page counts how often it lay inside the range. The file never leaves the browser.

The log that ships with the page is invented by [`tools/made_up_drive.mjs`](tools/made_up_drive.mjs). It shows the format and proves nothing about accuracy, and the page says so.

## What is in the box

| | |
|---|---|
| [`model.json`](model.json) | 39 weights, three time constants, the range of starts and the margin |
| [`thermal.mjs`](thermal.mjs) | The model in JavaScript: blocks of load, logs, and the two questions |
| [`log.mjs`](log.mjs) | Reading, averaging and saving tables |
| [`recorder.mjs`](recorder.mjs), [`rotor.mjs`](rotor.mjs) | The paper, the pen and the motor's cross-section, drawn as SVG |
| [`embedded/`](embedded/) | The same model in C99, with a header generated from `model.json` |
| [`tests/`](tests/) | 23 tests of the model, the logs and the C code, and a person's walk through the page |

## Run it

```bash
python3 -m http.server 8000     # then open http://localhost:8000
node --test tests/*.test.mjs    # needs Node 22 or newer and a C compiler
```

There is nothing to install and nothing to build.

## How sure is it?

- The range is a 90% interval, calibrated on the test bench data. It misses now and then.
- The weights belong to one motor on one bench. Another motor needs its own fit.
- Every push checks that the page still gives the answers of the first version, that the range never opens again, and that the C code stays within a hundredth of a degree of the page.

It is an estimate, not a protection device.

## Credits

Data from the LEA department of Paderborn University, photographs by Wusel007 and Biswarup Ganguly, type by the Changa Project. Details and licences are in [CREDITS.md](CREDITS.md).

Designed and built by **[Mustafa ElSherif](https://github.com/Mustafa-elsherif)**. [MIT licence](LICENSE).
