#include "rotor_restart.h"

#include <math.h>
#include <string.h>

void rr_restart(rr_state *s, float ambient) {
  memset(s, 0, sizeof *s);
  s->fade = 1.0f;
  s->ambient_at_restart = ambient;
}

int rr_step(rr_state *s, const rr_reading *r, rr_answer *out) {
  const float i2 = r->i_d * r->i_d + r->i_q * r->i_q;
  const float u2 = r->u_d * r->u_d + r->u_q * r->u_q;
  const float speed = r->motor_speed / 1000.0f;
  const float copper = i2 / 1e4f;
  const float x[RR_INPUTS] = {
      r->ambient, r->coolant, r->i_d,        r->i_q, r->u_d,         r->u_q,         sqrtf(i2),
      sqrtf(u2),  copper,     speed,         speed * speed,          speed * copper, 1.0f,
  };
  for (int j = 0; j < RR_INPUTS; j++)
    if (!isfinite(x[j])) return -1;

  float forced = 0.0f;
  for (int t = 0; t < RR_PATHS; t++) {
    const float keep = RR_KEEP[t];
    for (int j = 0; j < RR_INPUTS; j++) {
      float *p = &s->path[t][j];
      forced += *p * RR_COEF[t][j];
      *p = keep * *p + (1.0f - keep) * x[j];
    }
  }
  out->low = s->fade * (s->ambient_at_restart + RR_LOW) + forced - RR_MARGIN;
  out->high = s->fade * (s->ambient_at_restart + RR_HIGH) + forced + RR_MARGIN;
  out->estimate = 0.5f * (out->low + out->high);
  s->fade *= RR_FADE;
  return 0;
}
