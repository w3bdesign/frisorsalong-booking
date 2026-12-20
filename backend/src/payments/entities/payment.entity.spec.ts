import { getMetadataArgsStorage } from "typeorm";
import { Payment, decimalTransformer } from "./payment.entity";
import { Booking } from "../../bookings/entities/booking.entity";

describe("Payment entity", () => {
  it("belongs to a booking and is deleted with it", () => {
    const relation = getMetadataArgsStorage().relations.find(
      (r) => r.target === Payment && r.propertyName === "booking",
    );
    if (!relation || typeof relation.type !== "function") {
      throw new Error("No booking relation on Payment");
    }

    expect(relation.relationType).toBe("many-to-one");
    expect(relation.options).toEqual(
      expect.objectContaining({ nullable: false, onDelete: "CASCADE" }),
    );
    expect((relation.type as () => unknown)()).toBe(Booking);
  });

  describe("decimalTransformer", () => {
    it("writes numbers unchanged", () => {
      expect(decimalTransformer.to(149.5)).toBe(149.5);
    });

    it("reads numeric strings as numbers and keeps null", () => {
      expect(decimalTransformer.from("149.50")).toBe(149.5);
      expect(decimalTransformer.from(null)).toBeNull();
    });
  });
});
