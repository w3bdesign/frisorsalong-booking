import { AppService } from "./app.service";

describe("AppService", () => {
  it("returns a welcome message pointing to the API docs", () => {
    const service = new AppService();

    const message = service.getHello();

    expect(message).toContain("Welcome to the Hair Salon Booking API");
    expect(message).toContain("/api-docs");
  });
});
