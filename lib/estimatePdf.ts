import {
  PDFDocument,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFPage,
} from "pdf-lib";
import { assetURL, type Locale } from "./base";
import { duration, money, type Proposal } from "./estimate";

const ink = rgb(0.046, 0.063, 0.15);
const blue = rgb(0.07, 0.2, 0.9);
const muted = rgb(0.285, 0.325, 0.42);
const tint = rgb(0.93, 0.95, 1);
const line = rgb(0.81, 0.84, 0.9);
const width = 595,
  height = 842,
  left = 42,
  right = width - left;
const clean = (txt: string) =>
  txt.normalize("NFC").replace(/\s+/gu, " ").trim();

// Break long words and Korean strings without losing a character or
// changing the number shown in either numeric column.
function wrap(text: string, font: PDFFont, size: number, limit: number) {
  const lines: string[] = [];
  let current = "";
  let used = 0;
  for (const part of text.split(/( )/)) {
    const length = font.widthOfTextAtSize(part, size);
    if (used + length > limit && current) {
      lines.push(current.trimEnd());
      current = "";
      used = 0;
    }
    if (length > limit) {
      for (const char of part) {
        const w = font.widthOfTextAtSize(char, size);
        if (used + w > limit) {
          lines.push(current);
          current = "";
          used = 0;
        }
        current += char;
        used += w;
      }
    } else if (current || part !== " ") {
      current += part;
      used += length;
    }
  }
  if (current) lines.push(current);
  return lines;
}

// The export receives the selected line items and amounts only. No source
// PDFs, private record, original brief or client reply are embedded.
export async function estimatePDF(p: Proposal, locale: Locale, sample = false) {
  if (!p.ready || p.rate === null || p.total === null || p.hours === null)
    throw new Error("Incomplete estimate");
  const en = locale === "en";
  const pdf = await PDFDocument.create();
  pdf.setTitle(en ? "Change estimate" : "추가 작업 견적서");
  pdf.setCreator("One Small Update");
  const normal = await pdf.embedFont(StandardFonts.Helvetica);
  const headline = await pdf.embedFont(StandardFonts.HelveticaBold);
  const serif = await pdf.embedFont(StandardFonts.TimesRomanBold);
  const strings = p.included.map((row) => clean(row.item.title));
  const basic = new Set(normal.getCharacterSet());
  const fits = (s: string) =>
    Array.from(s).every((ch) => basic.has(ch.codePointAt(0)!));
  let local: PDFFont | undefined;
  let supported: Set<number> | undefined;
  if (!en || p.currency === "KRW" || !strings.every(fits)) {
    const [kit, res] = await Promise.all([
      import("@pdf-lib/fontkit"),
      fetch(assetURL("runtime/estimate-kr.ttf")),
    ]);
    if (!res.ok) throw new Error("Font unavailable");
    pdf.registerFontkit(kit.default);
    // fontkit's subset can discard composite Korean glyphs even though
    // extracted text looks correct. Keep the original outlines intact.
    local = await pdf.embedFont(await res.arrayBuffer(), { subset: false });
    supported = new Set(local.getCharacterSet());
  }
  function fontFor(value: string, style: PDFFont = normal) {
    if (fits(value)) return style;
    if (
      !local ||
      !Array.from(value).every((c) => supported!.has(c.codePointAt(0)!))
    )
      throw new Error("Unsupported character");
    return local;
  }
  let page: PDFPage;
  const draw = (
    value: string,
    x: number,
    y: number,
    size: number,
    color = ink,
    style = normal,
    alignRight = false,
    max = right - left,
  ) => {
    const font = fontFor(value, style);
    const w = font.widthOfTextAtSize(value, size);
    if (w > max) size *= max / w;
    let at = alignRight ? x - font.widthOfTextAtSize(value, size) : x;
    // Place Korean words explicitly. Some readers give a CID space the
    // width of a full Korean syllable instead of the font's word advance.
    for (const word of font === local ? value.split(" ") : [value]) {
      if (word)
        page.drawText(word, { x: at, y: height - y, size, color, font });
      if (font === local) at += font.widthOfTextAtSize(word + " ", size);
    }
  };
  const rule = (y: number, color = line, thickness = 0.8) =>
    page.drawLine({
      start: { x: left, y: height - y },
      end: { x: right, y: height - y },
      color,
      thickness,
    });
  const amount = (value: number) => money(value, p.currency);
  const hours = (value: number) => duration(value, locale);
  const startPage = () => {
    page = pdf.addPage([width, height]);
    rule(36, blue, 3);
    draw("ONE SMALL UPDATE", left, 61, 10, blue, headline);
    draw(
      sample
        ? en
          ? "SAMPLE  /  FOR REVIEW"
          : "예시 견적  /  검토용"
        : en
          ? "FOR APPROVAL"
          : "승인 요청용",
      right,
      61,
      10,
      blue,
      headline,
      true,
    );
    draw(
      en ? "Change estimate" : "추가 작업 견적서",
      left,
      114,
      32,
      ink,
      serif,
    );
    draw(
      en ? "Hourly rate" : "시간당 단가",
      right,
      94,
      10,
      muted,
      normal,
      true,
    );
    draw(amount(p.rate!), right, 114, 16, ink, headline, true, 150);
    draw(en ? "Included work" : "진행할 작업", left, 164, 11, muted, headline);
    draw(en ? "Time" : "시간", 398, 164, 11, muted, headline, true);
    draw(en ? "Amount" : "금액", right, 164, 11, muted, headline, true);
    rule(176, ink, 1);
    rule(781);
    draw(
      en
        ? "Estimate only. No payment is due."
        : "견적 검토용 문서입니다. 청구 금액이 아닙니다.",
      left,
      802,
      10,
      muted,
    );
    draw(
      p.currency + "   /   " + pdf.getPageCount(),
      right,
      802,
      10,
      muted,
      headline,
      true,
    );
    return 201;
  };
  let y = startPage();
  p.included.forEach((row, index) => {
    const title = strings[index];
    const lines = wrap(title, fontFor(title), 12, 253);
    const last = index === p.included.length - 1;
    if (
      y + Math.min(lines.length - 1, 26) * 18 + (last ? 135 : 20) > 773 &&
      y > 201
    )
      y = startPage();
    draw(String(index + 1).padStart(2, "0"), left, y, 10, blue, headline);
    draw(hours(row.hours!), 398, y, 12, ink, normal, true, 66);
    draw(amount(row.cost!), right, y, 12, ink, headline, true, 139);
    for (const value of lines) {
      if (y > 754) y = startPage();
      draw(value, left + 28, y, 12, ink, normal, false, 253);
      y += 18;
    }
    rule(y + 1);
    y += 26;
  });
  if (y + 99 > 767) y = startPage();
  page!.drawRectangle({
    x: left,
    y: height - y - 53,
    width: right - left,
    height: 66,
    color: tint,
  });
  draw(en ? "Estimated total" : "합계", left + 16, y + 15, 14, blue, headline);
  draw(
    hours(p.hours) + " × " + amount(p.rate) + (en ? " / h" : " / 시간"),
    left + 16,
    y + 36,
    11,
    muted,
    normal,
    false,
    215,
  );
  draw(amount(p.total), right - 16, y + 29, 26, blue, headline, true, 245);
  draw(
    en
      ? "Please confirm this scope and the additional fee before work begins."
      : "작업을 시작하기 전에 위 내용과 추가 금액에 동의하시는지 확인 부탁드립니다.",
    left,
    y + 83,
    12,
    ink,
  );
  return new Blob([Uint8Array.from(await pdf.save())], {
    type: "application/pdf",
  });
}
