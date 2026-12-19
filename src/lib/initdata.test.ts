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

describe("verifyUser deep Telegram simulation", () => {
  it("accepts full real-client payload: chat_instance/type, start_param, photo_url, unicode name", async () => {
    const initData = sign({
      ...base(),
      user: JSON.stringify({ id: 6657246146, first_name: "حمزة 🚀", username: "eigiza", language_code: "ar", is_premium: true, photo_url: "https://t.me/i/userpic/320/abc.jpg" }),
      chat_instance: "-1234567890123456789",
      chat_type: "sender",
      start_param: "ref_111222333",
      can_send_after: "60",
      signature: "AbC-dEf_gHiJkLmNoPqRsTuVwXyZ0123456789-_",
    });
    const { user, ref } = await verifyUser(initData);
    expect(user.id).toBe(6657246146);
    expect(ref).toBe(111222333);
  });

  it("self-referral is dropped", async () => {
    const { ref } = await verifyUser(sign({ ...base(), start_param: "ref_6657246146" }));
    expect(ref).toBeNull();
  });

  it("rejects expired session (>12h) and future auth_date", async () => {
    const old = sign({ ...base(), auth_date: String(Math.floor(Date.now() / 1000) - 50_000) });
    await expect(verifyUser(old)).rejects.toThrow("session expired");
    const future = sign({ ...base(), auth_date: String(Math.floor(Date.now() / 1000) + 3600) });
    await expect(verifyUser(future)).rejects.toThrow("session expired");
  });

  it("rejects payload signed by a different bot token (old-bot menu)", async () => {
    const fields = base();
    const check = Object.entries(fields).map(([k, v]) => `${k}=${v}`).sort().join("\n");
    const secret = createHmac("sha256", "WebAppData").update("999999:other-bot-token").digest();
    const hash = createHmac("sha256", secret).update(check).digest("hex");
    const initData = new URLSearchParams({ ...fields, hash }).toString();
    await expect(verifyUser(initData)).rejects.toThrow("invalid telegram data");
  });

  it("rejects missing hash / empty user id", async () => {
    await expect(verifyUser(new URLSearchParams(base()).toString())).rejects.toThrow("invalid telegram data");
    const noId = sign({ ...base(), user: JSON.stringify({ first_name: "X" }) });
    await expect(verifyUser(noId)).rejects.toThrow("invalid telegram data");
  });
});

describe("preview player gate", () => {
  it("empty initData never yields the preview player without explicit opt-in", async () => {
    delete process.env["FIGGO_ALLOW_PREVIEW_PLAYER"];
    await expect(verifyUser("")).rejects.toThrow();
  });
});
