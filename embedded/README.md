# On the controller

The page's model in C99, for the processor that lost its memory in the first place.

```c
#include "rotor_restart.h"

static rr_state state;

void monitor_start(float ambient) { rr_restart(&state, ambient); }

void every_ten_seconds(const rr_reading *r) {
  rr_answer a;
  if (rr_step(&state, r, &a) == 0 && a.high > MAGNET_LIMIT) reduce_current();
}
```

| | |
|---|---|
| Memory | 164 bytes of state, nothing on the heap |
| Code and tables | 648 bytes for a Cortex-M4 with FPU (clang 18, `-Os`) |
| Work | one pass over 39 numbers and two square roots every 10 seconds |
| Precision | single; 0.0002 °C or less from the page's double precision over four hours |

`model.h` is generated from [`model.json`](../model.json) by [`tools/model_to_c.mjs`](../tools/model_to_c.mjs), and the tests fail when the two part. Feed `rr_step` the average readings of each step. `MAGNET_LIMIT` and `reduce_current` are yours: this is an estimate with a 90% interval, not a protection device.

Try it on a desk:

```bash
cc -std=c99 -O2 -o example embedded/example.c embedded/rotor_restart.c -lm
yes "24.1 19.1 5000 -138.4 53.4 -96.4 87.2" | head -180 | ./example | tail -1
```
