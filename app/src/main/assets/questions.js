// Math questions for grades 1-6. Each generator takes the stage number (questions get a
// little harder in later stages) and returns { q, a, choices, why }.
(function (root) {
  'use strict';

  const ri = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const pick = (arr) => arr[ri(0, arr.length - 1)];
  const gcd = (a, b) => (b ? gcd(b, a % b) : a);
  const clean = (n) => Number(n.toFixed(6));
  // Uses a real minus sign for negative numbers.
  const show = (n) => (typeof n === 'number' ? String(clean(n)).replace('-', '\u2212') : n);
  const frac = (n, d) => {
    const g = gcd(n, d);
    return d === g ? String(n / g) : n / g + '/' + d / g;
  };
  // Numeric value of an answer, so 1/2 and 2/4 are never both offered.
  const value = (s) => {
    const t = String(s).replace('\u2212', '-');
    const m = t.match(/^(-?\d+)\/(\d+)$/);
    if (m) return m[1] / m[2];
    return t !== '' && !isNaN(t) ? Number(t) : t;
  };
  const shuffle = (arr) => {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = ri(0, i);
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  };

  // Builds a question. `wrongs` are likely mistakes; near misses fill any gaps.
  function make(q, a, wrongs, why, opt) {
    opt = opt || {};
    const step = opt.step || 1;
    const answer = show(a);
    const seen = [value(answer)];
    const choices = [answer];
    const add = (w) => {
      if (choices.length >= 4) return;
      if (typeof w === 'number') {
        w = clean(w);
        if (w < 0 && !opt.neg) return;
      }
      const s = show(w);
      const v = value(s);
      if (seen.some((x) => x === v || Math.abs(x - v) < 1e-9)) return;
      seen.push(v);
      choices.push(s);
    };
    shuffle(wrongs.slice()).forEach(add);
    if (typeof a === 'number') {
      shuffle([-3, -2, -1, 1, 2, 3]).forEach((k) => add(a + k * step));
      for (let k = 4; choices.length < 4; k++) add(a + k * step);
    }
    return { q, a: answer, choices: shuffle(choices), why };
  }

  const grades = {
    1: [
      (s) => {
        const sum = ri(4, Math.min(20, 8 + s * 2)), a = ri(1, sum - 1), b = sum - a;
        return make(`${a} + ${b} = ?`, sum, [], `${a} + ${b} = ${sum}`);
      },
      (s) => {
        const a = ri(4, Math.min(20, 8 + s * 2)), b = ri(1, a - 1);
        return make(`${a} \u2212 ${b} = ?`, a - b, [], `${a} \u2212 ${b} = ${a - b}`);
      },
      (s) => {
        const c = ri(5, Math.min(20, 8 + s * 2)), a = ri(1, c - 1);
        return make(`${a} + ? = ${c}`, c - a, [], `${a} + ${c - a} = ${c}`);
      },
      () => {
        const set = new Set();
        while (set.size < 4) set.add(ri(1, 50));
        const n = [...set], m = Math.max(...n);
        return make('Which number is the biggest?', m, n.filter((x) => x !== m), `${m} is the biggest.`);
      },
      () => {
        const t = ri(1, 9), o = ri(1, 9), n = t * 10 + o;
        return make(`What number is ${t} ${t === 1 ? 'ten' : 'tens'} and ${o} ${o === 1 ? 'one' : 'ones'}?`, n,
          [o * 10 + t, t + o, t * 10], `${t * 10} + ${o} = ${n}`);
      },
      () => {
        const n = ri(5, 89);
        return make(`What is 10 more than ${n}?`, n + 10, [n + 1, n + 20, n + 9], `${n} + 10 = ${n + 10}`);
      },
      () => {
        const a = ri(2, 6), b = ri(1, 4);
        return make(`A bear sees ${a} seals. Then ${b} more swim up. How many seals are there now?`, a + b,
          [Math.abs(a - b)], `${a} + ${b} = ${a + b}`);
      }
    ],
    2: [
      (s) => {
        const a = ri(11, 25 + Math.min(s, 5) * 5), b = ri(3, 10 + Math.min(s, 5) * 4);
        return make(`${a} + ${b} = ?`, a + b, [a + b - 10, a + b + 10], `${a} + ${b} = ${a + b}`);
      },
      (s) => {
        const a = ri(20, 35 + Math.min(s, 5) * 8), b = ri(3, 10 + Math.min(s, 5) * 2);
        return make(`${a} \u2212 ${b} = ?`, a - b, [a - b + 10, a - b - 10], `${a} \u2212 ${b} = ${a - b}`);
      },
      () => {
        const k = pick([2, 5, 10, 100]), st = k * ri(1, 6);
        return make(`What comes next? ${st}, ${st + k}, ${st + 2 * k}, ?`, st + 3 * k,
          [st + 2 * k + 1, st + 4 * k], `Count by ${k}s: ${st + 2 * k} + ${k} = ${st + 3 * k}`);
      },
      () => {
        const e = ri(2, 20) * 2, odd = new Set();
        while (odd.size < 3) odd.add(ri(2, 20) * 2 + 1);
        return make('Which number is even?', e, [...odd], `${e} can be split into two equal groups of ${e / 2}.`);
      },
      () => {
        const d = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]).slice(0, 3), i = ri(0, 2);
        const v = [d[0] * 100, d[1] * 10, d[2]][i];
        return make(`What is the ${d[i]} worth in ${d.join('')}?`, v, [d[i], d[i] * 10, d[i] * 100, d[i] * 1000],
          `The ${d[i]} is in the ${['hundreds', 'tens', 'ones'][i]} place, so it is worth ${v}.`);
      },
      () => {
        const d = ri(1, 6), n = ri(1, 9), c = d * 10 + n;
        return make(`How many cents are ${d} ${d === 1 ? 'dime' : 'dimes'} and ${n} ${n === 1 ? 'penny' : 'pennies'}?`, c,
          [d + n, n * 10 + d, c + 10], `${d * 10} + ${n} = ${c} cents`);
      },
      () => {
        const a = ri(12, 30), b = ri(2, 10);
        return make(`${a} seals rest on the ice. ${b} dive in. How many are still on the ice?`, a - b,
          [a + b, a - b + 10], `${a} \u2212 ${b} = ${a - b}`);
      }
    ],
    3: [
      (s) => {
        const a = s < 3 ? pick([2, 3, 4, 5, 10]) : ri(2, 10), b = ri(2, 10);
        return make(`${a} \u00d7 ${b} = ?`, a * b, [a * (b + 1), a * (b - 1), (a + 1) * b, a + b], `${a} \u00d7 ${b} = ${a * b}`);
      },
      (s) => {
        const a = s < 3 ? pick([2, 3, 4, 5, 10]) : ri(2, 10), b = ri(2, 10);
        return make(`${a * b} \u00f7 ${a} = ?`, b, [a], `${a} \u00d7 ${b} = ${a * b}, so ${a * b} \u00f7 ${a} = ${b}`);
      },
      () => {
        const a = ri(2, 5), b = ri(2, 10);
        return make(`${a} bears each catch ${b} fish. How many fish is that?`, a * b, [a + b, a * b + a, a * b - a], `${a} \u00d7 ${b} = ${a * b}`);
      },
      () => {
        const p = 10;
        let n;
        do n = ri(11, 98); while (n % p === 0);
        const r = Math.floor(n / p + 0.5) * p;
        return make(`Round ${n} to the nearest ${p === 10 ? 'ten' : 'hundred'}.`, r, [r - p, r + p, r + 2 * p],
          `${n} is closest to ${r}${n % p === p / 2 ? ' (halfway rounds up)' : ''}.`, { step: p });
      },
      () => {
        const l = ri(3, 10), w = ri(2, 5);
        return make(`An ice raft is ${l} m long and ${w} m wide. What is its area in square meters?`, l * w,
          [2 * (l + w), l + w], `${l} \u00d7 ${w} = ${l * w}`);
      },
      () => {
        const l = ri(4, 10), w = ri(2, 5);
        return make(`A rectangle is ${l} cm long and ${w} cm wide. What is its perimeter in cm?`, 2 * (l + w),
          [l * w, l + w], `${l} + ${w} + ${l} + ${w} = ${2 * (l + w)}`);
      },
      () => {
        const n = ri(1, 2), d = shuffle([3, 4, 5, 6, 8, 10].filter((x) => n === 1 || x % 2)).slice(0, 4);
        const pool = n === 1 ? d : [3, 5, 7, 9];
        const m = Math.min(...pool);
        return make('Which fraction is the biggest?', `${n}/${m}`, pool.filter((x) => x !== m).map((x) => `${n}/${x}`),
          `Fewer equal parts means bigger parts, so ${n}/${m} is the biggest.`);
      },
      () => {
        const h = ri(1, 10), m = ri(1, 5) * 5, e = ri(4, 6) * 5;
        const p2 = (x) => String(x).padStart(2, '0');
        return make(`A swim starts at ${h}:${p2(m)} and ends at ${h}:${p2(m + e)}. How many minutes is it?`, e,
          [m + e, e + 5, e - 5, e + 10], `${m + e} \u2212 ${m} = ${e} minutes`);
      }
    ],
    4: [
      (s) => {
        const a = ri(11, 20 + Math.min(s, 5) * 8), b = ri(2, 5);
        return make(`${a} \u00d7 ${b} = ?`, a * b, [a * b + 10, a * b - 10, a * (b + 1)],
          `${a - (a % 10)} \u00d7 ${b} + ${a % 10} \u00d7 ${b} = ${a * b}`);
      },
      () => {
        const a = ri(120, 480), b = ri(105, 390);
        return make(`${a} + ${b} = ?`, a + b, [a + b - 10, a + b + 10, a + b - 100, a + b + 100], `${a} + ${b} = ${a + b}`);
      },
      () => {
        const d = ri(3, 5), k = ri(2, 9), r = ri(1, d - 1), n = d * k + r;
        return make(`What is the remainder of ${n} \u00f7 ${d}?`, r, [k, 0], `${d} \u00d7 ${k} = ${d * k}, and ${n} \u2212 ${d * k} = ${r}`);
      },
      () => {
        const d = pick([2, 3, 4, 5]), n = ri(1, d - 1), k = ri(2, 3);
        return make(`${n}/${d} = ?/${d * k}`, n * k, [n, n + k, d * k - d], `Multiply top and bottom by ${k}: ${n} \u00d7 ${k} = ${n * k}`);
      },
      () => {
        const d = pick([5, 7, 8, 9, 10, 12]), a = ri(1, d - 3), b = ri(1, d - a - 1), n = a + b;
        return make(`${a}/${d} + ${b}/${d} = ?`, `${n}/${d}`, [`${n}/${2 * d}`, `${n + 1}/${d}`, `${n + 2}/${d}`, `${n + 3}/${d}`],
          `Add the tops and keep the bottom: ${n}/${d}`);
      },
      () => {
        const a = ri(3, 9), b = ri(3, 10);
        return make(`${a * b} \u00f7 ${a} = ?`, b, [a], `${a} \u00d7 ${b} = ${a * b}, so ${a * b} \u00f7 ${a} = ${b}`);
      },
      () => {
        const [u, v, k] = pick([['meters', 'centimeters', 100], ['kilometers', 'meters', 1000], ['feet', 'inches', 12], ['hours', 'minutes', 60], ['kilograms', 'grams', 1000]]);
        const n = ri(2, 5);
        return make(`How many ${v} are in ${n} ${u}?`, n * k, [n * 10, n * k * 10, n * k + k, n + k],
          `${n} \u00d7 ${k} = ${n * k}`, { step: k });
      },
      () => {
        const g = ri(2, 5), e = ri(4, 10), l = ri(2, 7);
        return make(`${g} groups of ${e} seals are swimming. ${l} seals leave. How many are left?`, g * e - l,
          [g * e, g * e + l, g + e], `${g} \u00d7 ${e} = ${g * e}, then ${g * e} \u2212 ${l} = ${g * e - l}`);
      }
    ],
    5: [
      () => {
        const a = ri(11, 69), b = ri(11, 69), n = a + b;
        return make(`${a / 10} + ${b / 10} = ?`, n / 10, [(n + 10) / 10, (n - 10) / 10, n], `Line up the decimal points: ${n / 10}`, { step: 0.1 });
      },
      () => {
        const n = ri(101, 999), p = 10;
        return make(`${n / 100} \u00d7 ${p} = ?`, (n * p) / 100, [n / 1000, n * 10, n / 100, (n * p) / 1000],
          `Each \u00d7 10 moves every digit one place left: ${show((n * p) / 100)}`);
      },
      () => {
        // One bottom number goes into the other, so only one fraction changes.
        const [b, k] = pick([[2, 2], [2, 3], [2, 4], [3, 2], [4, 2], [5, 2]]), d = b * k, c = ri(1, d - k), n = k + c;
        return make(`1/${b} + ${c}/${d} = ?`, frac(n, d), [frac(1 + c, b + d), frac(n + 1, d), frac(n + 2, d), frac(n + 3, d), frac(n + 4, d)],
          `1/${b} is the same as ${k}/${d}, and ${k}/${d} + ${c}/${d} = ${n}/${d}${frac(n, d) !== `${n}/${d}` ? ' = ' + frac(n, d) : ''}`);
      },
      () => {
        const a = ri(12, 60), b = ri(3, 9);
        return make(`${a} \u00d7 ${b} = ?`, a * b, [a * b + 10, a * b - 10, a * (b + 1)], `${a - (a % 10)} \u00d7 ${b} + ${a % 10} \u00d7 ${b} = ${a * b}`);
      },
      () => {
        const l = ri(2, 5), w = ri(2, 5), h = ri(2, 4);
        return make(`A block of ice is ${l} m by ${w} m by ${h} m. What is its volume in cubic meters?`, l * w * h,
          [l + w + h, l * w + h, l * w], `${l} \u00d7 ${w} \u00d7 ${h} = ${l * w * h}`);
      },
      () => {
        const d = pick([2, 3, 4, 5, 10]), k = ri(2, 10);
        return make(`What is 1/${d} of ${d * k}?`, k, [d, d * k - d], `${d * k} \u00f7 ${d} = ${k}`);
      },
      () => {
        const n = ri(2, 9), e = ri(6, 12), l = ri(10, 40);
        return make(`One boat holds ${e} people. ${n} boats are full and ${l} people wait on shore. How many people is that?`, n * e + l,
          [n * e, n + e + l, n * e + l + 10], `${n} \u00d7 ${e} = ${n * e}, then ${n * e} + ${l} = ${n * e + l}`);
      },
      () => {
        const d = ri(3, 9), k = ri(11, 25);
        return make(`${d * k} \u00f7 ${d} = ?`, k, [k + 10, k - 10], `${d} \u00d7 ${k} = ${d * k}`);
      }
    ],
    6: [
      () => {
        const p = pick([10, 25, 50]), n = ri(1, 10) * 20;
        const a = (p * n) / 100;
        return make(`What is ${p}% of ${n}?`, a, [a * 10, a / 10, n - p, n - a], `${p}% is ${{ 10: '1/10', 25: '1/4', 50: '1/2' }[p]}, and ${n} \u00f7 ${100 / p} = ${show(a)}`, { step: 5 });
      },
      () => {
        const r = ri(2, 10), t = ri(2, 4), u = ri(5, 8);
        return make(`A bear swims ${r * t} km in ${t} hours. At that speed, how far does it swim in ${u} hours?`, r * u,
          [r * t + u, r * t + u - t, r * t * u], `${r * t} \u00f7 ${t} = ${r} km each hour, and ${r} \u00d7 ${u} = ${r * u} km`);
      },
      () => {
        const m = ri(4, 12), d = ri(1, 3), n = shuffle([m - d, m, m + d]);
        return make(`What is the average of ${n.join(', ')}?`, m, [m * 3, m + d], `The sum is ${m * 3}, and ${m * 3} \u00f7 3 = ${m}`);
      },
      () => {
        const a = ri(11, 25), b = ri(11, 15);
        return make(`${a} \u00d7 ${b} = ?`, a * b, [a * b + 10, a * b - a, a * b + b], `${a} \u00d7 10 + ${a} \u00d7 ${b - 10} = ${a * b}`);
      },
      () => {
        const a = ri(105, 899), b = ri(11, 99); // hundredths and tenths
        const n = a + b * 10;
        return make(`${a / 100} + ${b / 10} = ?`, n / 100, [(a + b) / 100, (n + 10) / 100, (n - 100) / 100],
          `Line up the decimal points: ${n / 100}`, { step: 0.1 });
      },
      () => {
        const [b, d] = pick([[2, 3], [2, 5], [3, 4], [3, 5], [2, 4], [3, 6], [2, 8]]);
        const a = ri(1, b - 1), c = ri(1, d - 1), n = a * d + c * b, m = b * d;
        return make(`${a}/${b} + ${c}/${d} = ?`, frac(n, m), [frac(a + c, b + d), frac(n + 1, m), frac(n + 2, m), frac(n + 3, m), frac(n + 4, m)],
          `${a * d}/${m} + ${c * b}/${m} = ${n}/${m}${frac(n, m) !== `${n}/${m}` ? ' = ' + frac(n, m) : ''}`);
      },
      () => {
        const a = ri(2, 12), b = ri(2, 9), c = ri(2, 9);
        return make(`${a} + ${b} \u00d7 ${c} = ?`, a + b * c, [(a + b) * c, a * b + c, a + b + c],
          `Multiply first: ${b} \u00d7 ${c} = ${b * c}, then ${a} + ${b * c} = ${a + b * c}`);
      },
      () => {
        const d = pick([3, 4, 5, 6, 8]), n = ri(2, d - 1), k = ri(2, 9), t = d * k;
        return make(`What is ${n}/${d} of ${t}?`, n * k, [k, t - n * k, t - n], `${t} \u00f7 ${d} = ${k}, then ${k} \u00d7 ${n} = ${n * k}`);
      }
    ]
  };

  let last = null;
  function next(grade, stage) {
    // Never the same kind of question twice in a row.
    const gen = pick(grades[grade].filter((g) => g !== last));
    last = gen;
    return gen(stage);
  }

  root.Questions = { next, grades, value };
})(window);
