import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { verifyUser } from "./zro.functions";

const TOKEN = "123456:test-token-for-initdata";
process.env["NRG_BOT_TOKEN"] = TOKEN;

// Sign exactly like Telegram: hash = HMAC over ALL fields except `hash`
// (signature included when present), secret = HMAC("WebAppData", token).
function sign(fields: Record<string, string>): string {
  const check = Object.entries(fields).map(([k, v]) => `${k}=${v}`).sort().join("\n");
  const secret = createHmac("sha256", "WebAppData").update(TOKEN).digest();
  const hash = createHmac("sha256", secret).update(check).digest("hex");
  return new URLSearchParams({ ...fields, hash }).toString();
}

const base = () => ({
  query_id: "AAEtest",
  user: JSON.stringify({ id: 6657246146, first_name: "Hamza", username: "eigiza" }),
  auth_date: String(Math.floor(Date.now() / 1000)),
});

describe("verifyUser initData", () => {
  it("accepts real Telegram payload WITH signature field", async () => {
    const initData = sign({ ...base(), signature: "dGVzdC1zaWduYXR1cmU" });
    const { user } = await verifyUser(initData);
    expect(user.id).toBe(6657246146);
  });

  it("accepts payload without signature field", async () => {
    const { user } = await verifyUser(sign(base()));
    expect(user.id).toBe(6657246146);
  });

  it("rejects tampered user", async () => {
    const initData = sign({ ...base(), signature: "abc" }).replace("6657246146", "1111111111");
    await expect(verifyUser(initData)).rejects.toThrow("invalid telegram data");
  });
});
