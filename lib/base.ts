export type Locale = "en" | "ko";
export const assetURL = (path: string) =>
  (process.env.NEXT_PUBLIC_BASE_PATH || "") + "/" + path;
export const MAX_FILES = 5;
export const MAX_FILE_MB = 10;

export const examples = {
  en: {
    original:
      "Build a client portal with project lists and comments. Due Dec 18, 2026 at 17:00 UTC. Include handoff form OPS-14 v1 and test report QA-07 v1.",
    update:
      "Just a small update! Could you also add an admin CSV export? The portal deadline is Dec 18, 2026 at 16:00 UTC. Use handoff form OPS-14 v2 instead.",
    names: ["FINAL_final.pdf", "draft_02.pdf", "QA_report.pdf"],
  },
  ko: {
    original:
      "고객 포털에 프로젝트 목록과 댓글을 구현합니다. 납기는 2026년 12월 19일 02:00 KST입니다. 인수인계서 OPS-14 v1과 테스트 보고서 QA-07 v1을 제출합니다.",
    update:
      "첨부만 살짝 바꿨어요. 관리자용 CSV 내보내기도 추가해 주세요. 포털 마감은 2026년 12월 19일 01:00 KST입니다. 인수인계서는 OPS-14 v2를 써주세요.",
    names: ["최종_진짜최종.pdf", "초안2.pdf", "테스트_보고서.pdf"],
  },
} as const;

export type Attachment = {
  id: string;
  file: File;
  text: string;
  pages: number;
  ocr?: boolean;
  issue?: "locked" | "unreadable" | "large" | "invalid";
};
export type Project = { original: string; update: string; files: Attachment[] };
