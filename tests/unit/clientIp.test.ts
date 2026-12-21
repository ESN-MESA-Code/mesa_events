import { describe, expect, it } from "vitest";
import { clientIp, trustedProxyHops } from "@/lib/clientIp";

const h = (init: Record<string, string>) => new Headers(init);

describe("clientIp (rate limit key)", () => {
  it("takes the entry the proxy appended, not what the client sent before it", () => {
    expect(clientIp(h({ "x-forwarded-for": "203.0.113.7" }), 1)).toBe("203.0.113.7");
    expect(clientIp(h({ "x-forwarded-for": "1.2.3.4, 203.0.113.7" }), 1)).toBe("203.0.113.7");
    expect(clientIp(h({ "x-forwarded-for": "1.2.3.4,5.6.7.8 , 203.0.113.7" }), 1)).toBe("203.0.113.7");
  });

  it("a client rotating made-up addresses stays one client", () => {
    const keys = new Set(Array.from({ length: 20 }, (_, i) => clientIp(h({ "x-forwarded-for": `10.0.0.${i}, 203.0.113.7` }), 1)));
    expect([...keys]).toEqual(["203.0.113.7"]);
  });

  it("two proxies: the second entry from the right", () => {
    expect(clientIp(h({ "x-forwarded-for": "1.2.3.4, 203.0.113.7, 10.0.0.2" }), 2)).toBe("203.0.113.7");
    expect(clientIp(h({ "x-forwarded-for": "203.0.113.7" }), 2)).toBe("203.0.113.7");
  });

  it("falls back to X-Real-IP, then unknown", () => {
    expect(clientIp(h({ "x-real-ip": "203.0.113.8" }), 1)).toBe("203.0.113.8");
    expect(clientIp(h({ "x-forwarded-for": " , " }), 1)).toBe("unknown");
    expect(clientIp(h({}), 1)).toBe("unknown");
  });

  it("TRUSTED_PROXY_HOPS: 1 to 5, else 1", () => {
    expect(trustedProxyHops({})).toBe(1);
    expect(trustedProxyHops({ TRUSTED_PROXY_HOPS: "2" })).toBe(2);
    expect(trustedProxyHops({ TRUSTED_PROXY_HOPS: "0" })).toBe(1);
    expect(trustedProxyHops({ TRUSTED_PROXY_HOPS: "9" })).toBe(1);
    expect(trustedProxyHops({ TRUSTED_PROXY_HOPS: "abc" })).toBe(1);
  });
});
