// Decodes real Anchor events from transaction logs. Nothing is fabricated: only "Program data:" logs
// emitted by the FairPass program and decodable with the IDL are returned.
export type FairPassEventName = "PurchaseCreated" | "ModuleUnlocked" | "PurchaseCancelled";
export interface DecodedEvent { name: FairPassEventName; data: any }

const PREFIX = "Program data: ";
const KNOWN = new Set<string>(["PurchaseCreated", "ModuleUnlocked", "PurchaseCancelled"]);

export function parseProgramEvents(program: any, logs: string[]): DecodedEvent[] {
  const out: DecodedEvent[] = [];
  for (const l of logs) {
    if (!l.startsWith(PREFIX)) continue;
    try {
      const ev = program.coder.events.decode(l.slice(PREFIX.length));
      if (ev && KNOWN.has(ev.name)) out.push(ev as DecodedEvent);
    } catch { /* not one of our events */ }
  }
  return out;
}
