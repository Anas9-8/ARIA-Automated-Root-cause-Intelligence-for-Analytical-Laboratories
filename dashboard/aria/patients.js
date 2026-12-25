// The patient average, translated line by line from ARIA's src/qc/patient_mean.py.
export function movingAverage(values, plan) {
  const accepted = [];
  return values.map((value) => {
    if (value >= plan.low && value <= plan.high) accepted.push(value);
    const recent = accepted.slice(-plan.window);
    return recent.length === plan.window ? recent.reduce((a, b) => a + b, 0) / plan.window : null;
  });
}

/** Position of the first patient at which the average leaves the allowed range, or -1. */
export const firstAlarm = (averages, plan) => averages.findIndex((a) => a !== null && Math.abs(a - plan.target) > plan.limit);

/** The same day with an analyser that reads wrong by `shift` from patient `start` on. */
export const withError = (values, start, shift) => values.map((v, i) => (i < start ? v : Math.round((v + shift) * 10) / 10));
