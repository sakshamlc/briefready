# Test Plan

## Automated (Vitest)
1. Fabricated quote -> Needs manual check
2. Curly quotes and extra spaces still verify
3. "maybe show our menu" is never Confirmed
4. Website plus deadline only -> other decisions flagged Missing (features may be Missing too)
5. HTTP 429 -> fallback
6. Invalid AI JSON -> fallback
7. Fallback never returns Confirmed
8. Tension with one fake quote is dropped
9. Patcher: cancel leaves brief unchanged

## 10 sample requests (made up; write expected labels BEFORE running)
1. Hi, we need a modern website for our bakery quickly. Keep it simple, maybe show our menu and let people order cakes. Need it ASAP before the festival.
2. Can you make an app for my gym? Something nice, soon.
3. We want a logo and maybe some social posts, budget is tight.
4. Build a 4 page site: Home, Services, About, Contact. Budget Rs 25,000. Deadline 20 January. We will provide text and photos.
5. Need a landing page with a signup form. Hosting on Vercel. Done when the form emails us each signup.
6. No online payments. Customers should only send an enquiry.
7. We do not need a blog. Just a gallery and a contact page.
8. Keep it very simple but add chat, bookings, payments and a members area.
9. Needs to launch next week, but we will send the content next month.
10. Happy birthday! Hope you are doing well.

## Record for each
Wrong Confirmed labels | Missed missing decisions | Rejected quotes | Notes
Report real numbers, including failures.

## Manual check before submitting
Phone and laptop; incognito; empty input; very long input; non-request; copy buttons; refresh; API key removed locally.
