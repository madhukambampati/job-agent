const format = (year, month, day) => String(year).padStart(4,'0') + '-' + String(month + 1).padStart(2,'0') + '-' + String(day).padStart(2,'0');

export function getCalendarMonth(year, month) {
  const first = new Date(Date.UTC(year, month, 1));
  const yearValue = first.getUTCFullYear();
  const monthValue = first.getUTCMonth();
  const offset = (first.getUTCDay() + 6) % 7;
  const count = new Date(Date.UTC(yearValue, monthValue + 1, 0)).getUTCDate();
  return {
    heading: new Intl.DateTimeFormat(undefined, { month:'long', year:'numeric', timeZone:'UTC' }).format(first),
    days: Array.from({ length:Math.ceil((offset + count) / 7) * 7 }, (_, index) => {
      const day = index + 1 - offset;
      return day > 0 && day <= count ? { day, date:format(yearValue,monthValue,day) } : null;
    }),
  };
}

export function localDateKey(date = new Date()) {
  return format(date.getFullYear(), date.getMonth(), date.getDate());
}
