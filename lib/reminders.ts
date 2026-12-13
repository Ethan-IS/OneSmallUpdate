// "Before" can describe how a feature works, rather than when the work
// is due. Require a notification channel, a trigger and a product context.
const channel =
  /\b(?:remind(?:s|ed|ing|ers?)?|alerts?|notifications?|notify|texts?|e-?mails?|sms|push)\b|알림|통지|리마인드|푸시|문자|메일|알려\s*주/i;
const trigger =
  /\b(?:before|in advance|ahead of|prior to|previous (?:night|day|evening)|every|daily|weekly)\b|전날|전일|(?:시작|예약|수업|회의|시간|마감|제출|하루|이틀|일|분|초)\s*전|마다|매일|매주/i;
const product =
  /\b(?:app|software|system|portal|platform|site|service|automatic(?:ally)?|users?|customers?|clients?|members?|admins?|subscribers?|parents?|students?|teachers?|staff|tutors?|guests?|people|recipients?)\b|앱|시스템|서비스|자동|담당자|사용자|회원|고객|학생|학부모|선생님|이용자|관리자|구독자|수신자|기능/i;
const personal =
  /\b(?:remind me|send me|for me|my meeting|our (?:meeting|call)|you remind us|you send us)\b|저(?:한테|에게)|제게|저희에게|저희한테/i;
const unchanged =
  /\b(?:already|as usual|still works?|no need|do not|don't|don’t|thanks? for)\b|이미|기존에|추가하지|필요\s*없|받았(?:습|어|다|고)|감사/i;
export function reminderKind(line: string) {
  if (!channel.test(line) || !trigger.test(line)) return null;
  if (unchanged.test(line)) return "routine";
  if (product.test(line)) return "feature";
  if (personal.test(line)) return "routine";
  return null;
}
