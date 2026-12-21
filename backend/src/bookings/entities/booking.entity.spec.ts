import { getMetadataArgsStorage } from "typeorm";
import { Booking, BookingStatus } from "./booking.entity";
import { User } from "../../users/entities/user.entity";
import { Employee } from "../../employees/entities/employee.entity";
import { Service } from "../../services/entities/service.entity";

function relationTarget(propertyName: string): unknown {
  const relation = getMetadataArgsStorage().relations.find(
    (r) => r.target === Booking && r.propertyName === propertyName,
  );
  if (!relation || typeof relation.type !== "function") {
    throw new Error(`No relation ${propertyName} on Booking`);
  }
  return (relation.type as () => unknown)();
}

describe("Booking entity", () => {
  it.each([
    ["customer", User],
    ["employee", Employee],
    ["service", Service],
  ])("maps %s as a required many-to-one relation to the right entity", (propertyName, target) => {
    const relation = getMetadataArgsStorage().relations.find(
      (r) => r.target === Booking && r.propertyName === propertyName,
    );

    expect(relation?.relationType).toBe("many-to-one");
    expect(relation?.options.nullable).toBe(false);
    expect(relationTarget(propertyName)).toBe(target);
  });

  it("uses snake_case join columns for its relations", () => {
    const joinColumns = getMetadataArgsStorage()
      .joinColumns.filter((j) => j.target === Booking)
      .map((j) => [j.propertyName, j.name]);

    expect(joinColumns).toEqual(
      expect.arrayContaining([
        ["customer", "customer_id"],
        ["employee", "employee_id"],
        ["service", "service_id"],
      ]),
    );
  });

  it("exposes the booking status values used by the API", () => {
    expect(Object.values(BookingStatus)).toEqual([
      "awaiting_payment",
      "pending",
      "confirmed",
      "cancelled",
      "completed",
      "no_show",
    ]);
  });
});
