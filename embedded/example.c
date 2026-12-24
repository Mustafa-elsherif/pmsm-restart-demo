/* Reads "ambient coolant rpm i_d i_q u_d u_q" once per line, one line per model step,
 * and prints the low end, the estimate and the high end for that step. */
#include <stdio.h>

#include "rotor_restart.h"

int main(void) {
  rr_state state;
  rr_reading r;
  rr_answer a;
  int started = 0;
  while (scanf("%f %f %f %f %f %f %f", &r.ambient, &r.coolant, &r.motor_speed, &r.i_d, &r.i_q,
               &r.u_d, &r.u_q) == 7) {
    if (!started) rr_restart(&state, r.ambient), started = 1;
    if (rr_step(&state, &r, &a) != 0) return 1;
    printf("%.4f %.4f %.4f\n", a.low, a.estimate, a.high);
  }
  return started ? 0 : 1;
}
