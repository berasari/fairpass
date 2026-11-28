// Static course content. Prices shown here are for display only: the program enforces
// the real prices stored in the on-chain Course account.
export const COURSE_ID = 1;
export const COURSE = {
  title: "Solana Development Fundamentals",
  creatorName: "Ada Validator",
  creatorBio: "Core-contributor-style instructor demo profile for the FairPass hackathon.",
  modules: [
    { id: 0, title: "Introduction", price: 0, blurb: "What Solana is, how accounts work, and what you will build.", lessons: ["Why Solana", "Accounts & programs in 10 minutes", "Course roadmap"] },
    { id: 1, title: "Solana Basics", price: 3_000_000, blurb: "Wallets, transactions, fees, PDAs and the token program.", lessons: ["Transactions & fees", "Program Derived Addresses", "SPL tokens"] },
    { id: 2, title: "Rust and Anchor", price: 4_000_000, blurb: "Rust essentials and the Anchor framework for safe programs.", lessons: ["Rust ownership", "Anchor accounts", "Errors & events"] },
    { id: 3, title: "Building Solana Programs", price: 5_000_000, blurb: "Ship an escrow program with tests, then deploy to Devnet.", lessons: ["Escrow design", "CPI & invoke_signed", "Testing & deploy"] },
  ],
};
export const TOTAL_PRICE = COURSE.modules.reduce((s, m) => s + m.price, 0);
export const usdc = (n: number) => (n / 1_000_000).toFixed(2);
