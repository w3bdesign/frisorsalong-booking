import { Controller, Get, INestApplication, Logger, NotFoundException } from "@nestjs/common";
import { APP_FILTER } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import type { Server } from "node:http";
import request from "supertest";
import { UNEXPECTED_ERROR_MESSAGE, UnexpectedErrorFilter } from "./unexpected-error.filter";

@Controller()
class ThrowingController {
  @Get("http")
  http(): never {
    throw new NotFoundException("Fant ikke tjenesten");
  }

  @Get("error")
  error(): never {
    throw new Error('relation "secret_table" does not exist');
  }

  @Get("string")
  string(): never {
    // eslint-disable-next-line @typescript-eslint/only-throw-error -- a non-Error throw is what this test covers
    throw "boom";
  }
}

describe("UnexpectedErrorFilter", () => {
  let app: INestApplication;
  let server: Server;
  let logError: jest.SpyInstance;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [ThrowingController],
      providers: [{ provide: APP_FILTER, useClass: UnexpectedErrorFilter }],
    }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    await app.init();
    server = app.getHttpServer() as Server;
  });

  beforeEach(() => {
    logError = jest.spyOn(Logger.prototype, "error").mockImplementation(() => undefined);
  });

  afterEach(() => {
    logError.mockRestore();
  });

  afterAll(async () => {
    await app.close();
  });

  it("passes HTTP errors through unchanged", async () => {
    const response = await request(server).get("/http").expect(404);
    expect(response.body).toMatchObject({ message: "Fant ikke tjenesten" });
    expect(logError).not.toHaveBeenCalled();
  });

  it("hides unexpected errors behind a Norwegian 500 and logs the details", async () => {
    const response = await request(server).get("/error").expect(500);
    expect(response.body).toMatchObject({ message: UNEXPECTED_ERROR_MESSAGE });
    expect(JSON.stringify(response.body)).not.toContain("secret_table");
    expect(logError).toHaveBeenCalledWith("Unhandled error", expect.stringContaining("secret_table"));
  });

  it("handles thrown values that are not Error objects", async () => {
    const response = await request(server).get("/string").expect(500);
    expect(response.body).toMatchObject({ message: UNEXPECTED_ERROR_MESSAGE });
    expect(logError).toHaveBeenCalledWith("Unhandled error", "boom");
  });
});
