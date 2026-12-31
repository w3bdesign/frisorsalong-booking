import { open, parseEncryptionKey, seal } from "./secret-box";

const key = Buffer.alloc(32, 7);
const plain = Buffer.from("app secret");

describe("secret box", () => {
  it("opens what it sealed, and never stores the same value twice", () => {
    const sealed = seal(key, plain, "user-1");

    expect(open(key, sealed, "user-1")).toEqual(plain);
    expect(sealed).not.toBe(seal(key, plain, "user-1"));
    expect(Buffer.from(sealed, "base64").includes(plain)).toBe(false);
  });

  it("refuses another key, another owner and a changed value", () => {
    const sealed = seal(key, plain, "user-1");
    const changed = Buffer.from(sealed, "base64");
    changed[changed.length - 1] ^= 1;

    expect(() => open(Buffer.alloc(32, 8), sealed, "user-1")).toThrow();
    expect(() => open(key, sealed, "user-2")).toThrow();
    expect(() => open(key, changed.toString("base64"), "user-1")).toThrow();
  });

  it("accepts only a 32-byte key", () => {
    expect(parseEncryptionKey(key.toString("base64"))).toEqual(key);
    expect(parseEncryptionKey("c2hvcnQ=")).toBeUndefined();
    expect(parseEncryptionKey(undefined)).toBeUndefined();
  });
});
