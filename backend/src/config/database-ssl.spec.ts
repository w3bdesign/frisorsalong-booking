import { databaseSsl } from "./database-ssl";

describe("databaseSsl", () => {
  it("enables TLS by default", () => {
    expect(databaseSsl(undefined)).toEqual({ rejectUnauthorized: false });
  });

  it("enables TLS for any value other than 'false'", () => {
    expect(databaseSsl("true")).toEqual({ rejectUnauthorized: false });
  });

  it("disables TLS when set to 'false'", () => {
    expect(databaseSsl("false")).toBe(false);
  });
});
