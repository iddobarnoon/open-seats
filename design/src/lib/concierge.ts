/* How the concierge sorts a question into a kind of answer. Shared by the chat and the cases review page. */
export type Kind = "date" | "fitness" | "tonight" | "cash" | "rentday" | "newhere" | "points" | "rule" | "refine" | "other" | "about" | "similar" | "watch" | "hold" | "find" | "faq" | "form";

import { nounOf, topicOf } from "@/lib/mock";

/* Questions with their own answer (Kaya, Dec 13: "every case has to be covered"). "find" answers are filtered picks;
   "faq" answers are straight replies, order changes and order events. The id matches a case in src/lib/cases.ts. */
const FAQ: [string, RegExp][] = [
  ["failed", /^\(the booking failed/],
  ["expired", /^\(the 10 minutes/],
  ["holdcharge", /charged when|charge me when|am i charged|cost anything to save|does saving cost/],
  ["whycheap", /why .*cheap|what'?s the catch|why .*(discount|cheaper)/],
  ["legit", /real booking|legit|is this real|scam/],
  ["consent", /without asking|book without|on (your|its) own/],
  ["data", /what do you know|my data|privacy/],
  ["dinner", /table for \d|book a table|book dinner|dinner reservation|restaurant reservation|reservation at/],
  ["freeze", /freeze|lost my card|lock my card/],
  ["ticket", /confirmation|my ticket|where'?s my booking/],
  ["cancelbooking", /cancel (my )?(booking|reservation|order)|can'?t make it/],
  ["refund", /refund/],
  ["late", /running late|i'?m late|minutes late/],
  ["calendar", /calendar/],
  ["stop", /stop watching|cancel (the |my )?watch|turn off (the )?watch/],
  ["mix", /points and cash|cash and points|combine/],
  ["split", /split|friend pay|pay for (their|her|his) (own )?seat/],
  ["addseat", /(add|one) more seat|another seat|add a seat/],
  ["changetime", /\binstead\b|change (the )?time|make it the|switch (it )?to/],
  ["balance", /how many points|my balance|points do i have/],
  ["pointvalue", /better to (use|pay with) points|points or cash|value of a point/],
  ["nevermind", /^(actually )?(never ?mind|forget it|cancel that)/],
];
const FIND: [string, RegExp][] = [
  ["group", /\b(\d|three|four|five|six) of us\b|\bfor (3|4|5|6|three|four|five|six)\b|\bgroup\b/],
  ["budget", /under \$?\d+|less than \$?\d+|below \$?\d+|\bcheap|budget|affordable|inexpensive|free (stuff|things|events?)/],
  ["access", /wheelchair|accessib|step.?free/],
  ["kids", /\bkids?\b|\bchild|children|family|toddler/],
  ["where", /near (my )?(office|work)|work address|office address|midtown|hudson yards|flatiron|financial district|near the station/],
  ["surprise", /surprise me|you pick|dealer'?s choice/],
];
const WHEN = /\b(saturday|sunday|friday|this weekend|afternoon|morning)\b/;
export type Case = { kind: "find" | "faq"; id: string };
export const caseOf = (q: string): Case | null => {
  const s = q.toLowerCase();
  const f = FAQ.find(([, r]) => r.test(s));
  if (f) return { kind: "faq", id: f[0] };
  if (FORM.test(s)) return null;
  const p = FIND.find(([, r]) => r.test(s));
  if (p) return { kind: "find", id: p[0] };
  /* What they named wins over when they said it: "food tonight" is food, not tonight's general picks. */
  if (topicOf(q) && !/soulcycle/.test(s)) return { kind: "find", id: "category" };
  if (/date|boyfriend|girlfriend|partner/.test(s)) return null;
  return null;
};
export const whenOf = (q: string): Case | null => (WHEN.test(q.toLowerCase()) ? { kind: "find", id: "when" } : null);

const FORM = /\b(a|like a|the) form\b|form to (fill|answer)|ask me (some )?questions/;
export const route = (q: string): Kind => {
  const s = q.toLowerCase();
  if (FORM.test(s)) return "form";
  if (/bilt cash|expir/.test(s)) return "cash";
  if (/\bpoints?\b|\bpts\b/.test(s) && !/free with points/.test(s)) return "points";
  if (/rent day/.test(s)) return "rentday";
  if (/new here|just moved|new to|moved in/.test(s)) return "newhere";
  if (/hold it for me|book it for me|for me if|auto.?book|i'?m free|rule|^watch for|keep an eye|let me know when/.test(s)) return "rule";
  const c = caseOf(q);
  if (c) return c.kind;
  if (nounOf(q) && !/date|boyfriend|girlfriend|partner|pilates|fitness|workout|spin|soulcycle|experience/.test(s)) return "find";
  if (/date|boyfriend|girlfriend|partner|romantic|anniversary|experience|comedy|show/.test(s)) return "date";
  if (/pilates|fitness|soulcycle|workout|yoga|spin|\bgym\b|hiit|barre/.test(s) || (/class/.test(s) && !/make|making|craft|creative|learn|artsy/.test(s))) return "fitness";
  if (whenOf(q) && !/tonight|last.?minute/.test(s)) return "find";
  if (/tonight|last.?minute|open|near home/.test(s)) return "tonight";
  if (/walgreens|rent|pay/.test(s)) return "other";
  if (/^(thanks|thank you|ty|ok|okay|cool|great|nice|perfect|hi|hello|hey)\b/.test(s)) return "other";
  if (nounOf(q)) return "find";
  /* One unknown word ("asdf", "hii", a typo) gets "didn't quite get that" plus starters; vague sentences get the quick picks. */
  if (!/\s/.test(s.trim())) return "other";
  return "refine";
};

export const STARTER: Record<string, string> = {
  date: "Date night ideas this week",
  fitness: "Book a SoulCycle class",
  tonight: "Any last-minute seats tonight near me?",
  rule: "Watch for a pottery class Thursday night",
  cash: "Use my Bilt Cash before it expires",
  points: "Use my 12,000 points this weekend",
  rentday: "What are my Rent Day picks?",
  newhere: "New here. What should I try?",
};

export function ctxKind(q: string): Kind {
  const s = q.toLowerCase();
  if (/hold|book|grab|reserve/.test(s)) return "hold";
  if (/similar|cheaper|else|other|like this/.test(s)) return "similar";
  if (/watch|next week|tell me|notify|again/.test(s)) return "watch";
  return "about";
}
