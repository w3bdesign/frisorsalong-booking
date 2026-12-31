import { codeForStep, matchStep, otpauthUrl, stepAt, toBase32 } from "./totp";

// The SHA-1 key and results from RFC 6238, appendix B (last six of the eight digits).
const SECRET = Buffer.from("12345678901234567890");
const at = (seconds: number): Date => new Date(seconds * 1000);

describe("totp", () => {
  it.each([
    [59, "287082"],
    [1111111109, "081804"],
    [1111111111, "050471"],
    [1234567890, "005924"],
    [2000000000, "279037"],
    [20000000000, "353130"],
  ])("matches RFC 6238 at %i seconds", (seconds, code) => {
    expect(codeForStep(SECRET, stepAt(at(seconds)))).toBe(code);
  });

  it("encodes base32 without padding (RFC 4648)", () => {
    expect(toBase32(Buffer.from("foobar"))).toBe("MZXW6YTBOI");
    expect(toBase32(SECRET)).toBe("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
    expect(toBase32(Buffer.alloc(0))).toBe("");
  });

  it("accepts the neighbouring codes and nothing further away", () => {
    const now = at(3000);
    for (const step of [99, 100, 101]) {
      expect(matchStep(SECRET, codeForStep(SECRET, step), now, null)).toBe(step);
    }
    for (const step of [98, 102]) {
      expect(matchStep(SECRET, codeForStep(SECRET, step), now, null)).toBeUndefined();
    }
  });

  it("refuses a code that was already used, and older ones", () => {
    const now = at(3000);
    expect(matchStep(SECRET, codeForStep(SECRET, 100), now, 100)).toBeUndefined();
    expect(matchStep(SECRET, codeForStep(SECRET, 99), now, 100)).toBeUndefined();
    expect(matchStep(SECRET, codeForStep(SECRET, 101), now, 100)).toBe(101);
  });

  it("builds the link for the QR code", () => {
    expect(otpauthUrl(Buffer.from("foobar"), "kari+1@salong.no", "Frisørsalong")).toBe(
      "otpauth://totp/Fris%C3%B8rsalong:kari%2B1%40salong.no?secret=MZXW6YTBOI&issuer=Fris%C3%B8rsalong",
    );
  });
});
