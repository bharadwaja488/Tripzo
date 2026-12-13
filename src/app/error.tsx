"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="wrap inner">
      <h2>We couldn’t load this page.</h2>
      <p>Check your connection and allow browser storage.</p>
      <button className="primary mt-5" onClick={reset}>
        Try again
      </button>
    </main>
  );
}
