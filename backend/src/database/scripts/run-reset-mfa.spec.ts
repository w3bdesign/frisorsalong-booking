import { AuditEvent } from "../../audit/audit-event.entity";
import { UserMfa } from "../../auth/mfa/user-mfa.entity";
import { nextTokenVersion } from "../../users/entities/user.entity";
import { createDataSource } from "../seeds/run-seeds";
import { runResetMfaCli } from "./run-reset-mfa";

jest.mock("../seeds/run-seeds", () => ({ createDataSource: jest.fn() }));

describe("runResetMfaCli", () => {
  const users = { findOne: jest.fn(), update: jest.fn() };
  const credentials = { delete: jest.fn() };
  const events = { insert: jest.fn() };
  const repositories = new Map<unknown, unknown>([[UserMfa, credentials], [AuditEvent, events]]);
  const manager = { getRepository: (entity: unknown) => repositories.get(entity) ?? users };
  const dataSource = {
    initialize: jest.fn(),
    destroy: jest.fn(),
    transaction: (work: (value: typeof manager) => unknown) => work(manager),
  };
  let exit: jest.SpyInstance;
  let log: jest.SpyInstance;
  let error: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(createDataSource).mockReturnValue(dataSource as never);
    exit = jest.spyOn(process, "exit").mockImplementation(() => undefined as never);
    log = jest.spyOn(console, "log").mockImplementation(() => undefined);
    error = jest.spyOn(console, "error").mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("removes the app, ends the sessions and logs the id, not the email", async () => {
    users.findOne.mockResolvedValue({ id: "user-1" });

    await runResetMfaCli("kari@salong.no");

    expect(users.findOne).toHaveBeenCalledWith({ where: { email: "kari@salong.no" } });
    expect(credentials.delete).toHaveBeenCalledWith({ userId: "user-1" });
    expect(users.update).toHaveBeenCalledWith("user-1", { tokenVersion: nextTokenVersion });
    expect(events.insert).toHaveBeenCalledWith(
      expect.objectContaining({ action: "mfa.reset", actorId: null, targetId: "user-1" }),
    );
    expect(log).toHaveBeenCalledWith("MFA reset for user user-1");
    expect(dataSource.destroy).toHaveBeenCalled();
    expect(exit).toHaveBeenCalledWith(0);
  });

  it("fails for an unknown user and still closes the connection", async () => {
    users.findOne.mockResolvedValue(null);

    await runResetMfaCli("ukjent@salong.no");

    expect(credentials.delete).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledWith("MFA reset failed:", "No user with that email address");
    expect(dataSource.destroy).toHaveBeenCalled();
    expect(exit).toHaveBeenCalledWith(1);
  });

  it("explains how to use it without an email", async () => {
    await runResetMfaCli(undefined);

    expect(error).toHaveBeenCalledWith("MFA reset failed:", "Usage: pnpm admin:reset-mfa <email>");
    expect(createDataSource).not.toHaveBeenCalled();
    expect(exit).toHaveBeenCalledWith(1);
  });

  it("reports failures that are not Errors", async () => {
    jest.mocked(createDataSource).mockImplementation(() => {
      // eslint-disable-next-line @typescript-eslint/only-throw-error -- simulates a misbehaving driver
      throw "no database";
    });

    await runResetMfaCli("kari@salong.no");

    expect(error).toHaveBeenCalledWith("MFA reset failed:", "no database");
  });
});
