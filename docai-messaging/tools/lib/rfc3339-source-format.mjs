const fullDate = /^(\d{4})-(\d{2})-(\d{2})$/u;
const dateTime = /^(\d{4})-(\d{2})-(\d{2})[Tt](\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(?:[Zz]|([+-])(\d{2}):(\d{2}))$/u;
const monthLengths = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function monthLength(year, month) {
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  return month === 2 && leap ? 29 : monthLengths[month - 1];
}

function validCalendarDate(year, month, day) {
  return day >= 1 && day <= monthLength(year, month);
}

export function validateFullDate(source) {
  const match = fullDate.exec(source);
  return match !== null && validCalendarDate(Number(match[1]), Number(match[2]), Number(match[3]));
}

function isLeapSensitiveMinute(year, month, day, hour, minute, offset) {
  const utc = new Date(0);
  utc.setUTCFullYear(year, month - 1, day);
  utc.setUTCHours(hour, minute - offset);
  return utc.getUTCHours() === 23 && utc.getUTCMinutes() === 59
    && utc.getUTCDate() === monthLength(utc.getUTCFullYear(), utc.getUTCMonth() + 1);
}

// A month-ending UTC minute needs external leap-second data for second 59 or 60.
export function validateDateTime(source) {
  const match = dateTime.exec(source);
  if (match === null) return false;
  const [, yearText, monthText, dayText, hourText, minuteText, secondText, offsetSign,
    offsetHourText = "00", offsetMinuteText = "00"] = match;
  const [year, month, day, hour, minute, second, offsetHour, offsetMinute] =
    [yearText, monthText, dayText, hourText, minuteText, secondText, offsetHourText, offsetMinuteText].map(Number);
  if (!validCalendarDate(year, month, day) || hour > 23 || minute > 59 || second > 60
    || offsetHour > 23 || offsetMinute > 59) return false;
  if (second < 59) return true;
  const offset = (offsetHour * 60 + offsetMinute) * (offsetSign === "-" ? -1 : 1);
  return isLeapSensitiveMinute(year, month, day, hour, minute, offset) ? null : second === 59;
}
