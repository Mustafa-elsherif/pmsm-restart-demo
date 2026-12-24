/* How hot the rotor can be after the monitor restarted.
 *
 * Call rr_restart() once when the monitor starts, then rr_step() every
 * RR_STEP_SECONDS with the readings of that step. No heap, no files, and nothing
 * from the C library but sqrtf().
 */
#ifndef ROTOR_RESTART_H
#define ROTOR_RESTART_H

#include "model.h"

typedef struct {
  float ambient, coolant;    /* degrees C */
  float motor_speed;         /* rpm */
  float i_d, i_q;            /* A */
  float u_d, u_q;            /* V */
} rr_reading;

typedef struct {
  float path[RR_PATHS][RR_INPUTS];
  float fade;                /* share of the unknown start that is left */
  float ambient_at_restart;
} rr_state;

/* Degrees C. The 90 % interval covers every start the model considers. */
typedef struct {
  float low, estimate, high;
} rr_answer;

void rr_restart(rr_state *s, float ambient);

/* Answers for the present step, then takes the reading into account for the next.
 * Returns 0, or -1 when a reading is not a finite number; the state is then left alone. */
int rr_step(rr_state *s, const rr_reading *r, rr_answer *out);

#endif
