import Link from "next/link";

export default function NotFound() {
  return (
    <main id="main" className="site-width interior">
      <h1>Page unavailable</h1>
      <p className="results-count">
        This product or category could not be found.
      </p>
      <Link className="return-link" href="/#categories">
        Browse categories
      </Link>
    </main>
  );
}
