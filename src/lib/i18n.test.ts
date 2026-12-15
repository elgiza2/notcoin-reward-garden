import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import DICT from "./i18n-dict";
import { currentLang, explicitLang, savedLang, startI18n, t } from "./i18n";

const AR = /[\u0600-\u06FF]/;
const dict = DICT as Record<string, { en: string; ru: string; fa: string }>;

describe("translations", () => {
  it("every entry has English, Russian and Persian", () => {
    for (const [k, v] of Object.entries(dict)) {
      expect(v.en, k).toBeTruthy();
      expect(v.ru, k).toBeTruthy();
      expect(v.fa, k).toBeTruthy();
      // English/Russian output must never leak Arabic script.
      expect(AR.test(v.en), k).toBe(false);
      expect(AR.test(v.ru), k).toBe(false);
    }
  });
});

describe("default language", () => {
  it("is English unless the player explicitly saved a choice", () => {
    expect(currentLang()).toBe("en");
    expect(explicitLang()).toBe("en");
    expect(explicitLang("de")).toBe("en");
    expect(explicitLang("ar-EG")).toBe("en"); // a Telegram/locale code is not a choice
    expect(explicitLang("ar")).toBe("ar");
    localStorage.removeItem("nrg_lang");
    expect(savedLang()).toBe("en");
    localStorage.setItem("nrg_lang", "ar");
    expect(savedLang()).toBe("ar");
    localStorage.removeItem("nrg_lang");
  });

  it("translates to English by default and keeps Arabic only when chosen", () => {
    localStorage.removeItem("nrg_lang");
    startI18n();
    expect(currentLang()).toBe("en");
    expect(t("المحفظة")).toBe("Wallet");
    localStorage.setItem("nrg_lang", "ar");
    startI18n();
    expect(currentLang()).toBe("ar");
    expect(t("المحفظة")).toBe("المحفظة");
    localStorage.removeItem("nrg_lang");
    startI18n();
    expect(currentLang()).toBe("en");
  });
});

describe("composite strings", () => {
  it("translates template pieces around numbers and joined phrases", () => {
    const cases: Array<[string, string]> = [
      ["جمعت 0.25 GRAM من التعدين", "You claimed 0.25 GRAM from mining"],
      ["كملت 1000 إعلان وخدت 0.3 GRAM", "You completed 1000 ads and got 0.3 GRAM"],
      ["فتحت الصندوق وخدت 0.01 GRAM", "You opened the chest and got 0.01 GRAM"],
      ["اتضاف 0.001 GRAM", "Added 0.001 GRAM"],
      ["2 يوم و5 ساعة", "2 days and5 hours"],
      ["مراجعة ذكاء اصطناعي: اشتباه", "AI review: suspicious activity"],
      ["الصندوق مش مكفي — pool insufficient", "Pool doesn't cover it — pool insufficient"],
      ["Telegram رفض النشر (400): Bad Request", "Telegram refused the post (400): Bad Request"],
      // Fraud reasons joined with " · " in one admin text node.
      [
        "سرعة إعلانات مستحيلة: 200 إعلان مضغوط في ساعة · نفس المحفظة مربوطة بـ 6 حسابات",
        "Impossible ad speed: 200 clicked ads in one hour · Same wallet linked to 6 accounts",
      ],
      [
        "السحب (12.50) أكبر بكتير من أقصى كسب ممكن (3.10)",
        "Withdrawal (12.50) is far above the maximum possible earnings (3.10)",
      ],
      // Admin channel line with a channel name interpolated.
      [
        "القناة: the withdrawals channel — كل سحب يوصل بيتنشر فيها بالمبلغ ورابط المعاملة. (WITHDRAWALS_CHANNEL_ID في أسرار Lovable بيغيرها، ولازم البوت يكون أدمن في القناة.)",
        "Channel: the withdrawals channel — every paid withdrawal is posted there with the amount and transaction link. (WITHDRAWALS_CHANNEL_ID in Lovable secrets changes it; the bot must be a channel admin.)",
      ],
    ];
    for (const [src, want] of cases) {
      expect(t(src), src).toBe(want);
      expect(AR.test(t(src)), src).toBe(false);
    }
  });
});

// Every hardcoded Arabic literal in src (routes, components, hooks, server
// errors/toasts, fraud reasons) must be translatable by t(): an exact dict
// entry, an entry after stripping surrounding punctuation, or dict entries
// for every piece around the numbers. Template static parts and JSX text
// pieces count individually, because that is how they reach the DOM.
// payout.server.ts is excluded (owned separately); it had no Arabic literals
// when this guard was added.
describe("dictionary coverage", () => {
  it("every Arabic literal in src has an English dict entry", () => {
    const srcDir = path.resolve(__dirname, "..");
    const files = (readdirSync(srcDir, { recursive: true }) as string[])
      .filter((f) => /\.(ts|tsx)$/.test(f))
      .filter((f) => !f.endsWith("i18n-dict.ts") && !/\.test\./.test(f) && !f.endsWith("payout.server.ts"));

    const covered = (s: string): boolean => {
      if (!AR.test(s)) return true;
      const key = s.trim();
      if (dict[key]?.en) return true;
      const core = key.replace(/^[^\p{L}\d]+|[^\p{L}\d.]+$/gu, "");
      if (dict[core]?.en) return true;
      const parts = key.split(/(\s*[\d.,+]+\s*)/);
      return parts.length > 1 && parts.every((p) => !AR.test(p) || !!dict[p.trim()]?.en);
    };

    const missing: string[] = [];
    for (const rel of files) {
      const file = path.join(srcDir, rel);
      const text = readFileSync(file, "utf8");
      const sf = ts.createSourceFile(
        file, text, ts.ScriptTarget.Latest, true,
        file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
      );
      const check = (raw: string, pos: number, jsx = false) => {
        const s = jsx ? raw.replace(/\s*\n\s*/g, " ").trim() : raw;
        if (AR.test(s) && !covered(s)) {
          const line = text.slice(0, pos).split("\n").length;
          missing.push(`${rel}:${line} ${JSON.stringify(s)}`);
        }
      };
      const visit = (n: ts.Node) => {
        if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) check(n.text, n.getStart());
        else if (ts.isTemplateExpression(n)) {
          check(n.head.text, n.head.getStart());
          for (const span of n.templateSpans) check(span.literal.text, span.literal.getStart());
        } else if (ts.isJsxText(n)) check(n.text, n.getStart(), true);
        ts.forEachChild(n, visit);
      };
      visit(sf);
    }
    expect(missing, `missing dict entries:\n${missing.join("\n")}`).toEqual([]);
  }, 30_000);
});
