export default function Home() {
  return (
    <main className="grid min-h-svh place-items-center px-5 py-8 sm:px-8">
      <section
        aria-labelledby="shop-name"
        className="w-full max-w-3xl rounded-3xl border border-[#ded4bf] bg-[#fffdf8] px-6 py-14 text-center sm:px-12 sm:py-20"
      >
        <p className="text-xs font-semibold tracking-[0.18em] text-[#864721] uppercase sm:text-sm">
          Wholesale &amp; Retail
        </p>
        <h1
          id="shop-name"
          className="mt-5 font-display text-[clamp(2.5rem,9vw,5.75rem)] leading-[1.05] tracking-tight text-balance"
        >
          Rajan Kirana
        </h1>
        <div
          aria-hidden="true"
          className="mx-auto my-6 h-px w-10 bg-[#b48358]"
        />
        <p className="text-base leading-relaxed text-[#4f5b50] sm:text-lg">
          Bhupatti Chowk, Madhubani, Bihar
        </p>
      </section>
    </main>
  );
}
