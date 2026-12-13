import { reminderKind } from "./reminders";
import { DateTime } from "luxon";
import { en } from "chrono-node";
import type { Locale } from "./base";

export type Deadline = {
  source: "original" | "update" | "reply";
  quote: string;
  raw: string;
  time: number | null;
};
export type Timing = {
  dates: Deadline[];
  earliest: number | null;
  difference: number;
  uncertain: boolean;
};

const zones: Record<string, number> = {
  UTC: 0,
  GMT: 0,
  Z: 0,
  KST: 540,
  JST: 540,
  CET: 60,
  CEST: 120,
  PDT: -420,
  PST: -480,
  EST: -300,
  EDT: -240,
  BST: 60,
  SGT: 480,
};
const month =
  "(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\\.?";
const datePattern = new RegExp(
  "(?:\\d{4}[.\\-/]\\s*\\d{1,2}[.\\-/]\\s*\\d{1,2}\\.?|\\d{4}년\\s*\\d{1,2}월\\s*\\d{1,2}일|" +
    month +
    "\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s*\\d{4})?|\\d{1,2}\\s+" +
    month +
    "(?:,?\\s*\\d{4})?)" +
    "(?:\\s*\\([^)]{1,3}\\))?(?:(?:\\s*,?\\s*(?:at\\s*|T(?=\\d))?)" +
    "(오전|오후)?\\s*(\\d{1,2})(?:(?::|시\\s*)(\\d{2})분?|시|(?=\\s*[ap]\\.?m\\.?\\b))(?::(\\d{2}))?" +
    "(?:\\s*([ap]\\.?m\\.?)\\b)?(?:\\s*\\(?(UTC[+-]\\d{1,2}(?::?\\d{2})?|GMT[+-]\\d{1,2}(?::?\\d{2})?|[+-]\\d{2}:?\\d{2}|UTC|GMT|KST|JST|CEST|CET|EDT|EST|PST|PDT|BST|SGT|Z|한국\\s*시간)\\)?)?)?",
  "giu",
);
const due =
  /\b(?:deadline|due|submit|submission|handover|upload|by|deliver\w*|cutoff|cut.off|no later than|before|closes?|extension|moved? (?:it )?to|changed? (?:it )?to|rescheduled? (?:for|to)|new delivery time|end date)\b|마감|기한|납기|제출|까지|납품|종료|접수|연장|일정/i;

// An incomplete revision must not silently reactivate an older, precise date.
const partialTime =
  /\b(?:today|tomorrow|tonight|next (?:week|month)|(?:mon|tues|wednes|thurs|fri|satur|sun)day|noon|midnight|eod|tbd|earlier|later|brought forward|pushed back|a day|in \d+ (?:days?|hours?))\b|\b\d{1,2}(?::\d{2}|\s*[ap]\.?m\.?\b)|오늘|내일|모레|하루|다음\s*주|[월화수목금토일]요일|미정|당겨|앞당|미뤄|연기|\d{1,2}\s*(?:월|일|시|분)/i;
const movedTime =
  /\b(?:deadline|due date|delivery date|cutoff)\b.*\b(?:moved|changed|extended|rescheduled|postponed)\b|(?:마감|납기|기한|일정).*(?:변경|연장|조정)/i;
const unresolvedTime =
  /\b(?:deadline|due date|delivery date|cutoff)\b.*\b(?:tbc|tba|pending|undecided|unconfirmed|to be (?:confirmed|decided|determined|announced)|not (?:set|confirmed))\b|(?:마감|납기|기한|일정|납품일).*(?:추후|미확정|확정\s*전|확정되지|아직\s*안|다시\s*(?:알려|공지|정하)|별도\s*(?:안내|공지))|(?:추후|다시)\s*(?:확정할|정할)\s*(?:마감|납기|기한|일정)/i;
const steadyTime =
  /\b(?:unchanged|no changes?|has not changed|hasn't changed)\b|그대로|변경\s*없/i;

function offsetMinutes(label: string) {
  if (/한국/.test(label)) return 540;
  const numeric = /^(?:UTC|GMT)?([+-])(\d{1,2})(?::?(\d{2}))?$/i.exec(label);
  if (!numeric) return zones[label.toUpperCase()];
  const hours = Number(numeric[2]);
  const minutes = Number(numeric[3] ?? 0);
  if (hours > 14 || minutes > 59 || (hours === 14 && minutes)) return undefined;
  return (numeric[1] === "-" ? -1 : 1) * (hours * 60 + minutes);
}

function toTime(match: RegExpMatchArray, quote: string): number | null {
  const [raw, period, hour, minutes, seconds, meridian, tz] = match;
  // Only a zone attached to this date (including a leading "한국 시간") counts.
  const prefix = quote.slice(0, match.index);
  const zone =
    tz ||
    prefix
      .match(
        /(?:\b(?:KST|JST|CET|CEST|UTC|GMT|EST|EDT|PST|PDT|BST|SGT)|한국\s*시간)\s*[:(]?\s*$/i,
      )?.[0]
      .replace(/[\s:(]+$/, "");
  if (hour === undefined || !zone) return null;
  const offset = offsetMinutes(zone);
  if (offset === undefined) return null;
  const numeric = /^(\d{4})[년./-]\s*(\d{1,2})[월./-]\s*(\d{1,2})/.exec(raw);
  const parsed = numeric ? undefined : en.parse(raw)[0]?.start;
  if (!numeric && (!parsed || !parsed.isCertain("year"))) return null;
  const ymd = numeric
    ? numeric.slice(1).map(Number)
    : [parsed!.get("year"), parsed!.get("month"), parsed!.get("day")];
  let h = Number(hour);
  if (period || meridian) {
    if (h < 1 || h > 12) return null;
    h = (h % 12) + (period === "오후" || /^p/i.test(meridian ?? "") ? 12 : 0);
  }
  if (h > 23) return null;
  // Validate the wall clock before applying its explicit offset.
  const date = DateTime.utc(
    ymd[0]!,
    ymd[1]!,
    ymd[2]!,
    h,
    Number(minutes ?? 0),
    Number(seconds ?? 0),
  );
  return date.isValid ? date.toMillis() - offset * 60000 : null;
}

export function findTiming(original: string, update: string): Timing {
  const dates: Deadline[] = [];
  for (const source of ["original", "update"] as const) {
    const text = source === "original" ? original : update;
    for (const quote of text
      .split(/[\n;]+|(?<=[!?。])\s*|(?<=\.)\s+(?=\D)/i)
      .map((s) => s.trim())
      .filter(Boolean)) {
      const matches = [...quote.matchAll(datePattern)];
      // Keep independent delivery commitments even if a notification is
      // requested in the same message.
      const relativeAlert =
        reminderKind(quote) &&
        !movedTime.test(quote) &&
        !unresolvedTime.test(quote) &&
        !/\b(?:due (?:on|by|tomorrow)|deadline (?:is|on|for)|deliver(?:y)? (?:by|on)|submit by|by (?:next|tomorrow|friday))\b|(?:마감|납기|기한)(?:은|이|일은|일이)|까지/i.test(
          quote,
        );
      if (relativeAlert && !matches.length) continue;
      if (
        !due.test(quote) &&
        !matches.some((m) => m[0].length >= quote.length * 0.8)
      )
        continue;
      for (const m of matches)
        dates.push({ source, quote, raw: m[0], time: toTime(m, quote) });
      const remainder = quote.replace(datePattern, " ");
      if (
        !steadyTime.test(remainder) &&
        (partialTime.test(remainder) ||
          unresolvedTime.test(remainder) ||
          (!matches.length && movedTime.test(quote)))
      ) {
        dates.push({ source, quote, raw: quote, time: null });
      }
    }
  }
  const times = dates.map((d) => d.time).filter((t) => t !== null);
  const uncertain = !dates.length || dates.some((d) => d.time === null);
  const earliest = !uncertain && times.length ? Math.min(...times) : null;
  const difference = times.length ? Math.max(...times) - Math.min(...times) : 0;
  return { dates, earliest, difference, uncertain };
}

export function kst(time: number, locale: Locale) {
  const date = DateTime.fromMillis(time, { zone: "Asia/Seoul" }).setLocale(
    locale,
  );
  return date.toFormat(
    locale === "ko" ? "yyyy.MM.dd HH:mm 'KST'" : "MMM d, yyyy · HH:mm 'KST'",
  );
}

export function timeGap(ms: number, locale: Locale) {
  const total = Math.floor(ms / 60000);
  const units = [
    Math.floor(total / 1440),
    Math.floor(total / 60) % 24,
    total % 60,
  ];
  const labels = locale === "ko" ? ["일", "시간", "분"] : ["d", "h", "m"];
  if (ms && total === 0) return locale === "ko" ? "1분 미만" : "<1m";
  return units
    .map((v, i) => (v ? v + labels[i] : ""))
    .filter(Boolean)
    .join(" ");
}

// Calendar clients expect escaped text, CRLF, UTC instants and lines of at most 75 octets.
function fold(line: string) {
  let result = "";
  let count = 0;
  const encoder = new TextEncoder();
  for (const ch of line) {
    const size = encoder.encode(ch).length;
    if (size + count > 75) {
      result += "\r\n ";
      count = 1;
    }
    count += size;
    result += ch;
  }
  return result;
}
const escapeText = (s: string) =>
  s
    .replace(/\\/g, "\\\\")
    .replace(/\r\n?|\n/g, "\\n")
    .replace(/[,;]/g, "\\$&");
const toUTC = (t: number) =>
  new Date(t)
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}Z/, "Z");

export function calendar(timing: Timing, locale: Locale) {
  if (timing.earliest === null)
    throw new Error("A specific date, time and zone are required");
  const en = locale === "en";
  const label = en ? "Confirm delivery deadline" : "마감 확인";
  const lines = timing.dates.map(
    (d) =>
      (d.source === "original"
        ? en
          ? "Brief"
          : "의뢰서"
        : d.source === "reply"
          ? en
            ? "Client reply"
            : "고객 답변"
          : en
            ? "Update"
            : "추가 요청") +
      " — " +
      d.raw,
  );
  const description = lines.join("\n");
  let id = 0;
  for (const ch of description)
    id = (Math.imul(31, id) + ch.charCodeAt(0)) >>> 0;
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//One Small Update//Delivery Review//EN",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    "UID:" + timing.earliest + "-" + id + "@onesmallupdate.local",
    "DTSTAMP:" + toUTC(Date.now()),
    "DTSTART:" + toUTC(timing.earliest),
    "DURATION:PT15M",
    "SUMMARY:" + label,
    "DESCRIPTION:" + escapeText(description),
    "BEGIN:VALARM",
    "TRIGGER:-PT1H",
    "ACTION:DISPLAY",
    "DESCRIPTION:" + label,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ]
    .map(fold)
    .join("\r\n");
}
