import { describe, expect, it } from "vitest";
import { initialRoute, isAdminStartParam, parseStartParam } from "./start-param";

describe("parseStartParam", () => {
  it("prefers the SDK value", () => {
    expect(parseStartParam({ sdkStartParam: "101", search: "?startapp=ref_1" })).toBe("101");
  });
  it("falls back to URL sources when the SDK is not ready", () => {
    expect(parseStartParam({ sdkStartParam: "", search: "?tgWebAppStartParam=101" })).toBe("101");
    expect(parseStartParam({ search: "?startapp=admin" })).toBe("admin");
    const data = encodeURIComponent("user=%7B%7D&start_param=101&auth_date=1");
    expect(parseStartParam({ hash: `#tgWebAppData=${data}` })).toBe("101");
    expect(parseStartParam({ search: `?tgWebAppData=${data}` })).toBe("101");
  });
  it("returns empty when there is no param", () => {
    expect(parseStartParam({})).toBe("");
    expect(parseStartParam({ sdkStartParam: null, search: "?x=1", hash: "#y=2" })).toBe("");
  });
});

describe("initialRoute (admin opens the right page)", () => {
  const base = { pathname: "/", startParam: "", welcomed: true, adminHandled: false };
  it("startapp=101 lands on /101, not home or welcome", () => {
    expect(initialRoute({ ...base, startParam: "101" })).toBe("/101");
    expect(initialRoute({ ...base, startParam: "admin", welcomed: false })).toBe("/101");
    expect(initialRoute({ ...base, pathname: "/welcome", startParam: "101", welcomed: false })).toBe("/101");
  });
  it("direct /101 stays, and leaving /101 in the same open does not bounce back", () => {
    expect(initialRoute({ ...base, pathname: "/101", startParam: "101" })).toBeNull();
    expect(initialRoute({ ...base, startParam: "101", adminHandled: true })).toBeNull();
  });
  it("normal first visit still goes to welcome; returning users stay home", () => {
    expect(initialRoute({ ...base, welcomed: false })).toBe("/welcome");
    expect(initialRoute({ ...base, startParam: "ref_123", welcomed: false })).toBe("/welcome");
    expect(initialRoute(base)).toBeNull();
  });
  it("startapp=contests lands on /friends (contest card)", () => {
    expect(initialRoute({ ...base, startParam: "contests" })).toBe("/friends");
    expect(initialRoute({ ...base, pathname: "/friends", startParam: "contests" })).toBeNull();
  });
  it("only 101/admin count as admin", () => {
    expect(isAdminStartParam("101")).toBe(true);
    expect(isAdminStartParam("ref_101")).toBe(false);
    expect(isAdminStartParam("")).toBe(false);
  });
});
