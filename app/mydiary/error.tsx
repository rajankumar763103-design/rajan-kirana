"use client";

export default function NotebookError({ reset }: { reset: () => void }) {
  return (
    <section className="md-empty">
      <h1>Couldn’t load myDiary</h1>
      <p>Check your connection and try again.</p>
      <button className="md-primary" onClick={reset}>
        Try Again
      </button>
    </section>
  );
}
