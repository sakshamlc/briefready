export default function HomePage() {
  return (
    <main className="mx-auto max-w-4xl px-4 py-12">
      <header className="space-y-3 border-b border-slate-200 pb-6">
        <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700">
          BriefReady · Round 2 Prototype
        </div>
        <h1 className="text-3xl font-semibold tracking-tight text-slate-900">
          BriefReady: Project Brief Review
        </h1>
        <p className="max-w-2xl text-sm text-slate-600">
          Turn a vague client request into confirmed requirements, unclear wording,
          an 8-point decision checklist, and prioritised questions for the client.
        </p>
      </header>

      <section className="mt-8 rounded-lg border border-slate-200 bg-white p-6 shadow-xs">
        <h2 className="text-base font-medium text-slate-900">
          Deployment Check
        </h2>
        <p className="mt-2 text-sm text-slate-600">
          Phase 1 scaffold is live. The request analyser, quote verifier,
          8-point checklist, and editable brief workspace will be added next.
        </p>
      </section>
    </main>
  );
}
