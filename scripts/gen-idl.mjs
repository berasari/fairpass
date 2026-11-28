// Fallback IDL that mirrors programs/fairpass/src/lib.rs exactly.
// After `anchor build`, run `npm run sync-idl` to replace it with the compiler-generated IDL.
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
const disc = (p, n) => [...createHash("sha256").update(`${p}:${n}`).digest().subarray(0, 8)];
const a = (name, o = {}) => ({ name, ...o });
const ix = (name, accounts, args = []) => ({ name, discriminator: disc("global", name), accounts, args });
const acct = (name) => ({ name, discriminator: disc("account", name) });
const ev = (name) => ({ name, discriminator: disc("event", name) });
const f = (name, type) => ({ name, type });
const st = (name, fields) => ({ name, type: { kind: "struct", fields } });
const evt = (name, fields) => ({ name, type: { kind: "struct", fields } });
const idl = {
  address: process.env.PROGRAM_ID || "4UJ8avmAvAveu7er1Kh7SnrYjhLhiDJdbko561Ltuo4f",
  metadata: { name: "fairpass", version: "0.1.0", spec: "0.1.0" },
  instructions: [
    ix("initialize_course", [a("creator", { writable: true, signer: true }), a("mint"), a("course", { writable: true }), a("creator_stats", { writable: true }), a("system_program")], [f("course_id", "u64")]),
    ix("buy_course", [a("buyer", { writable: true, signer: true }), a("course"), a("creator_stats", { writable: true }), a("mint"), a("buyer_ata", { writable: true }), a("purchase", { writable: true }), a("escrow", { writable: true }), a("token_program"), a("system_program")]),
    ix("unlock_module", [a("buyer", { signer: true }), a("course"), a("creator_stats", { writable: true }), a("purchase", { writable: true }), a("escrow", { writable: true }), a("creator_ata", { writable: true }), a("token_program")], [f("module_id", "u8")]),
    ix("cancel_purchase", [a("buyer", { signer: true }), a("course"), a("creator_stats", { writable: true }), a("purchase", { writable: true }), a("escrow", { writable: true }), a("buyer_ata", { writable: true }), a("token_program")]),
  ],
  accounts: [acct("Course"), acct("Purchase"), acct("CreatorStats")],
  events: [ev("PurchaseCreated"), ev("ModuleUnlocked"), ev("PurchaseCancelled")],
  errors: ["InvalidModule","ModuleAlreadyUnlocked","ModuleOutOfOrder","PurchaseNotActive","WrongMint","WrongTokenOwner","WrongCreator","InsufficientBalance","InsufficientEscrow","Unauthorized","MathOverflow"].map((name, i) => ({ code: 6000 + i, name, msg: name })),
  types: [
    st("Course", [f("creator","pubkey"), f("mint","pubkey"), f("course_id","u64"), f("module_prices",{array:["u64",3]}), f("bump","u8")]),
    st("Purchase", [f("buyer","pubkey"), f("creator","pubkey"), f("course","pubkey"), f("course_id","u64"), f("total_paid","u64"), f("remaining_escrow","u64"), f("unlocked",{array:["bool",3]}), f("status",{defined:{name:"PurchaseStatus"}}), f("created_at","i64"), f("bump","u8")]),
    { name: "PurchaseStatus", type: { kind: "enum", variants: [{name:"Active"},{name:"Cancelled"},{name:"Completed"}] } },
    st("CreatorStats", [f("creator","pubkey"), f("total_purchases","u64"), f("unique_buyers","u64"), f("module_1_unlocks","u64"), f("module_2_unlocks","u64"), f("module_3_unlocks","u64"), f("cancelled_purchases","u64"), f("total_refunded","u64"), f("total_paid_to_creator","u64"), f("escrow_held","u64"), f("bump","u8")]),
    evt("PurchaseCreated", [f("creator","pubkey"), f("buyer","pubkey"), f("purchase","pubkey"), f("amount","u64"), f("timestamp","i64")]),
    evt("ModuleUnlocked", [f("creator","pubkey"), f("buyer","pubkey"), f("purchase","pubkey"), f("module_id","u8"), f("transferred_amount","u64"), f("timestamp","i64")]),
    evt("PurchaseCancelled", [f("creator","pubkey"), f("buyer","pubkey"), f("purchase","pubkey"), f("refunded_amount","u64"), f("timestamp","i64")]),
  ],
};
writeFileSync(new URL("../app/src/idl/fairpass.json", import.meta.url), JSON.stringify(idl, null, 2));
console.log("wrote app/src/idl/fairpass.json");
