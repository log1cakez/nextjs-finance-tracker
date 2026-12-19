import re,io
p='src/lib/eod-tracker-options.ts'
s=open(p,encoding='utf-8').read()
s=s.replace('''export const EOD_ENTRY_TF_OPTIONS''','''/** Remarks tag groups (multi-select). Each group has its own pill color. */
export const EOD_REMARK_GROUPS = [
  {
    label: "General",
    tone: "grey",
    options: ["Market Execution", "Fib confluence", "Meticulousness", "Micro Analysis", "Conviction Play"],
  },
  {
    label: "Market Session",
    tone: "pink",
    options: ["High Volume", "Late NY", "Frankfurt LQ", "Prior Frankfurt", "Early Asia", "Asia Range"],
  },
  {
    label: "Market Condition",
    tone: "brown",
    options: [
      "POI Origin IMB",
      "Market Cycle",
      "Sig. Supp holding",
      "Ff new OF",
      "Following OF",
      "Extreme Wedge",
      "Wedge",
      "CPB Concept",
      "CPB R+F",
      "Anticipating PB",
      "Anticipating CPB",
      "Pre-News",
      "Post-News",
    ],
  },
  {
    label: "POI Selection",
    tone: "amber",
    options: [
      "Re-Entry",
      "EQ Entry",
      "EOC POI",
      "Unmitigated zone",
      "Deeper Mitigation",
      "Efficient PA",
      "POI Selection",
      "15m POI",
      "Sweepless Flip",
      "MTF POI",
      "MTF Analysis",
    ],
  },
  {
    label: "Sweep",
    tone: "red",
    options: [
      "STRLQ concept",
      "Sesh LQ Creation",
      "Anticipating IRL",
      "Taking out IRL",
      "IDM Available",
      "Swept sesh LQ",
      "ERL sweep",
    ],
  },
  {
    label: "WIMB",
    tone: "green",
    options: ["Extreme WIMB mitig", "WIMB"],
  },
  {
    label: "Trade management",
    tone: "purple",
    options: [
      "Early Entry",
      "Secure profits",
      "Early BE",
      "Modified BE",
      "Prev pos, not BE",
      "Trade Mgmt",
      "TP area Assmt",
      "Early TP",
      "Not well priced",
      "Well priced pos",
      "STRL Swing High",
      "STRL Swing Low",
      "Swing Pos",
    ],
  },
] as const satisfies readonly { label: string; tone: string; options: readonly string[] }[];

export const EOD_REMARK_OPTIONS: readonly string[] = EOD_REMARK_GROUPS.flatMap((g) => g.options);

export const EOD_ENTRY_TF_OPTIONS''')
s=s.replace('''export function getEodOptionTone''','''const REMARK_TONE: Partial<Record<string, EodPillTone>> = Object.fromEntries(
  EOD_REMARK_GROUPS.flatMap((g) => g.options.map((o) => [o, g.tone as EodPillTone])),
);

export function getEodOptionTone''')
s=s.replace('''    case "entryTf":
      return ENTRY_TF_TONE[value] ?? "grey";''','''    case "entryTf":
      return ENTRY_TF_TONE[value] ?? "grey";
    case "remarks":
      return REMARK_TONE[value] ?? "grey";''')
open(p,'w',encoding='utf-8').write(s)
