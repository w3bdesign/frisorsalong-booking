import { BadRequestException, ConflictException, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { InjectRepository } from "@nestjs/typeorm";
import { createHash, randomBytes } from "node:crypto";
import { IsNull, Not, Repository } from "typeorm";
import { AuditService } from "../../audit/audit.service";
import { User, nextTokenVersion } from "../../users/entities/user.entity";
import { open, parseEncryptionKey, seal } from "./secret-box";
import { matchStep, otpauthUrl, toBase32 } from "./totp";
import { UserMfa } from "./user-mfa.entity";

const ISSUER = "Frisørsalong";
const SECRET_BYTES = 20;
const RECOVERY_CODE_COUNT = 10;
const RECOVERY_CODE_BYTES = 10;
/** Someone who has the password must not be able to guess codes, whatever their IP address. */
const MAX_FAILED_ATTEMPTS = 5;
export const LOCK_MINUTES = 15;

export type MfaCheck = "ok" | "invalid" | "locked";

export interface MfaSetup {
  /** For typing into the app by hand. */
  secret: string;
  /** For the QR code. */
  otpauthUrl: string;
}

/** Ignores the spaces and dashes people type or paste. */
const normalise = (code: string): string => code.replace(/[\s-]/g, "").toUpperCase();

/** The codes are 80 random bits, so a plain hash is enough: there is nothing to guess from. */
const hashRecoveryCode = (code: string): string => createHash("sha256").update(code).digest("hex");

@Injectable()
export class MfaService {
  private readonly key: Buffer;

  constructor(
    @InjectRepository(UserMfa)
    private readonly credentials: Repository<UserMfa>,
    config: ConfigService,
    private readonly audit: AuditService,
  ) {
    const key = parseEncryptionKey(config.get<string>("MFA_ENCRYPTION_KEY"));
    if (!key) throw new Error("MFA_ENCRYPTION_KEY is not configured");
    this.key = key;
  }

  isEnabled(userId: string): Promise<boolean> {
    return this.credentials.exists({ where: { userId, enabledAt: Not(IsNull()) } });
  }

  /** Creates a secret for the user's app. MFA is off until `confirm` succeeds. */
  async begin(user: Pick<User, "id" | "email">): Promise<MfaSetup> {
    if (await this.isEnabled(user.id)) {
      throw new ConflictException("Totrinnsinnlogging er allerede slått på");
    }
    const secret = randomBytes(SECRET_BYTES);
    await this.credentials.save({
      userId: user.id,
      secret: seal(this.key, secret, user.id),
      enabledAt: null,
      lastUsedStep: null,
      recoveryCodes: [],
      failedAttempts: 0,
      lockedUntil: null,
    });
    return { secret: toBase32(secret), otpauthUrl: otpauthUrl(secret, user.email, ISSUER) };
  }

  /**
   * Turns MFA on once the app shows a valid code, and ends the sessions that
   * were signed in without it. Returns the recovery codes; only their hashes
   * are stored, so this is the one time they can be shown.
   */
  confirm(userId: string, code: string, now: Date = new Date()): Promise<string[]> {
    return this.credentials.manager.transaction(async (manager) => {
      const repository = manager.getRepository(UserMfa);
      const credential = await repository.findOne({
        where: { userId, enabledAt: IsNull() },
        lock: { mode: "pessimistic_write" },
      });
      if (!credential) throw new ConflictException("Start oppsettet av totrinnsinnlogging på nytt");
      if (!this.useAppCode(credential, normalise(code), now)) {
        throw new BadRequestException("Feil kode. Sjekk at klokken på telefonen er riktig, og prøv igjen.");
      }

      const recoveryCodes = Array.from({ length: RECOVERY_CODE_COUNT }, () =>
        toBase32(randomBytes(RECOVERY_CODE_BYTES)),
      );
      credential.enabledAt = now;
      credential.recoveryCodes = recoveryCodes.map(hashRecoveryCode);
      await repository.save(credential);
      await manager.getRepository(User).update(userId, { tokenVersion: nextTokenVersion });
      await this.audit.record(
        { action: "mfa.enable", actorId: userId, target: { type: "user", id: userId } },
        manager,
      );
      return recoveryCodes.map((recoveryCode) => recoveryCode.replace(/(.{4})(?=.)/g, "$1-"));
    });
  }

  /**
   * Checks an app code or a recovery code and uses it up. The row is locked, so
   * parallel requests can neither reuse a code nor get extra attempts.
   */
  check(userId: string, code: string, now: Date = new Date()): Promise<MfaCheck> {
    return this.credentials.manager.transaction(async (manager) => {
      const repository = manager.getRepository(UserMfa);
      const credential = await repository.findOne({
        where: { userId, enabledAt: Not(IsNull()) },
        lock: { mode: "pessimistic_write" },
      });
      if (!credential) return "invalid";
      if (credential.lockedUntil && credential.lockedUntil > now) return "locked";

      const normalised = normalise(code);
      if (this.useAppCode(credential, normalised, now) || this.useRecoveryCode(credential, normalised)) {
        credential.failedAttempts = 0;
        credential.lockedUntil = null;
        await repository.save(credential);
        return "ok";
      }

      credential.failedAttempts += 1;
      const locked = credential.failedAttempts >= MAX_FAILED_ATTEMPTS;
      if (locked) {
        credential.failedAttempts = 0;
        credential.lockedUntil = new Date(now.getTime() + LOCK_MINUTES * 60_000);
      }
      await repository.save(credential);
      return locked ? "locked" : "invalid";
    });
  }

  disable(userId: string): Promise<void> {
    return this.credentials.manager.transaction(async (manager) => {
      await manager.getRepository(UserMfa).delete({ userId });
      await this.audit.record(
        { action: "mfa.disable", actorId: userId, target: { type: "user", id: userId } },
        manager,
      );
    });
  }

  private useAppCode(credential: UserMfa, code: string, now: Date): boolean {
    if (!/^\d{6}$/.test(code)) return false;
    const secret = open(this.key, credential.secret, credential.userId);
    const step = matchStep(secret, code, now, credential.lastUsedStep);
    if (step === undefined) return false;
    credential.lastUsedStep = step;
    return true;
  }

  private useRecoveryCode(credential: UserMfa, code: string): boolean {
    const hash = hashRecoveryCode(code);
    if (!credential.recoveryCodes.includes(hash)) return false;
    credential.recoveryCodes = credential.recoveryCodes.filter((stored) => stored !== hash);
    return true;
  }
}
