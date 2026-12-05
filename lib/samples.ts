export interface SampleRequest {
  id: string;
  label: string;
  text: string;
}

export const DEFAULT_SAMPLE_TEXT =
  "Hi, we need a modern website for our bakery quickly. Keep it simple, maybe show our menu and let people order cakes. Need it ASAP before the festival.";

export const TEST_SAMPLES: SampleRequest[] = [
  {
    id: "sample-1",
    label: "Bakery website (vague + hedged)",
    text: DEFAULT_SAMPLE_TEXT,
  },
  {
    id: "sample-2",
    label: "Gym app (minimal)",
    text: "Can you make an app for my gym? Something nice, soon.",
  },
  {
    id: "sample-3",
    label: "Logo + social posts (tight budget)",
    text: "We want a logo and maybe some social posts, budget is tight.",
  },
  {
    id: "sample-4",
    label: "4-page site (detailed)",
    text: "Build a 4 page site: Home, Services, About, Contact. Budget Rs 25,000. Deadline 20 January. We will provide text and photos.",
  },
  {
    id: "sample-5",
    label: "Landing page + Vercel + DoD",
    text: "Need a landing page with a signup form. Hosting on Vercel. Done when the form emails us each signup.",
  },
  {
    id: "sample-6",
    label: "Negated payments",
    text: "No online payments. Customers should only send an enquiry.",
  },
  {
    id: "sample-7",
    label: "Negated blog",
    text: "We do not need a blog. Just a gallery and a contact page.",
  },
  {
    id: "sample-8",
    label: "Conflicting simplicity vs scope",
    text: "Keep it very simple but add chat, bookings, payments and a members area.",
  },
  {
    id: "sample-9",
    label: "Conflicting launch vs content dates",
    text: "Needs to launch next week, but we will send the content next month.",
  },
  {
    id: "sample-10",
    label: "Non-request greeting",
    text: "Happy birthday! Hope you are doing well.",
  },
];
