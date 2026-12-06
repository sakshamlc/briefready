#!/usr/bin/env node

const BASE_URL = process.argv[2] || "http://localhost:3000";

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

async function main() {
  console.log(`Evaluating 10 samples against ${BASE_URL}/api/analyse...\n`);

  for (const sample of SAMPLES) {
    const res = await fetch(`${BASE_URL}/api/analyse`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: sample.text }),
    });

    if (!res.ok) {
      console.log(`Sample ${sample.id}: HTTP ${res.status}`);
      continue;
    }

    const data = await res.json();
    const r = data.result;
    const confirmed = r.items.filter((i) => i.status === "Confirmed");
    const unclear = r.items.filter((i) => i.status === "Unclear");
    const rejected = r.items.filter((i) => i.status === "Needs manual check");
    const missingKeys = Object.entries(r.decision_checklist)
      .filter(([, status]) => status === "Missing")
      .map(([key]) => key);

    console.log(`--- Sample ${sample.id} (source: ${data.source}) ---`);
    console.log(`valid_request: ${r.is_valid_request}`);
    console.log(
      `Confirmed (${confirmed.length}): ${confirmed.map((i) => `${i.category}="${i.summary}"`).join("; ") || "none"}`
    );
    console.log(
      `Unclear (${unclear.length}): ${unclear.map((i) => `${i.category}="${i.summary}"`).join("; ") || "none"}`
    );
    console.log(`Rejected quotes (Needs manual check): ${rejected.length}`);
    console.log(`Missing checklist (${missingKeys.length}): ${missingKeys.join(", ") || "none"}`);
    console.log(`Tensions: ${r.tensions.length}`);
    console.log(
      `Questions (${r.client_questions.length}): ${r.client_questions.map((q) => `[${q.priority}:${q.category}] ${q.question}`).join(" | ")}`
    );
    console.log("");
  }
}

main().catch((err) => {
  console.error("Evaluation failed:", err);
  process.exit(1);
});
