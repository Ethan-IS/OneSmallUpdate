export const labels = (en: boolean) => ({
  frequency: en
    ? {
        none: "Fixed fee, no extra requests",
        once: "Fixed fee, one request",
        often: "Fixed fee, two or more requests",
        other: "No fixed-fee client work",
      }
    : {
        none: "정액 외주를 했지만 추가 요청 없음",
        once: "정액 외주에서 1번",
        often: "정액 외주에서 2번 이상",
        other: "정액 외주를 하지 않음",
      },
  outcome: en
    ? {
        paid: "Agreed on an extra fee",
        traded: "Swapped or postponed work",
        unpaid: "Did it at no extra charge",
        declined: "Declined the request",
        unsure: "Unresolved or unsure",
        na: "No request",
      }
    : {
        paid: "추가 비용 합의",
        traded: "기존 작업과 교체하거나 보류",
        unpaid: "추가 비용 없이 작업",
        declined: "요청 거절",
        unsure: "미정 또는 기억나지 않음",
        na: "추가 요청 없음",
      },
  friction: en
    ? {
        clear: "No trouble",
        wording: "Interpreting the reply",
        price: "Getting the total",
        approval: "Knowing when to start",
        trust: "Trusting the suggestions",
        slow: "Too many steps",
        other: "Something else",
        skip: "Skip question",
      }
    : {
        clear: "막히지 않았음",
        wording: "고객 답변 해석",
        price: "견적 계산",
        approval: "작업 착수 판단",
        trust: "추천 결과 신뢰",
        slow: "단계가 너무 많음",
        other: "다른 부분",
        skip: "답변 건너뛰기",
      },
  choice: en
    ? {
        decline: "I wouldn’t use either",
        free: "I’d stay on the free version",
        interested: "I’m interested, but wouldn’t request a trial",
        request: "Ask the inviter to discuss a $19 pilot",
        skip: "Skip question",
      }
    : {
        decline: "둘 다 사용하지 않음",
        free: "무료 버전만 사용",
        interested: "관심은 있지만 체험 상담은 원하지 않음",
        request: "초대자에게 19달러 체험 상담 요청",
        skip: "답변 건너뛰기",
      },
});
