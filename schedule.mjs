export const dayKey = (d = new Date()) =>
  [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
export const dateOf = (k) => new Date(k + "T12:00:00");
export const add = (k, n) => {
  let d = dateOf(k);
  d.setDate(d.getDate() + n);
  return dayKey(d);
};
export function status(p) {
  return !p?.attempts ? 0 : p.independent ? 2 : 1;
}
export function measured(q, data, review = false) {
  const typical = review
    ? Math.max(3, Math.round(q.minutes * 0.46))
    : q.minutes;
  const samples = data.history
    .flatMap((h) => h.results)
    .filter(
      (r) =>
        r.seconds >= 45 &&
        r.complete !== false &&
        r.review === review &&
        (r.id === q.id || r.group === q.group),
    );
  if (!samples.length) return typical;
  const vals = samples.slice(-8).map((r) => r.seconds / 60);
  return Math.max(
    2,
    Math.round(
      (typical * 2 + vals.reduce((a, b) => a + b, 0)) / (2 + vals.length),
    ),
  );
}
export function dayMinutes(data, k) {
  const s = data.settings;
  return (
    s.overrides[k] ?? (s.days.includes(dateOf(k).getDay()) ? s.minutes : 0)
  );
}
export function used(data, k) {
  return Math.round(
    data.history
      .filter((h) => h.date === k)
      .reduce((a, h) => a + h.seconds, 0) / 60,
  );
}
export function schedule(data, qs, today = dayKey()) {
  const s = data.settings,
    end = s.exam ? (s.exam > today ? add(s.exam, -1) : s.exam) : add(today, 20);
  let days = [];
  const groups = s.priorities || [],
    pool = qs.map((q) => ({ q, p: { ...data.progress[q.id] } }));
  const last = (() => {
    let k = end;
    while (k >= today && !dayMinutes(data, k)) k = add(k, -1);
    return k;
  })();
  for (let k = today; k <= end; k = add(k, 1)) {
    const budget = Math.max(0, dayMinutes(data, k) - used(data, k));
    let left = budget,
      items = [];
    const ticket = k === last && left >= 6 ? Math.min(left, 15) : 0;
    left -= ticket;
    const rank = (o) =>
      o.p.attempts
        ? o.p.gaps?.length
          ? 0
          : 1
        : groups.includes(o.q.group)
          ? 2
          : 3;
    const candidates = pool
      .filter((o) => !o.p.attempts || o.p.due <= k)
      .sort(
        (a, b) =>
          rank(a) - rank(b) ||
          (a.p.due || "").localeCompare(b.p.due || "") ||
          a.q.id - b.q.id,
      );
    for (const o of candidates) {
      if (left <= 0) break;
      const review = !!o.p.attempts,
        est = measured(o.q, data, review),
        isGap = !!o.p.gaps?.length;
      if (est > left) {
        if (review && !items.length) {
          items.push({
            id: o.q.id,
            min: left,
            review: true,
            partial: true,
            reason: isGap
              ? "Короткая проверка пропущенного тезиса"
              : "Короткое повторение по сроку",
          });
          o.p.due = add(k, 1);
          left = 0;
        }
        continue;
      }
      items.push({
        id: o.q.id,
        min: est,
        review,
        reason: review
          ? isGap
            ? "Проверить пропущенный тезис"
            : o.p.due < k
              ? "Просроченное повторение"
              : "Наступил срок повторения"
          : groups.includes(o.q.group)
            ? "Приоритетная тема"
            : "Следующий вопрос по программе",
      });
      left -= est;
      o.p = {
        attempts: (o.p.attempts || 0) + 1,
        due: add(k, review ? 7 : 3),
        gaps: [],
      };
    }
    if (!items.length && left > 0 && candidates.length) {
      const o = candidates[0];
      items.push({
        id: o.q.id,
        min: left,
        review: !!o.p.attempts,
        partial: true,
        reason: "В доступное время помещается один тезис",
      });
      left = 0;
    }
    if (ticket)
      items.push({
        mock: true,
        min: ticket,
        reason: "Итоговая устная репетиция",
      });
    days.push({ k, budget, items });
  }
  return days;
}
