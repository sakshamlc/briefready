#!/usr/bin/env node

if (typeof process.stdout.setDefaultEncoding === "function") {
  process.stdout.setDefaultEncoding("utf8");
}

const BASE_URL = process.argv[2] || "http://localhost:3000";
const DELAY_MS = 3000;

const SAMPLES = [
  {
    id: 1,
    text: "Hi, we need a modern website for our bakery quickly. Keep it simple, maybe show our menu and let people order cakes. Need it ASAP before the festival.",
  },
  {
    id: 2,
    text: "Can you make an app for my gym? Something nice, soon.",
  },
  {
    id: 3,
    text: "We want a logo and maybe some social posts, budget is tight.",
  },
  {
    id: 4,
    text: "Build a 4 page site: Home, Services, About, Contact. Budget Rs 25,000. Deadline 20 January. We will provide text and photos.",
  },
  {
    id: 5,
    text: "Need a landing page with a signup form. Hosting on Vercel. Done when the form emails us each signup.",
  },
  {
    id: 6,
    text: "No online payments. Customers should only send an enquiry.",
  },
  {
    id: 7,
    text: "We do not need a blog. Just a gallery and a contact page.",
  },
  {
    id: 8,
    text: "Keep it very simple but add chat, bookings, payments and a members area.",
  },
  {
    id: 9,
    text: "Needs to launch next week, but we will send the content next month.",
  },
  {
    id: 10,
    text: "Happy birthday! Hope you are doing well.",
  },
];

function writeLine(text = "") {
  process.stdout.write(Buffer.from(`${text}\n`, "utf8"));
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function callAnalyse(text) {
  const res = await fetch(`${BASE_URL}/api/analyse`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
  });

  if (!res.ok) {
    return { ok: false, status: res.status };
  }

  const data = await res.json();
  return { ok: true, data };
}

async function main() {
  writeLine(`Evaluating 10 samples against ${BASE_URL}/api/analyse (3s spacing, 1 retry on fallback)...`);
  writeLine();

  for (let idx = 0; idx < SAMPLES.length; idx++) {
    const sample = SAMPLES[idx];
    let attempt = await callAnalyse(sample.text);

    if (attempt.ok && attempt.data.source === "fallback") {
      const reason = attempt.data.fallback_reason || "no reason given";
      writeLine(
        `Sample ${sample.id}: initial attempt used fallback (${reason}); waiting 3s to retry once...`
      );
      await sleep(DELAY_MS);
      attempt = await callAnalyse(sample.text);
    }

    if (!attempt.ok) {
      writeLine(`Sample ${sample.id}: HTTP ${attempt.status}`);
      writeLine();
    } else {
      const data = attempt.data;
      const r = data.result;
      const confirmed = r.items.filter((i) => i.status === "Confirmed");
      const unclear = r.items.filter((i) => i.status === "Unclear");
      const rejected = r.items.filter((i) => i.status === "Needs manual check");
      const missingKeys = Object.entries(r.decision_checklist)
        .filter(([, status]) => status === "Missing")
        .map(([key]) => key);

      writeLine(`--- Sample ${sample.id} (source: ${data.source}) ---`);
      if (data.source === "fallback") {
        writeLine(
          `fallback_reason: ${data.fallback_reason || "no reason given"}`
        );
      }
      writeLine(`valid_request: ${r.is_valid_request}`);
      writeLine(
        `Confirmed (${confirmed.length}): ${confirmed.map((i) => `${i.category}="${i.summary}"`).join("; ") || "none"}`
      );
      writeLine(
        `Unclear (${unclear.length}): ${unclear.map((i) => `${i.category}="${i.summary}"`).join("; ") || "none"}`
      );
      writeLine(`Rejected quotes (Needs manual check): ${rejected.length}`);
      writeLine(
        `Missing checklist (${missingKeys.length}): ${missingKeys.join(", ") || "none"}`
      );
      writeLine(`Tensions: ${r.tensions.length}`);
      writeLine(
        `Questions (${r.client_questions.length}): ${r.client_questions.map((q) => `[${q.priority}:${q.category}] ${q.question}`).join(" | ")}`
      );
      writeLine();
    }

    if (idx < SAMPLES.length - 1) {
      await sleep(DELAY_MS);
    }
  }
}

main().catch((err) => {
  console.error("Evaluation failed:", err);
  process.exit(1);
});
