# The model

Everything here is in [`model.json`](../model.json), and [`thermal.mjs`](../thermal.mjs) is the whole of the code.

## Readings to losses

Every ten seconds the model takes seven readings: ambient and coolant temperature, speed, and the direct and quadrature parts of current and voltage. From them it forms the terms that heat a motor.

| Term | Formula | Stands for |
|---|---|---|
| $i_s$, $u_s$ | $\sqrt{i_d^2+i_q^2}$, $\sqrt{u_d^2+u_q^2}$ | size of current and voltage |
| $i_s^2$ | $i_s^2 / 10^4$ | copper loss in the windings |
| $n$, $n^2$ | speed in 1000 rpm, squared | iron and air friction loss |
| $n\,i_s^2$ | their product | losses that need both |

With a constant that makes a vector $x_k$ of 13 numbers.

## Three thermal paths

Heat does not reach the magnets at once. Each of the 13 numbers passes through three first-order filters, with time constants $\tau$ of 2, 10 and 30 minutes:

$$s_{k+1} = a\,s_k + (1-a)\,x_k, \qquad a = e^{-\Delta t/\tau}, \qquad s_0 = 0$$

The weighted sum of the 39 filter states is the **forced response** $f_k$: the part of the rotor's temperature that the readings since the restart explain.

## The start nobody saw

If the rotor was $h$ degrees above the ambient temperature $T_a$ at the restart, the model puts it at

$$T_k = d_k\,(T_a + h) + f_k, \qquad d_k = e^{-k\,\Delta t/\tau_0}, \qquad \tau_0 = 20\ \text{min}$$

The start fades and the readings take over. After 14 minutes half of it is gone, after an hour 5% is left.

## The range

Starts between 3.9 °C below ambient and 84.0 °C above it are considered possible. The range covers all of them, and a calibration margin $m = 2.9$ °C on each side stands for the errors of the model itself, chosen for 90% coverage:

$$\big[\,d_k(T_a - 3.9) + f_k - m,\;\; d_k(T_a + 84.0) + f_k + m\,\big]$$

Its width is $87.8\,d_k + 5.9$ °C, whatever the motor does. That is why the page can say how long to wait for a given width before knowing the load.

## What it cannot say

- The filters are linear. Saturation, field weakening and a change of coolant flow are only covered as far as the training data had them.
- The start is taken relative to the ambient temperature of the first reading.
- The weights describe one motor of the Paderborn test bench.

## Reference

W. Kirchgässner, O. Wallscheid and J. Böcker, *Estimating Electric Motor Temperatures With Deep Residual Machine Learning*, IEEE Transactions on Power Electronics 36(7), 2021, describes the data and stronger models that keep their memory.
