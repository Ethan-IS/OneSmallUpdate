import type { Project } from "./base";
import { findTiming, type Timing } from "./deadline";
import { inspectFiles, mentionsForm, withoutFormIDs } from "./documents";
import type { Change, Review } from "./review";
import type { Decision, FollowUp, Resolution } from "./estimate";

const wait =
  /\b(?:defer|delay|postpone|skip|drop|cancel|hold|reject|decline|later|exclude|park|omit|leave out|not now|no need|do not proceed|don't proceed|not approved|next (?:time|phase|release))\b|보류|빼[주줘고]|제외|나중|다음에|다음\s*번|취소|하지\s*마|필요\s*없|미뤄|승인하지/i;
// In Korean an approval noun alone can just be the subject of a question.
const go =
  /\b(?:approve(?:d)?|proceed|go ahead|go for|keep|green light|confirm(?:ed)?|accept(?:ed)?|sounds good|yes|do it|please do|move forward)\b|(?:^|[\s,])(?:승인|진행|확정|동의)\s*(?:해\s*(?:주세요|줘요?|주시면\s*됩니다)|합니다|하겠습니다|할게요|하고|하되|하죠|합시다|하세요|부탁(?:해요|드립니다)?|완료|됐습니다|되었습니다|입니다)?[\s,.!]*$/i;
const unclear =
  /\?|？|\b(?:if|unless|perhaps|maybe|whether|pending|budget|as long as|provided|subject to|waiting|might|could|but|except|only if|not yet|don't|don’t|cannot|can't|won't|not|never|can we|consider)\b|예산|검토|아직|고민|조건|(?:하|되|좋으|있으|없으|라|다|으)면|않|아니|말고|아닙|거절|마세요|금지|불가|안\s*돼/i;
const general = /\b(?:all|everything)\b|전부|모두|전체/i;
const pair = /\bboth\b|둘\s*다|두\s*(?:개|건|가지|항목)\s*(?:다|모두)/i;
const refusal =
  /(?:진행|승인|확정|동의|추가|작업)(?:은|을)?\s*(?:안\s*(?:합|하|해|할|함)|하지\s*(?:마|않))|안\s*(?:진행|승인|추가|동의)/g;
const prerequisite =
  /\b(?:awaiting|once|until|unless|after|before|contingent|requires? approval|needs? approval|needs? sign.off)\b|(?:승인|결재|허가|확정|동의|허락)(?:이|가|을|를|은|는)?\s*(?:대기|요청|필요|예정|미정|보류|전|후|나야|나면|완료\s*(?:후|전)|받|되기|돼야|되어야)|대기\s*중|진행\s*(?:여부|가능|예정|하려면|할\s*수|해도\s*될)|(?:야|후에?)\s*진행|미승인|미확정|미결재/i;
const needsClarification = (line: string) =>
  unclear.test(line) || prerequisite.test(line);

export function replyLines(text: string) {
  return (
    text
      .split(/\n+|[;•]+|(?<=[!?。])\s*|(?<=\.)\s+(?!\d)/i)
      // A condition before a comma governs the entire decision.
      .flatMap((sentence) =>
        needsClarification(sentence)
          ? [sentence]
          : sentence.split(
              /(?<=(?:진행|보류)하(?:고|되))\s+(?!나머지)|,\s+(?=(?:and )?(?:go ahead|skip|postpone|defer|approve|hold|keep|drop|cancel|please|진행|보류))|,\s*(?=[가-힣A-Za-z0-9]+\s*(?:은|는|을|를)\s)/i,
            ),
      )
      .map((s) => s.trim())
      .filter(Boolean)
  );
}
function action(line: string): Decision {
  // A negated verb is not a positive signal. Keep conditional refusals open.
  line = line.replace(refusal, "보류");
  if (needsClarification(line)) return "pending";
  const negative = wait.test(line);
  const positive = go.test(line);
  if (negative) return positive ? "pending" : "defer";
  return positive ? "keep" : "pending";
}
function tokens(title: string) {
  return [
    ...new Set(
      (title.toLowerCase().match(/[a-z0-9]+|[가-힣]+/g) ?? [])
        .map((t) =>
          t.replace(/(?:으로|에는|에서|은|는|이|가|을|를|도|만)$/, ""),
        )
        .filter(
          (t) =>
            t.length > 1 &&
            !/^(?:add|an|the|to|and|can|for|from|with|please|we|our|this|that|you|your|would|like|update|new|support|feature|include|need|implement|change|create|추가|부탁|구현|지원|기능|주세요|해주세요|가능할까요)$/.test(
              t,
            ),
        ),
    ),
  ];
}
function names(line: string, terms: string[]) {
  const words = tokens(line);
  const raw = line.toLowerCase();
  return terms.some(
    (term) =>
      words.includes(term) || (/[가-힣]/.test(term) && raw.includes(term)),
  );
}

export function suggestReply(items: Change[], text: string): FollowUp {
  const lines = replyLines(text);
  const keys = items.map((item) => tokens(item.title));
  const exclusive = keys.map((terms, index) =>
    terms.filter(
      (t) => !keys.some((other, j) => j !== index && other.includes(t)),
    ),
  );
  const decisions = new Map<string, Resolution>();
  for (const item of items)
    decisions.set(item.quote, { decision: "pending", evidence: "" });
  for (const line of lines) {
    if (
      mentionsForm(line) ||
      findTiming("", line).dates.length ||
      /deadline|due date|마감|납기/i.test(line)
    )
      continue;
    const split =
      /\b(?:defer|hold|skip|postpone|drop)\s+(?:the )?(?:rest|others|everything else)\b|나머지(?:는|를)?\s*(?:보류|다음|제외)/i.exec(
        line,
      );
    const subject = split ? line.slice(0, split.index) : line;
    let matches = items.filter((_, i) => names(subject, exclusive[i]));
    if (split && !needsClarification(line)) {
      const positive = action(subject) === "keep" && matches.length === 1;
      if (
        positive ||
        (!subject.trim() &&
          [...decisions.values()].some((d) => d.decision === "keep"))
      ) {
        for (const item of items) {
          if (!matches.includes(item) && !decisions.get(item.quote)?.evidence)
            decisions.set(item.quote, { decision: "defer", evidence: line });
        }
        if (!positive) continue;
      }
    }
    // Resolve a pair only against two explicitly named or two available items.
    const both = pair.test(line);
    const group = general.test(line) || both;
    if (
      !matches.length &&
      ((items.length === 1 &&
        /^(?:yes|approved|go ahead|proceed|skip|보류|승인|진행)[.! ]*$/i.test(
          line,
        )) ||
        group)
    )
      matches = items;
    const wrongCount = both && matches.length !== 2;
    const outcome =
      wrongCount || (split && needsClarification(line))
        ? "pending"
        : action(subject);
    const mixed = matches.length > 1 && !group;
    for (const item of matches) {
      const prev = decisions.get(item.quote)!;
      const decision =
        mixed || (prev.evidence && prev.decision !== outcome)
          ? "pending"
          : outcome;
      decisions.set(item.quote, {
        decision,
        evidence: [prev.evidence, line].filter(Boolean).join("\n"),
      });
    }
  }
  const timing = replyTiming(text);
  return {
    text,
    decisions,
    useDeadline: timing.dates.length > 0,
    useForms: mentionsForm(text),
  };
}

export function replyTiming(text: string): Timing {
  const timing = findTiming("", text);
  const dates = timing.dates.map((d) => ({ ...d, source: "reply" as const }));
  if (
    timing.difference ||
    dates.some((d) => unclear.test(d.quote) || wait.test(d.quote))
  ) {
    return { ...timing, dates, uncertain: true, earliest: null };
  }
  return { ...timing, dates };
}

export function replyHistory(latest?: FollowUp) {
  const history: FollowUp[] = [];
  for (let p = latest; p; p = p.previous) history.push(p);
  return history.reverse();
}

// Only inherit decisions for narrowly scoped logistics updates. Stripping
// recognized references first prevents a second instruction on the same line
// ("Hold CSV, deadline ...") from re-authorizing the old price.
function logisticsOnly(text: string) {
  let found = false;
  for (const line of replyLines(text)) {
    if (/^(?:thanks|thank you|감사합니다)[.!]*$/i.test(line)) continue;
    const timing = replyTiming(line);
    if (!timing.dates.length && !mentionsForm(line)) return false;
    let rest = withoutFormIDs(line);
    for (const date of timing.dates) {
      // A partial date may use the entire line as its raw evidence.
      if (date.time !== null) rest = rest.replace(date.raw, " ");
    }
    rest = rest
      .replace(
        /\b(?:a|an|our|the|new|only|final|deadline|due|delivery|date|time|is|at|to|has|been|moved|changed|now|on|by|for|please|use|submit|form|pdf|version|instead|of|replace|with|and)\b/gi,
        " ",
      )
      .replace(
        /(?:최종|변경된|새로운|새|마감일?|기한|납기일?|시간|양식|제출|서식|버전|문서|사용|해\s*주세요|써\s*주세요|으로|로|입니다|합니다|변경|대신|은|는|을|를|이|가|만|와|과)/g,
        " ",
      )
      .replace(/[\s.,:!-]/g, "");
    if (rest) return false;
    found = true;
  }
  return found;
}

export function mergeReply(
  previous: FollowUp | undefined,
  next: FollowUp,
): FollowUp {
  if (!previous) return next;
  if (previous.text.trim() === next.text.trim()) return previous;
  const decisions = new Map(next.decisions);
  if (logisticsOnly(next.text)) {
    for (const [key, row] of decisions) {
      const old = previous.decisions.get(key);
      if (old && !row.evidence && old.decision !== "pending")
        decisions.set(key, { ...old, carried: true });
    }
  }
  return { ...next, previous, decisions };
}

export function applyReply(
  review: Review,
  project: Project,
  reply?: FollowUp,
): Review {
  if (!reply) return review;
  const history = replyHistory(reply);
  const forms = history.filter((r) => r.useForms).map((r) => r.text);
  let timing = review.timing;
  for (const entry of history) {
    if (!entry.useDeadline) continue;
    const latest = replyTiming(entry.text);
    if (latest.dates.length) timing = latest;
  }
  return {
    ...review,
    timing,
    files: forms.length
      ? inspectFiles(project.original, project.update, project.files, forms)
      : review.files,
  };
}

export function unlinkedLines(reply: FollowUp) {
  const linked = new Set(
    [...reply.decisions.values()].flatMap((d) => d.evidence.split("\n")),
  );
  return replyLines(reply.text).filter(
    (line) =>
      !linked.has(line) &&
      !mentionsForm(line) &&
      !findTiming("", line).dates.length,
  );
}

// Only reuse an encoder the user already ran. Similarity can show a likely
// reference, never authorize work or supply new prices.
export async function reviewResponse(
  items: Change[],
  text: string,
  engine: Review["engine"],
  signal: AbortSignal,
) {
  const result = suggestReply(items, text);
  if (
    !items.length ||
    (engine !== "mini" && engine !== "multi") ||
    (engine === "mini" && /[가-힣]/.test(text))
  )
    return result;
  const pending = unlinkedLines(result)
    .filter(
      (line) =>
        line.length >= 6 &&
        (wait.test(line) || go.test(line) || unclear.test(line)),
    )
    .slice(0, 24);
  if (!pending.length) return result;
  try {
    const { vectorsFor } = await import("./localModel");
    const vectors = await vectorsFor(
      [...items.map((i) => i.title), ...pending],
      engine === "mini" ? "en" : "multi",
      signal,
    );
    for (const [index, line] of pending.entries()) {
      const vector = vectors[items.length + index];
      const ranks = items
        .map((item, i) => ({
          item,
          score: vectors[i].reduce((sum, v, k) => sum + v * vector[k], 0),
        }))
        .sort((a, b) => b.score - a.score);
      const best = ranks[0];
      if (best.score < 0.32 || (ranks[1] && best.score - ranks[1].score < 0.09))
        continue;
      const old = result.decisions.get(best.item.quote)!;
      // A later possible contradiction also needs a person to resolve it.
      result.decisions.set(best.item.quote, {
        decision: "pending",
        evidence: [old.evidence, line].filter(Boolean).join("\n"),
        semantic: true,
      });
    }
  } catch {
    signal.throwIfAborted();
    // Keep unmatched lines visible when the local model is unavailable.
  }
  return result;
}
