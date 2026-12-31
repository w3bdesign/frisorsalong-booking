import { ConfigService } from "@nestjs/config";
import { Repository } from "typeorm";
import { AuditService } from "../../audit/audit.service";
import { User, nextTokenVersion } from "../../users/entities/user.entity";
import { MfaService } from "./mfa.service";
import { codeForStep, stepAt } from "./totp";
import { UserMfa } from "./user-mfa.entity";

const NOW = new Date("2027-01-05T10:00:00Z");
const minutesLater = (minutes: number): Date => new Date(NOW.getTime() + minutes * 60_000);

const configWith = (key?: string): ConfigService => ({ get: () => key }) as unknown as ConfigService;

/** Decodes the secret the user would type into the app. */
const fromBase32 = (text: string): Buffer => {
  const bits = [...text]
    .map((char) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(char).toString(2).padStart(5, "0"))
    .join("");
  return Buffer.from((bits.match(/.{8}/g) ?? []).map((byte) => Number.parseInt(byte, 2)));
};

describe("MfaService", () => {
  let row: UserMfa | null;
  const updateUser = jest.fn();
  const repository = {
    exists: jest.fn(() => Promise.resolve(Boolean(row?.enabledAt))),
    save: jest.fn((value: UserMfa) => {
      row = { ...value };
      return Promise.resolve(row);
    }),
    // The two callers look for an enabled or a pending row.
    findOne: jest.fn(({ where }: { where: { enabledAt: { type: string } } }) => {
      const wantsEnabled = where.enabledAt.type === "not";
      return Promise.resolve(row && Boolean(row.enabledAt) === wantsEnabled ? { ...row } : null);
    }),
    delete: jest.fn(() => {
      row = null;
      return Promise.resolve({ affected: 1 });
    }),
    manager: {
      transaction: (work: (manager: unknown) => unknown) =>
        work({ getRepository: (entity: unknown) => (entity === User ? { update: updateUser } : repository) }),
    },
  };
  const record = jest.fn();
  const audit = { record } as unknown as AuditService;
  const service = new MfaService(
    repository as unknown as Repository<UserMfa>,
    configWith(Buffer.alloc(32, 7).toString("base64")),
    audit,
  );
  const user = { id: "user-1", email: "kari@salong.no" };

  const appCode = (secret: string, time: Date): string => codeForStep(fromBase32(secret), stepAt(time));

  const enable = async () => {
    const { secret } = await service.begin(user);
    const recoveryCodes = await service.confirm(user.id, appCode(secret, NOW), NOW);
    return { secret, recoveryCodes };
  };

  beforeEach(() => {
    row = null;
    jest.clearAllMocks();
  });

  it("does not start without a key", () => {
    expect(() => new MfaService(repository as unknown as Repository<UserMfa>, configWith(), audit)).toThrow(
      "MFA_ENCRYPTION_KEY is not configured",
    );
  });

  describe("setup", () => {
    it("stores the secret encrypted and stays off until confirmed", async () => {
      const { secret, otpauthUrl } = await service.begin(user);

      expect(otpauthUrl).toContain(`secret=${secret}`);
      expect(JSON.stringify(row)).not.toContain(secret);
      await expect(service.isEnabled(user.id)).resolves.toBe(false);
      await expect(service.check(user.id, appCode(secret, NOW), NOW)).resolves.toBe("invalid");
    });

    it("turns on with a valid code, stores only hashes and ends other sessions", async () => {
      const { recoveryCodes } = await enable();

      await expect(service.isEnabled(user.id)).resolves.toBe(true);
      expect(recoveryCodes).toHaveLength(10);
      expect(new Set(recoveryCodes).size).toBe(10);
      for (const code of recoveryCodes) {
        const groups = code.split("-");
        expect(groups).toHaveLength(4);
        for (const group of groups) expect(group).toMatch(/^[A-Z2-7]{4}$/);
        expect(JSON.stringify(row)).not.toContain(code.replaceAll("-", ""));
      }
      expect(updateUser).toHaveBeenCalledWith(user.id, { tokenVersion: nextTokenVersion });
      expect(record).toHaveBeenCalledWith(
        { action: "mfa.enable", actorId: user.id, target: { type: "user", id: user.id } },
        expect.anything(),
      );
    });

    it("stays off after a wrong code", async () => {
      const { secret } = await service.begin(user);

      await expect(service.confirm(user.id, appCode(secret, minutesLater(10)), NOW)).rejects.toThrow("Feil kode");
      await expect(service.isEnabled(user.id)).resolves.toBe(false);
      expect(updateUser).not.toHaveBeenCalled();
    });

    it("needs a started setup, and refuses to replace an app that is on", async () => {
      await expect(service.confirm(user.id, "123456")).rejects.toThrow("Start oppsettet");
      await enable();
      await expect(service.begin(user)).rejects.toThrow("Totrinnsinnlogging er allerede slått på");
    });
  });

  describe("check", () => {
    it("accepts an app code once, with or without a space", async () => {
      const { secret } = await enable();
      const code = appCode(secret, minutesLater(1));
      const typed = `${code.slice(0, 3)} ${code.slice(3)}`;

      await expect(service.check(user.id, typed, minutesLater(1))).resolves.toBe("ok");
      await expect(service.check(user.id, code, minutesLater(1))).resolves.toBe("invalid");
    });

    it("does not accept the setup code again", async () => {
      const { secret } = await enable();
      await expect(service.check(user.id, appCode(secret, NOW), NOW)).resolves.toBe("invalid");
    });

    it("accepts each recovery code once, however it is typed", async () => {
      const { recoveryCodes } = await enable();
      const typed = recoveryCodes[0].toLowerCase().replaceAll("-", " ");

      await expect(service.check(user.id, typed)).resolves.toBe("ok");
      await expect(service.check(user.id, recoveryCodes[0])).resolves.toBe("invalid");
      await expect(service.check(user.id, recoveryCodes[1])).resolves.toBe("ok");
    });

    it("locks for 15 minutes after five wrong codes, even for a right one", async () => {
      const { recoveryCodes } = await enable();

      for (let attempt = 1; attempt <= 4; attempt++) {
        await expect(service.check(user.id, "FEIL", NOW)).resolves.toBe("invalid");
      }
      await expect(service.check(user.id, "FEIL", NOW)).resolves.toBe("locked");
      await expect(service.check(user.id, recoveryCodes[0], minutesLater(14))).resolves.toBe("locked");
      await expect(service.check(user.id, recoveryCodes[0], minutesLater(15))).resolves.toBe("ok");
      expect(row).toMatchObject({ failedAttempts: 0, lockedUntil: null });
    });

    it("starts counting again after a right code", async () => {
      const { recoveryCodes } = await enable();
      for (let attempt = 1; attempt <= 4; attempt++) await service.check(user.id, "FEIL", NOW);
      await service.check(user.id, recoveryCodes[0], NOW);

      await expect(service.check(user.id, "FEIL", NOW)).resolves.toBe("invalid");
    });
  });

  it("removes the app when turned off", async () => {
    await enable();
    await service.disable(user.id);

    expect(repository.delete).toHaveBeenCalledWith({ userId: user.id });
    expect(record).toHaveBeenLastCalledWith(
      { action: "mfa.disable", actorId: user.id, target: { type: "user", id: user.id } },
      expect.anything(),
    );
    await expect(service.isEnabled(user.id)).resolves.toBe(false);
  });
});
