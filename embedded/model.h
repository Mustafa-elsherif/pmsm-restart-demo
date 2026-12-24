/* Generated from model.json by tools/model_to_c.mjs. Do not edit. */
#ifndef RR_MODEL_H
#define RR_MODEL_H

#define RR_STEP_SECONDS 10
#define RR_PATHS 3
#define RR_INPUTS 13 /* ambient, coolant, i_d, i_q, u_d, u_q, i_s, u_s, i_s2, spd, spd2, spd_is2, 1 */

/* What each thermal path keeps from one step to the next. */
static const float RR_KEEP[RR_PATHS] = { 0.920044422f, 0.983471453f, 0.994459867f };

/* What is left of the unknown start after one step (20 min). */
#define RR_FADE 0.991701305f

/* The starts considered, in degrees above ambient, and the calibration margin. */
#define RR_LOW -3.87200022f
#define RR_HIGH 83.9541931f
#define RR_MARGIN 2.93256307f

static const float RR_COEF[RR_PATHS][RR_INPUTS] = {
    { /* 2 min */
      0.193255603f, -0.0397311151f, 0.0362697765f, -0.00356657384f, -0.000916242716f, -0.0243283957f, -0.00466610258f,
      0.00775350677f, -0.248896495f, 0.053008344f, 0.123188823f, 0.417311192f, -3.44930148f },
    { /* 10 min */
      0.410253525f, 0.210415289f, 0.0291143153f, -0.00636537466f, -0.0215077568f, -0.0646239743f, 0.0193993803f,
      0.0112131583f, 1.25406504f, 0.134142876f, 0.213243321f, 0.941793382f, 8.66928005f },
    { /* 30 min */
      0.00855062716f, 0.440762252f, 0.0577548221f, -0.0202095825f, -0.0261446442f, -0.00198293314f, 0.0272856764f,
      0.0248042531f, 2.41933012f, 0.777110755f, 0.477510333f, 0.966928661f, -2.26635313f },
};

#endif
