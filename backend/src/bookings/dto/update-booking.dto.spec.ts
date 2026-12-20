import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { UpdateBookingDto } from "./update-booking.dto";
import { BookingStatus } from "../entities/booking.entity";

describe("UpdateBookingDto", () => {
  it("lower-cases the status so upper-case input validates", async () => {
    const dto = plainToInstance(UpdateBookingDto, { status: "CONFIRMED" });

    expect(dto.status).toBe(BookingStatus.CONFIRMED);
    expect(await validate(dto)).toHaveLength(0);
  });

  it("leaves a missing status untouched", async () => {
    const dto = plainToInstance(UpdateBookingDto, { notes: "Ring først" });

    expect(dto.status).toBeUndefined();
    expect(await validate(dto)).toHaveLength(0);
  });

  it("passes non-string status values through so validation rejects them", async () => {
    const dto = plainToInstance(UpdateBookingDto, { status: 42 });

    expect(dto.status).toBe(42);
    const errors = await validate(dto);
    expect(errors.map((e) => e.property)).toEqual(["status"]);
  });

  it("rejects an unknown status", async () => {
    const dto = plainToInstance(UpdateBookingDto, { status: "archived" });

    const errors = await validate(dto);

    expect(errors.map((e) => e.property)).toEqual(["status"]);
  });

  it("accepts the admin form's read-only display fields under the API's strict validation", async () => {
    // The admin edit form sends the whole row back; this used to fail with
    // "property id should not exist" under forbidNonWhitelisted.
    const dto = plainToInstance(UpdateBookingDto, {
      id: "booking-1",
      customerName: "Kari",
      employeeName: "Ola",
      serviceName: "Klipp",
      notes: "Hei",
    });

    await expect(
      validate(dto, { whitelist: true, forbidNonWhitelisted: true }),
    ).resolves.toHaveLength(0);
  });

  it("rejects a malformed start time", async () => {
    const dto = plainToInstance(UpdateBookingDto, { startTime: "tomorrow" });

    const errors = await validate(dto);

    expect(errors.map((e) => e.property)).toEqual(["startTime"]);
  });
});
