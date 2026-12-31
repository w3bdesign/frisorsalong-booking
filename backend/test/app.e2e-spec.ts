import { NestExpressApplication } from "@nestjs/platform-express";
import { Test } from "@nestjs/testing";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import type { Server } from "node:http";
import request from "supertest";
import { DataSource } from "typeorm";
import { AuditRetentionService } from "../src/audit/audit-retention.service";
import { WalkInRetentionService } from "../src/users/walk-in-retention.service";
import { codeForStep, stepAt } from "../src/auth/mfa/totp";
import { open } from "../src/auth/mfa/secret-box";
import { createValidationPipe } from "../src/config/validation";
import { osloDateString } from "../src/config/time";

/**
 * End-to-end tests against a real PostgreSQL database.
 *
 * Uses E2E_DATABASE_URL (default: a local `frisor_e2e` database). The schema is
 * dropped and rebuilt from the migrations on every run, so never point this at
 * a database you care about.
 */
const E2E_DATABASE_URL = process.env.E2E_DATABASE_URL;
if (!E2E_DATABASE_URL) {
  throw new Error(
    "Set E2E_DATABASE_URL, e.g. postgresql://frisor:<password>@localhost:5432/frisor_e2e (the database is dropped on every run).",
  );
}
// Credentials are generated per run; nothing secret-looking lives in the code.
const WEBHOOK_SECRET = randomUUID();
const ADMIN = { email: "admin@e2e.test", password: `A1!${randomUUID()}` };
const MFA_KEY = randomBytes(32);

Object.assign(process.env, {
  NODE_ENV: "test",
  DATABASE_URL: E2E_DATABASE_URL,
  DATABASE_SSL: process.env.E2E_DATABASE_SSL ?? "false",
  JWT_SECRET: randomUUID(),
  MFA_ENCRYPTION_KEY: MFA_KEY.toString("base64"),
  PAYMENT_PROVIDER: "fake",
  FAKE_PAYMENT_WEBHOOK_SECRET: WEBHOOK_SECRET,
  ADMIN_EMAIL: ADMIN.email,
  ADMIN_PASSWORD: ADMIN.password,
  EMPLOYEE_EMAIL: "employee@e2e.test",
  EMPLOYEE_PASSWORD: `E1!${randomUUID()}`,
  EMPLOYEE_PHONE: "+4712345678",
});

// Open around the clock, so the queue tests pass at any time of day; the
// opening-hours tests set real hours themselves.
const ALWAYS_OPEN = Object.fromEntries(
  ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"].map((day) => [
    day,
    { open: "00:00", close: "23:59" },
  ]),
);

interface PaymentBody {
  id: string;
  status: string;
  amount: number;
  failureReason: string | null;
  booking: { id: string; status: string; serviceName: string; firstName: string };
}

interface ServiceBody {
  id: string;
  name: string;
  price: string;
}

describe("Frisørsalong API (e2e)", () => {
  let app: NestExpressApplication;
  let server: Server;
  let dataSource: DataSource;
  let service: ServiceBody;
  /** A signed-in admin with MFA on; tests that end the session replace it. */
  let adminSession: string;
  let adminRecoveryCodes: string[];

  beforeAll(async () => {
    // Imported after the environment is set: these read process.env at load time.
    const { default: migrationDataSource } = await import("../typeorm.config");
    const { createAdminUser } = await import("../src/database/seeds/create-admin-user.seed");
    const { createInitialData } = await import("../src/database/seeds/create-initial-data.seed");
    const { createShopCode } = await import("../src/database/seeds/create-shop-code.seed");
    const { AppModule } = await import("../src/app.module");

    await migrationDataSource.initialize();
    await migrationDataSource.dropDatabase();
    await migrationDataSource.runMigrations();
    await createAdminUser(migrationDataSource);
    await createShopCode(migrationDataSource);
    await createInitialData(migrationDataSource);
    await migrationDataSource.destroy();

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ rawBody: true });
    // As behind nginx: a test can sign in from its own address and rate-limit allowance.
    app.set("trust proxy", 1);
    app.setGlobalPrefix("api");
    app.useGlobalPipes(createValidationPipe());
    await app.init();
    server = app.getHttpServer();
    dataSource = app.get(DataSource);
    // Set after startup on purpose: ConfigService serves the values validated at
    // startup, and only keys missing there are read live from process.env. That
    // lets most tests use online payment and the queue tests switch to in_salon.
    process.env.PAYMENT_MODE = "online";
    await dataSource.query(
      `UPDATE shop_codes SET opening_hours = $1, last_join_minutes_before_close = 0`,
      [JSON.stringify(ALWAYS_OPEN)],
    );

    const services = await request(server).get("/api/services").expect(200);
    service = (services.body as ServiceBody[])[0];

    const login = await request(server).post("/api/auth/login").send(ADMIN).expect(201);
    const enabled = await enableMfa((login.body as { token: string }).token, ADMIN.password);
    adminSession = enabled.token;
    adminRecoveryCodes = enabled.recoveryCodes;
  });

  const bearer = (token: string): [string, string] => ["Authorization", `Bearer ${token}`];

  /** The code the user's app would show `steps` × 30 seconds from now. */
  const appCode = async (userId: string, steps = 0): Promise<string> => {
    const [{ secret }] = await dataSource.query<[{ secret: string }]>(
      `SELECT secret FROM user_mfa WHERE user_id = $1`,
      [userId],
    );
    return codeForStep(open(MFA_KEY, secret, userId), stepAt(new Date()) + steps);
  };

  const enableMfa = async (token: string, password: string) => {
    const profile = await request(server).get("/api/auth/profile").set(...bearer(token)).expect(200);
    const { id } = profile.body as { id: string };
    await request(server)
      .post("/api/auth/mfa/setup")
      .set(...bearer(token))
      .send({ currentPassword: password })
      .expect(200);
    const confirmed = await request(server)
      .post("/api/auth/mfa/confirm")
      .set(...bearer(token))
      .send({ code: await appCode(id) })
      .expect(200);
    return { id, ...(confirmed.body as { token: string; recoveryCodes: string[] }) };
  };

  afterAll(async () => {
    await app.close();
  });

  const startPayment = (body: object, shopCode = "SHOP123") =>
    request(server).post("/api/payments").set("x-shop-code", shopCode).send(body);

  const sign = (body: string): string =>
    createHmac("sha256", WEBHOOK_SECRET).update(body).digest("hex");

  it("reports health", async () => {
    await request(server).get("/api/health").expect(200, { status: "ok" });
  });

  it("reports readiness when the database answers", async () => {
    const response = await request(server).get("/api/health/ready").expect(200);
    expect((response.body as { status: string }).status).toBe("ok");
  });

  it("lists the seeded services", () => {
    expect(service.name).toBeDefined();
    expect(Number(service.price)).toBeGreaterThan(0);
  });

  describe("online walk-in payment", () => {
    it("captures the payment, confirms the booking and adds it to the queue", async () => {
      const response = await startPayment({
        serviceId: service.id,
        firstName: "Kari",
        phoneNumber: "+47 912 34 567",
      }).expect(201);
      const payment = response.body as PaymentBody;

      expect(payment.status).toBe("captured");
      expect(payment.amount).toBe(Number(service.price));
      expect(payment.booking).toMatchObject({ status: "confirmed", firstName: "Kari" });

      const queue = await request(server).get("/api/bookings/upcoming/count").expect(200);
      expect((queue.body as { customers: { firstName: string }[] }).customers).toEqual(
        expect.arrayContaining([expect.objectContaining({ firstName: "Kari" })]),
      );

      const status = await request(server).get(`/api/payments/${payment.id}`).expect(200);
      expect((status.body as PaymentBody).status).toBe("captured");
    });

    it("declines the test phone number and keeps the booking out of the queue", async () => {
      const response = await startPayment({
        serviceId: service.id,
        firstName: "Declined",
        phoneNumber: "00000000",
      }).expect(201);
      const payment = response.body as PaymentBody;

      expect(payment.status).toBe("failed");
      expect(payment.failureReason).toBeTruthy();
      expect(payment.booking.status).toBe("cancelled");

      const queue = await request(server).get("/api/bookings/upcoming/count").expect(200);
      expect(JSON.stringify(queue.body)).not.toContain("Declined");
    });

    it("rejects a client-supplied amount", async () => {
      await startPayment({ serviceId: service.id, firstName: "Per", amount: 1 }).expect(400);
    });

    it("requires a valid shop code", async () => {
      await request(server)
        .post("/api/payments")
        .send({ serviceId: service.id, firstName: "Per" })
        .expect(401);
      await startPayment({ serviceId: service.id, firstName: "Per" }, "NOPE").expect(401);
    });

    it("returns 404 for an unknown payment and 400 for a malformed id", async () => {
      await request(server)
        .get("/api/payments/00000000-0000-4000-8000-000000000000")
        .expect(404);
      await request(server).get("/api/payments/not-a-uuid").expect(400);
    });
  });

  describe("payment webhooks", () => {
    it("rejects a bad signature and applies a signed refund once", async () => {
      const started = await startPayment({ serviceId: service.id, firstName: "Refund" }).expect(201);
      const paymentId = (started.body as PaymentBody).id;
      const [{ provider_reference: providerReference }] = await dataSource.query<
        [{ provider_reference: string }]
      >(`SELECT provider_reference FROM payments WHERE id = $1`, [paymentId]);
      const body = JSON.stringify({ providerReference, status: "refunded" });

      await request(server)
        .post("/api/payments/webhook/fake")
        .set("content-type", "application/json")
        .set("x-fake-signature", sign("something else"))
        .send(body)
        .expect(401);

      for (let i = 0; i < 2; i++) {
        await request(server)
          .post("/api/payments/webhook/fake")
          .set("content-type", "application/json")
          .set("x-fake-signature", sign(body))
          .send(body)
          .expect(200, { received: true });
      }

      const status = await request(server).get(`/api/payments/${paymentId}`).expect(200);
      expect((status.body as PaymentBody).status).toBe("refunded");
      expect((status.body as PaymentBody).booking.status).toBe("cancelled");

      const queue = await request(server).get("/api/bookings/upcoming/count").expect(200);
      expect(JSON.stringify(queue.body)).not.toContain("Refund");
    });

    it("rejects a valid signature with junk appended", async () => {
      const body = JSON.stringify({ providerReference: "fake_x", status: "refunded" });
      await request(server)
        .post("/api/payments/webhook/fake")
        .set("content-type", "application/json")
        .set("x-fake-signature", `${sign(body)}zz`)
        .send(body)
        .expect(401);
    });

    it("has no webhook for an unconfigured provider", async () => {
      await request(server)
        .post("/api/payments/webhook/stripe")
        .set("content-type", "application/json")
        .send("{}")
        .expect(404);
    });
  });

  describe("access control", () => {
    it("has no public registration", async () => {
      await request(server)
        .post("/api/auth/register")
        .send({ email: "mallory@e2e.test", password: randomUUID(), firstName: "Mallory", lastName: "Kunde" })
        .expect(404);
    });

    it("does not let anyone join the queue without paying", async () => {
      await request(server)
        .post("/api/bookings/walk-in")
        .set("x-shop-code", "SHOP123")
        .send({ serviceId: service.id, firstName: "Freeloader" })
        .expect(401);
    });
  });

  describe("staff", () => {
    let token: string;

    beforeAll(() => {
      token = adminSession;
    });

    it("rejects a wrong password", async () => {
      await request(server)
        .post("/api/auth/login")
        .send({ email: ADMIN.email, password: `${ADMIN.password}-wrong` })
        .expect(401);
    });

    it("lets an admin see a booking's payment, and nobody else", async () => {
      const started = await startPayment({ serviceId: service.id, firstName: "Staff" }).expect(201);
      const bookingId = (started.body as PaymentBody).booking.id;

      await request(server).get(`/api/payments/booking/${bookingId}`).expect(401);
      const response = await request(server)
        .get(`/api/payments/booking/${bookingId}`)
        .set("Authorization", `Bearer ${token}`)
        .expect(200);
      expect((response.body as PaymentBody).status).toBe("captured");
    });

    it("lets an employee complete a booking", async () => {
      const started = await startPayment({ serviceId: service.id, firstName: "Ferdig" }).expect(201);
      const bookingId = (started.body as PaymentBody).booking.id;
      const login = await request(server)
        .post("/api/auth/login")
        .send({ email: "employee@e2e.test", password: process.env.EMPLOYEE_PASSWORD })
        .expect(201);
      const employeeToken = (login.body as { token: string }).token;

      await request(server).put(`/api/bookings/${bookingId}/complete`).expect(401);
      await request(server)
        .put(`/api/bookings/${bookingId}/complete`)
        .set("Authorization", `Bearer ${employeeToken}`)
        .expect(200);
      const [{ status }] = await dataSource.query<[{ status: string }]>(
        `SELECT status FROM bookings WHERE id = $1`,
        [bookingId],
      );
      expect(status).toBe("completed");
    });

    it("lets staff change their own password", async () => {
      const change = (body: object, auth = `Bearer ${token}`) =>
        request(server).patch("/api/auth/password").set("Authorization", auth).send(body);
      const newPassword = `N2!${randomUUID()}`;

      await change({ currentPassword: ADMIN.password, newPassword }, "").expect(401);
      const wrong = await change({ currentPassword: "feil-passord", newPassword }).expect(400);
      expect((wrong.body as { message: string }).message).toBe("Det nåværende passordet er feil");
      const short = await change({ currentPassword: ADMIN.password, newPassword: "kort" }).expect(400);
      expect((short.body as { message: string[] }).message).toContain("Det nye passordet må være minst 15 tegn langt");

      const changed = await change({ currentPassword: ADMIN.password, newPassword }).expect(200);
      const freshToken = (changed.body as { token: string }).token;
      // Sessions from before the change are over; the response carries a new one.
      await request(server).get("/api/auth/profile").set("Authorization", `Bearer ${token}`).expect(401);
      await request(server).get("/api/auth/profile").set("Authorization", `Bearer ${freshToken}`).expect(200);
      token = freshToken;
      await request(server).post("/api/auth/login").send(ADMIN).expect(401);
      await request(server).post("/api/auth/login").send({ email: ADMIN.email, password: newPassword }).expect(201);

      // Put it back for the tests that log in later.
      const restored = await change({ currentPassword: newPassword, newPassword: ADMIN.password }).expect(200);
      token = (restored.body as { token: string }).token;
      adminSession = token;
    });

    it("never sends password hashes or session data to the client", async () => {
      const started = await startPayment({ serviceId: service.id, firstName: "Hemmelig" }).expect(201);
      const bookingId = (started.body as PaymentBody).booking.id;
      const get = (path: string) =>
        request(server).get(path).set("Authorization", `Bearer ${token}`).expect(200);

      const completed = await request(server)
        .put(`/api/bookings/${bookingId}/complete`)
        .set("Authorization", `Bearer ${token}`)
        .expect(200);
      const employees = await get("/api/employees");
      const orders = await get("/api/orders");
      const employeeId = (employees.body as { id: string }[])[0].id;
      const bodies = [
        completed.body,
        employees.body,
        orders.body,
        (await get(`/api/employees/${employeeId}`)).body,
        (await get(`/api/orders/${(orders.body as { id: string }[])[0].id}`)).body,
        (await get("/api/bookings/upcoming")).body,
        (await get(`/api/bookings/${bookingId}`)).body,
        (await get("/api/auth/profile")).body,
      ] as unknown[];

      for (const body of bodies) {
        const text = JSON.stringify(body);
        expect(text).not.toMatch(/"password"|"tokenVersion"|\$2[abxy]\$/);
      }
      // The people themselves are still there.
      expect((employees.body as { user: { email: string } }[])[0].user.email).toBe("employee@e2e.test");
    });

    describe("employee access", () => {
      const auth = bearer;
      const login = (email: string, password: string) =>
        request(server).post("/api/auth/login").set("X-Forwarded-For", `client-of-${email}`).send({ email, password });

      const createEmployee = async (email: string) => {
        const created = await request(server)
          .post("/api/employees")
          .set(...auth(token))
          .send({ email, firstName: "Siri", lastName: "Slutter", specializations: [] })
          .expect(201);
        const { employee, temporaryPassword } = created.body as {
          employee: { id: string };
          temporaryPassword: string;
        };
        expect(JSON.stringify(employee)).not.toMatch(/"password"|\$2[abxy]\$/);
        const session = await login(email, temporaryPassword).expect(201);
        return { id: employee.id, password: temporaryPassword, token: (session.body as { token: string }).token };
      };

      it("ends when an employee is deactivated and returns when restored", async () => {
        const email = "slutter@e2e.test";
        const employee = await createEmployee(email);
        await request(server).get("/api/auth/profile").set(...auth(employee.token)).expect(200);

        await request(server).delete(`/api/employees/${employee.id}`).set(...auth(token)).expect(200);
        await request(server).get("/api/auth/profile").set(...auth(employee.token)).expect(401);
        await login(email, employee.password).expect(401);

        await request(server).post(`/api/employees/${employee.id}/restore`).set(...auth(token)).expect(201);
        await login(email, employee.password).expect(201);

        // The edit form can deactivate too.
        await request(server)
          .patch(`/api/employees/${employee.id}`)
          .set(...auth(token))
          .send({ isActive: false })
          .expect(200);
        await login(email, employee.password).expect(401);
      });

      it("ends old sessions when an admin resets the password", async () => {
        const email = "glemt@e2e.test";
        const employee = await createEmployee(email);

        const reset = await request(server)
          .post(`/api/employees/${employee.id}/reset-password`)
          .set(...auth(token))
          .expect(201);

        await request(server).get("/api/auth/profile").set(...auth(employee.token)).expect(401);
        await login(email, employee.password).expect(401);
        await login(email, (reset.body as { temporaryPassword: string }).temporaryPassword).expect(201);
        await request(server).delete(`/api/employees/${employee.id}`).set(...auth(token)).expect(200);
      });
    });

    describe("temporary passwords and MFA", () => {
      const EMAIL = "ny@e2e.test";
      const from = { "X-Forwarded-For": "client-of-mfa-tests" };
      const post = (path: string, body: object, session?: string) => {
        const call = request(server).post(`/api/auth/${path}`).set(from);
        return (session ? call.set(...bearer(session)) : call).send(body);
      };
      const challengeFor = async (password: string): Promise<string> => {
        const login = await post("login", { email: EMAIL, password }).expect(201);
        expect(login.body).toEqual({ mfaRequired: true, challengeToken: expect.any(String) as string });
        return (login.body as { challengeToken: string }).challengeToken;
      };
      const newPassword = `N3!${randomUUID()}`;
      let employeeId: string;
      let session: string;
      let userId: string;
      let recoveryCodes: string[];

      it("keeps the staff routes closed until a temporary password is replaced", async () => {
        const created = await request(server)
          .post("/api/employees")
          .set(...bearer(token))
          .send({ email: EMAIL, firstName: "Ny", lastName: "Ansatt", specializations: [] })
          .expect(201);
        const { employee, temporaryPassword } = created.body as {
          employee: { id: string };
          temporaryPassword: string;
        };
        employeeId = employee.id;
        expect(temporaryPassword).toHaveLength(16);

        const login = await post("login", { email: EMAIL, password: temporaryPassword }).expect(201);
        expect(login.body).toMatchObject({ user: { setupRequired: "password" } });
        const first = (login.body as { token: string }).token;
        const closed = await request(server).get("/api/bookings/upcoming").set(...bearer(first)).expect(403);
        expect(closed.body).toMatchObject({ code: "PASSWORD_CHANGE_REQUIRED" });

        const changed = await request(server)
          .patch("/api/auth/password")
          .set(from)
          .set(...bearer(first))
          .send({ currentPassword: temporaryPassword, newPassword })
          .expect(200);
        session = (changed.body as { token: string }).token;
        // MFA is optional for employees.
        await request(server).get("/api/bookings/upcoming").set(...bearer(session)).expect(200);
      });

      it("turns MFA on and then asks for a code at login", async () => {
        await post("mfa/setup", { currentPassword: "feil-passord" }, session).expect(400);
        const before = session;
        ({ id: userId, token: session, recoveryCodes } = await enableMfa(session, newPassword));

        await request(server).get("/api/auth/profile").set(...bearer(before)).expect(401);
        const profile = await request(server).get("/api/auth/profile").set(...bearer(session)).expect(200);
        expect(profile.body).toMatchObject({ mfaEnabled: true, setupRequired: null });
        await post("mfa/setup", { currentPassword: newPassword }, session).expect(409);

        const challengeToken = await challengeFor(newPassword);
        await request(server).get("/api/auth/profile").set(...bearer(challengeToken)).expect(401);
        await post("mfa/verify", { challengeToken: session, code: recoveryCodes[0] }).expect(401);
      });

      it("accepts one code once, even in parallel", async () => {
        const challengeToken = await challengeFor(newPassword);
        const code = await appCode(userId, 1);

        const answers = await Promise.all(
          Array.from({ length: 4 }, () => post("mfa/verify", { challengeToken, code })),
        );
        expect(answers.map((answer) => answer.status).sort((a, b) => a - b)).toEqual([200, 400, 400, 400]);
        const winner = answers.find((answer) => answer.status === 200);
        session = (winner?.body as { token: string }).token;
        await request(server).get("/api/bookings/upcoming").set(...bearer(session)).expect(200);
      });

      it("accepts a recovery code once and locks after five wrong codes", async () => {
        const other = { "X-Forwarded-For": "client-of-lock-test" };
        const verify = (challengeToken: string, code: string) =>
          request(server).post("/api/auth/mfa/verify").set(other).send({ challengeToken, code });
        const challengeToken = await challengeFor(newPassword);

        await verify(challengeToken, recoveryCodes[0]).expect(200);
        await verify(challengeToken, recoveryCodes[0]).expect(400);
        const answers = await Promise.all(Array.from({ length: 4 }, () => verify(challengeToken, "feil")));
        expect(answers.filter((answer) => answer.status === 429)).toHaveLength(1);
        const locked = await verify(challengeToken, recoveryCodes[1]).expect(429);
        expect((locked.body as { message: string }).message).toBe(
          "For mange feil koder. Prøv igjen om 15 minutter.",
        );
      });

      it("stores neither the secret nor the recovery codes in readable form", async () => {
        const rows = await dataSource.query<object[]>(`SELECT * FROM user_mfa WHERE user_id = $1`, [userId]);
        const text = JSON.stringify(rows);
        for (const code of recoveryCodes) {
          expect(text).not.toContain(code);
          expect(text).not.toContain(code.replaceAll("-", ""));
        }
        await request(server).delete(`/api/employees/${employeeId}`).set(...bearer(token)).expect(200);
      });

      it("keeps the staff routes closed to an admin without MFA", async () => {
        const verify = await post("login", ADMIN).expect(201);
        const { challengeToken } = verify.body as { challengeToken: string };
        const signedIn = await post("mfa/verify", { challengeToken, code: adminRecoveryCodes[0] }).expect(200);
        const session = (signedIn.body as { token: string }).token;
        await request(server).get("/api/employees").set(...bearer(session)).expect(200);

        await post("mfa/disable", { currentPassword: ADMIN.password }, session).expect(204);
        const closed = await request(server).get("/api/employees").set(...bearer(session)).expect(403);
        expect(closed.body).toMatchObject({ code: "MFA_SETUP_REQUIRED" });

        const enabled = await enableMfa(session, ADMIN.password);
        token = enabled.token;
        adminSession = token;
        await request(server).get("/api/employees").set(...bearer(token)).expect(200);
      });

      it("lets the server operator reset MFA for a lost phone", async () => {
        const { resetMfa } = await import("../src/database/scripts/run-reset-mfa");
        await expect(resetMfa(dataSource, "ukjent@e2e.test")).rejects.toThrow("No user");

        await resetMfa(dataSource, EMAIL);

        await request(server).get("/api/auth/profile").set(...bearer(session)).expect(401);
        const rows = await dataSource.query<object[]>(`SELECT 1 FROM user_mfa WHERE user_id = $1`, [userId]);
        expect(rows).toHaveLength(0);
      });
    });

    it("lists upcoming bookings for staff only", async () => {
      await request(server).get("/api/bookings/upcoming").expect(401);
      await request(server)
        .get("/api/bookings/upcoming")
        .set("Authorization", `Bearer ${token}`)
        .expect(200);
    });
  });

  describe("idempotent payment start", () => {
    const body = () => ({ serviceId: service.id, firstName: "Idem", phoneNumber: "+47 400 00 001" });
    const startWithKey = (key: string, payload: object = body()) =>
      startPayment(payload).set("Idempotency-Key", key);

    it("returns the same payment for a repeated key and creates one booking", async () => {
      const first = await startWithKey("e2e-key-1").expect(201);
      const second = await startWithKey("e2e-key-1").expect(201);
      expect((second.body as PaymentBody).id).toBe((first.body as PaymentBody).id);

      const [{ count }] = await dataSource.query<[{ count: string }]>(
        `SELECT COUNT(*) AS count FROM payments WHERE idempotency_key = $1`,
        ["e2e-key-1"],
      );
      expect(Number(count)).toBe(1);
    });

    it("answers concurrent requests with one key with one payment", async () => {
      const responses = await Promise.all([1, 2, 3].map(() => startWithKey("e2e-key-race")));
      const ids = new Set(responses.map((r) => (r.body as PaymentBody).id));
      expect(responses.map((r) => r.status)).toEqual([201, 201, 201]);
      expect(ids.size).toBe(1);

      const [{ count }] = await dataSource.query<[{ count: string }]>(
        `SELECT COUNT(*) AS count FROM bookings b JOIN users u ON u.id = b.customer_id WHERE u."phoneNumber" = $1`,
        ["+47 400 00 001"],
      );
      // one booking from the first test, one from this one: no orphans from the losers
      expect(Number(count)).toBe(2);
    });

    it("rejects a reused key with different details", async () => {
      await startWithKey("e2e-key-1", { ...body(), firstName: "Other" }).expect(422);
    });
  });

  describe("concurrent scheduling", () => {
    it("lets only one of two simultaneous bookings take a slot", async () => {
      const token = adminSession;
      const [{ id: employeeId }] = await dataSource.query<[{ id: string }]>(
        `SELECT id FROM employees LIMIT 1`,
      );
      const [{ id: customerId }] = await dataSource.query<[{ id: string }]>(
        `SELECT id FROM users WHERE email = $1`,
        [ADMIN.email],
      );
      // Next Monday 10:00 local time, inside the seeded working hours
      const start = new Date();
      start.setDate(start.getDate() + ((8 - start.getDay()) % 7 || 7));
      start.setHours(10, 0, 0, 0);
      const book = () =>
        request(server)
          .post("/api/bookings")
          .set("Authorization", `Bearer ${token}`)
          .send({ customerId, employeeId, serviceId: service.id, startTime: start.toISOString() });

      const statuses = (await Promise.all([book(), book()])).map((r) => r.status).sort((a, b) => a - b);
      expect(statuses).toEqual([201, 400]);
    });
  });

  describe("queue (pay in the salon)", () => {
    interface TicketBody {
      id: string;
      firstName: string;
      serviceName: string;
      status: string;
      position: number | null;
      estimatedWaitingTime: number | null;
    }
    const join = (body: object, key?: string) => {
      const req = request(server).post("/api/queue").set("x-shop-code", "SHOP123");
      return (key ? req.set("Idempotency-Key", key) : req).send(body);
    };
    const shopCount = async (): Promise<number> => {
      const [{ count }] = await dataSource.query<[{ count: number }]>(
        `SELECT today_booking_count AS count FROM shop_codes WHERE code = 'SHOP123'`,
      );
      return count;
    };

    beforeAll(() => {
      process.env.PAYMENT_MODE = "in_salon";
    });

    afterAll(() => {
      process.env.PAYMENT_MODE = "online";
    });

    it("tells the customer pages that walk-ins pay in the salon", async () => {
      await request(server).get("/api/config").expect(200, { paymentMode: "in_salon" });
    });

    it("turns online payment off", async () => {
      const response = await startPayment({ serviceId: service.id, firstName: "Kari" }).expect(404);
      expect((response.body as { message: string }).message).toBe("Denne funksjonen er ikke slått på for salongen");
    });

    it("puts the customer in today's queue and keeps the ticket readable by id", async () => {
      const joined = await join({ serviceId: service.id, firstName: "Ingrid", phoneNumber: "+47 412 34 567" }).expect(201);
      const ticket = joined.body as TicketBody;
      expect(ticket).toMatchObject({ firstName: "Ingrid", serviceName: service.name, status: "confirmed" });
      expect(ticket.position).toBeGreaterThanOrEqual(1);
      expect(ticket.estimatedWaitingTime).toBeGreaterThanOrEqual(0);

      const polled = await request(server).get(`/api/queue/${ticket.id}`).expect(200);
      expect(polled.body).toEqual(ticket);

      // The TV and the front page use the same estimate as the ticket.
      const queue = await request(server).get("/api/bookings/upcoming/count").expect(200);
      const body = queue.body as {
        customers: { firstName: string; estimatedWaitingTime: number; employeeId: string }[];
        staff: { id: string; firstName: string }[];
        estimatedWaitForNewCustomer: number | null;
      };
      const mine = body.customers.find((customer) => customer.firstName === "Ingrid");
      expect(mine?.estimatedWaitingTime).toBe(ticket.estimatedWaitingTime);
      expect(body.staff.map((employee) => employee.id)).toContain(mine?.employeeId);
      expect(typeof body.estimatedWaitForNewCustomer).toBe("number");
    });

    it("answers in Norwegian for bad or unknown ids", async () => {
      const bad = await request(server).get("/api/queue/abc").expect(400);
      expect((bad.body as { message: string }).message).toBe("Ugyldig ID");
      const unknown = await request(server).get(`/api/queue/${randomUUID()}`).expect(404);
      expect((unknown.body as { message: string }).message).toBe("Fant ikke plassen i køen");
    });

    it("returns the same place for a retried request", async () => {
      const key = randomUUID();
      const first = await join({ serviceId: service.id, firstName: "Per" }, key).expect(201);
      const second = await join({ serviceId: service.id, firstName: "Per" }, key).expect(201);
      expect((second.body as TicketBody).id).toBe((first.body as TicketBody).id);
      await join({ serviceId: service.id, firstName: "Pål" }, key).expect(422);
    });

    it("counts only real walk-ins against the daily limit", async () => {
      const before = await shopCount();
      await join({ firstName: "Uten tjeneste" }).expect(400);
      await join({ serviceId: randomUUID(), firstName: "Ukjent tjeneste" }).expect(404);
      expect(await shopCount()).toBe(before);

      await dataSource.query(`UPDATE shop_codes SET daily_booking_limit = $1 WHERE code = 'SHOP123'`, [before]);
      try {
        const limited = await join({ serviceId: service.id, firstName: "For sent" }).expect(429);
        expect((limited.body as { message: string }).message).toBe("Dagens grense for bestillinger er nådd");
        expect(await shopCount()).toBe(before);
      } finally {
        await dataSource.query(`UPDATE shop_codes SET daily_booking_limit = 100 WHERE code = 'SHOP123'`);
      }
    });

    it("is closed when the salon takes online payments", async () => {
      process.env.PAYMENT_MODE = "online";
      await join({ serviceId: service.id, firstName: "Kari" }).expect(404);
      await request(server).get("/api/config").expect(200, { paymentMode: "online" });
    });
  });

  describe("opening hours and salon settings", () => {
    let adminToken: string;
    const settings = (overrides: object = {}) => ({
      shopName: "E2E-salong",
      dailyBookingLimit: 100,
      lastJoinMinutesBeforeClose: 0,
      openingHours: ALWAYS_OPEN,
      closedDates: [],
      privacyContact: "",
      ...overrides,
    });
    const save = (body: object, token = adminToken) =>
      request(server).put("/api/shop/settings").set("Authorization", `Bearer ${token}`).send(body);

    beforeAll(() => {
      adminToken = adminSession;
    });

    afterAll(async () => {
      await save(settings()).expect(200);
    });

    it("tells the customer pages whether the salon takes walk-ins", async () => {
      const response = await request(server).get("/api/shop/status").set("x-shop-code", "SHOP123").expect(200);
      expect(response.body).toMatchObject({ isOpen: true, acceptsWalkIns: true, nextOpening: null });
      await request(server).get("/api/shop/status").expect(401);
    });

    it("lets only admins read and change the settings", async () => {
      const employee = await request(server)
        .post("/api/auth/login")
        .send({ email: "employee@e2e.test", password: process.env.EMPLOYEE_PASSWORD })
        .expect(201);
      const employeeToken = (employee.body as { token: string }).token;
      await request(server).get("/api/shop/settings").set("Authorization", `Bearer ${employeeToken}`).expect(403);
      await save(settings(), employeeToken).expect(403);

      const saved = await save(settings({ closedDates: ["2027-01-01", "2026-12-25"] })).expect(200);
      expect((saved.body as { closedDates: string[] }).closedDates).toEqual(["2026-12-25", "2027-01-01"]);
      const read = await request(server).get("/api/shop/settings").set("Authorization", `Bearer ${adminToken}`).expect(200);
      expect(read.body).toEqual(saved.body);
    });

    it("shows customers who to ask about their personal data", async () => {
      await save(settings({ privacyContact: " E2E-salong AS, post@e2e.test " })).expect(200);
      const status = await request(server).get("/api/shop/status").set("x-shop-code", "SHOP123").expect(200);
      expect(status.body).toMatchObject({ privacyContact: "E2E-salong AS, post@e2e.test" });

      const tooLong = await save(settings({ privacyContact: "x".repeat(201) })).expect(400);
      expect((tooLong.body as { message: string[] }).message).toEqual(["Kontakt for personvern er for lang"]);
    });

    it("explains bad opening hours in Norwegian", async () => {
      const backwards = await save(settings({ openingHours: { ...ALWAYS_OPEN, friday: { open: "17:00", close: "09:00" } } })).expect(400);
      expect((backwards.body as { message: string }).message).toBe("Fredag: Åpningstiden må være før stengetiden");

      const badFormat = await save(settings({ openingHours: { ...ALWAYS_OPEN, monday: { open: "9", close: "17:00" } } })).expect(400);
      expect((badFormat.body as { message: string[] }).message).toContain("Mandag: Åpningstiden har ugyldig format");
    });

    it("turns walk-ins away on a closed day and says when it opens", async () => {
      await save(settings({ closedDates: [osloDateString(new Date())] })).expect(200);

      const status = await request(server).get("/api/shop/status").set("x-shop-code", "SHOP123").expect(200);
      expect(status.body).toMatchObject({ isOpen: false, acceptsWalkIns: false });
      expect((status.body as { nextOpening: { time: string } }).nextOpening.time).toBe("00:00");

      process.env.PAYMENT_MODE = "in_salon";
      try {
        const refused = await request(server)
          .post("/api/queue")
          .set("x-shop-code", "SHOP123")
          .send({ serviceId: service.id, firstName: "Stengt" })
          .expect(409);
        expect((refused.body as { message: string }).message).toBe("Salongen er stengt nå");
      } finally {
        process.env.PAYMENT_MODE = "online";
      }
    });
  });

  describe("audit log", () => {
    interface AuditRow {
      id: string;
      occurredAt: string;
      actorId: string | null;
      action: string;
      targetType: string | null;
      targetId: string | null;
      outcome: string;
      ip: string | null;
    }
    const list = async (query = ""): Promise<{ items: AuditRow[]; total: number; page: number; pageSize: number }> => {
      const response = await request(server).get(`/api/audit-events${query}`).set(...bearer(adminSession)).expect(200);
      return response.body as { items: AuditRow[]; total: number; page: number; pageSize: number };
    };
    const latest = async (): Promise<AuditRow> => (await list("?pageSize=1")).items[0];
    const login = (body: object, ip: string) =>
      request(server).post("/api/auth/login").set("X-Forwarded-For", ip).send(body);
    const newBooking = async (firstName: string): Promise<string> => {
      const started = await startPayment({ serviceId: service.id, firstName }).expect(201);
      return (started.body as PaymentBody).booking.id;
    };
    let adminId: string;

    beforeAll(async () => {
      const profile = await request(server).get("/api/auth/profile").set(...bearer(adminSession)).expect(200);
      adminId = (profile.body as { id: string }).id;
    });

    it("is readable by admins only, one page at a time", async () => {
      await request(server).get("/api/audit-events").expect(401);
      const employee = await login({ email: "employee@e2e.test", password: process.env.EMPLOYEE_PASSWORD }, "198.51.100.1").expect(201);
      const { token } = employee.body as { token: string };
      await request(server).get("/api/audit-events").set(...bearer(token)).expect(403);

      const first = await list("?pageSize=2");
      const second = await list("?pageSize=2&page=2");
      expect(first).toMatchObject({ page: 1, pageSize: 2 });
      expect(first.total).toBeGreaterThan(4);
      expect(new Set([...first.items, ...second.items].map(({ id }) => id)).size).toBe(4);
      expect(first.items[0].occurredAt >= second.items[1].occurredAt).toBe(true);

      const bad = await request(server).get("/api/audit-events?pageSize=1000").set(...bearer(adminSession)).expect(400);
      expect((bad.body as { message: string[] }).message).toEqual(["Sidestørrelsen er for høy"]);
    });

    it("records sign-ins with their address, but never the email that was tried", async () => {
      await login({ email: "ukjent@e2e.test", password: "feil" }, "198.51.100.2").expect(401);
      expect(await latest()).toMatchObject({
        action: "login", outcome: "failure", actorId: null, targetId: null, ip: "198.51.100.2",
      });

      await login({ email: ADMIN.email, password: "feil" }, "198.51.100.3").expect(401);
      expect(await latest()).toMatchObject({
        action: "login", outcome: "failure", actorId: null, targetId: adminId, ip: "198.51.100.3",
      });
    });

    it("records who edited, cancelled and completed bookings", async () => {
      const bookingId = await newBooking("Revisjon");
      await request(server).put(`/api/bookings/${bookingId}`).set(...bearer(adminSession)).send({ notes: "Hemmelig notat" }).expect(200);
      expect(await latest()).toMatchObject({
        action: "booking.update", outcome: "success", actorId: adminId, targetType: "booking", targetId: bookingId, ip: null,
      });

      await request(server).put(`/api/bookings/${bookingId}/cancel`).set(...bearer(adminSession)).expect(200);
      expect(await latest()).toMatchObject({ action: "booking.cancel", actorId: adminId, targetId: bookingId });

      const order = await request(server)
        .put(`/api/bookings/${await newBooking("Ferdig")}/complete`)
        .set(...bearer(adminSession))
        .expect(200);
      expect(await latest()).toMatchObject({
        action: "order.create", actorId: adminId, targetType: "order", targetId: (order.body as { id: string }).id,
      });
    });

    it("records every kind of staff change", async () => {
      const email = `${randomUUID()}@e2e.test`;
      const created = await request(server)
        .post("/api/employees")
        .set(...bearer(adminSession))
        .send({ firstName: "Revi", lastName: "Sor", email, specializations: [] })
        .expect(201);
      const { employee, temporaryPassword } = created.body as { employee: { id: string }; temporaryPassword: string };
      const path = `/api/employees/${employee.id}`;
      await request(server).patch(path).set(...bearer(adminSession)).send({ isActive: false }).expect(200);
      await request(server).post(`${path}/restore`).set(...bearer(adminSession)).expect(201);

      const signedIn = await login({ email, password: temporaryPassword }, "198.51.100.4").expect(201);
      const enabled = await enableMfa((signedIn.body as { token: string }).token, temporaryPassword);
      await request(server)
        .post("/api/auth/mfa/disable")
        .set(...bearer(enabled.token))
        .send({ currentPassword: temporaryPassword })
        .expect(204);

      const { items } = await list("?pageSize=7");
      expect([...items].reverse().map(({ action, actorId, targetId }) => [action, actorId, targetId])).toEqual([
        ["employee.create", adminId, employee.id],
        ["employee.update", adminId, employee.id],
        ["employee.deactivate", adminId, employee.id],
        ["employee.restore", adminId, employee.id],
        ["login", null, enabled.id],
        ["mfa.enable", enabled.id, enabled.id],
        ["mfa.disable", enabled.id, enabled.id],
      ]);
    });

    it("holds no personal data", async () => {
      const text = JSON.stringify(await list("?pageSize=100"));
      expect(text).not.toMatch(/@|Hemmelig|Revi|\$2[aby]\$/);
    });

    it("undoes the change when it cannot be recorded", async () => {
      const bookingId = await newBooking("Uten spor");
      await dataSource.query(
        `ALTER TABLE audit_events ADD CONSTRAINT refuse_cancel CHECK (action <> 'booking.cancel') NOT VALID`,
      );
      try {
        await request(server).put(`/api/bookings/${bookingId}/cancel`).set(...bearer(adminSession)).expect(500);
      } finally {
        await dataSource.query(`ALTER TABLE audit_events DROP CONSTRAINT refuse_cancel`);
      }
      const [{ status }] = await dataSource.query<[{ status: string }]>(`SELECT status FROM bookings WHERE id = $1`, [bookingId]);
      expect(status).toBe("confirmed");
    });

    it("cannot be changed, and only events older than a year are deleted", async () => {
      const { total } = await list("?pageSize=1");
      const appendOnly = "audit_events is append-only";
      await expect(dataSource.query(`UPDATE audit_events SET outcome = 'success'`)).rejects.toThrow(appendOnly);
      await expect(dataSource.query(`DELETE FROM audit_events`)).rejects.toThrow(appendOnly);
      await expect(dataSource.query(`TRUNCATE audit_events`)).rejects.toThrow(appendOnly);

      await dataSource.query(
        `INSERT INTO audit_events (occurred_at, action, outcome) VALUES
          (now() - interval '366 days', 'login', 'failure'), (now() - interval '364 days', 'login', 'failure')`,
      );
      await expect(app.get(AuditRetentionService).deleteOldEvents()).resolves.toBe(1);
      expect((await list("?pageSize=1")).total).toBe(total + 1);
    });
  });

  describe("rate limiting", () => {
    it("answers 429 with a Norwegian message after too many logins", async () => {
      let limited: request.Response | undefined;
      for (let i = 0; i < 12 && !limited; i++) {
        const response = await request(server).post("/api/auth/login").set("X-Forwarded-For", "198.51.100.9").send({});
        if (response.status === 429) limited = response;
      }
      expect(limited).toBeDefined();
      expect((limited?.body as { message: string }).message).toContain("For mange");
    });
  });

  describe("walk-in retention", () => {
    it("anonymises old walk-ins and keeps their bookings", async () => {
      const started = await startPayment({
        serviceId: service.id,
        firstName: "Gammel",
        phoneNumber: "+47 400 00 001",
      }).expect(201);
      const bookingId = (started.body as PaymentBody).booking.id;
      const [{ customerId }] = await dataSource.query<[{ customerId: string }]>(
        `SELECT customer_id AS "customerId" FROM bookings WHERE id = $1`,
        [bookingId],
      );
      await dataSource.query(`UPDATE users SET "createdAt" = now() - interval '31 days' WHERE id = $1`, [customerId]);

      await dataSource.query(`UPDATE bookings SET notes = 'Kari har eksem', "cancellationReason" = 'Syk' WHERE id = $1`, [bookingId]);
      const recent = await startPayment({ serviceId: service.id, firstName: "Fersk" })
        .set("X-Forwarded-For", "198.51.100.10") // its own rate-limit allowance
        .expect(201);
      const recentId = (recent.body as PaymentBody).booking.id;
      const written = async (id: string): Promise<unknown> => {
        const [row] = await dataSource.query<unknown[]>(
          `SELECT notes, "cancellationReason" AS reason FROM bookings WHERE id = $1`,
          [id],
        );
        return row;
      };

      const anonymised = await app.get(WalkInRetentionService).anonymiseOldWalkIns();

      expect(anonymised).toBe(1);
      const [customer] = await dataSource.query<[{ firstName: string; phoneNumber: string | null; email: string }]>(
        `SELECT "firstName", "phoneNumber", email FROM users WHERE id = $1`,
        [customerId],
      );
      expect(customer).toEqual({ firstName: "Anonym", phoneNumber: null, email: `anonym_${customerId}@temp.com` });
      const [{ count }] = await dataSource.query<[{ count: string }]>(
        `SELECT count(*) FROM bookings WHERE id = $1`,
        [bookingId],
      );
      expect(count).toBe("1");
      expect(await written(bookingId)).toEqual({ notes: null, reason: null });
      expect(await written(recentId)).toMatchObject({ notes: expect.stringContaining("Drop-in fra") as string });

      // A note added after the name is gone does not stay either.
      await dataSource.query(`UPDATE bookings SET notes = 'Ringte igjen' WHERE id = $1`, [bookingId]);
      await expect(app.get(WalkInRetentionService).anonymiseOldWalkIns()).resolves.toBe(0);
      expect(await written(bookingId)).toEqual({ notes: null, reason: null });
      // Recent walk-ins and staff are untouched.
      const [{ named }] = await dataSource.query<[{ named: string }]>(
        `SELECT count(*) AS named FROM users WHERE "firstName" <> 'Anonym'`,
      );
      expect(Number(named)).toBeGreaterThan(1);
    });
  });

  describe("schema", () => {
    it("stores every timestamp with a time zone", async () => {
      const rows = await dataSource.query<{ column: string }[]>(
        `SELECT table_name || '.' || column_name AS column FROM information_schema.columns
         WHERE table_schema = 'public' AND data_type = 'timestamp without time zone'`,
      );
      expect(rows).toEqual([]);
    });
  });
});
