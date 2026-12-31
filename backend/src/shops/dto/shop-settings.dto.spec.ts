import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { UpdateShopSettingsDto } from "./shop-settings.dto";

const valid = {
  shopName: "Frisørsalong",
  dailyBookingLimit: 100,
  lastJoinMinutesBeforeClose: 30,
  openingHours: {
    monday: { open: "09:00", close: "17:00" },
    tuesday: { open: "09:00", close: "17:00" },
    wednesday: { open: "09:00", close: "17:00" },
    thursday: { open: "09:00", close: "17:00" },
    friday: { open: "09:00", close: "17:00" },
    saturday: { open: "10:00", close: "15:00" },
    sunday: null,
  },
  closedDates: ["2026-12-24"],
  privacyContact: "",
};

const errorsFor = (body: object) => validate(plainToInstance(UpdateShopSettingsDto, body));

describe("UpdateShopSettingsDto", () => {
  it("accepts a full week of settings", async () => {
    await expect(errorsFor(valid)).resolves.toHaveLength(0);
  });

  it("checks every day's times", async () => {
    const errors = await errorsFor({
      ...valid,
      openingHours: { ...valid.openingHours, friday: { open: "9", close: "25:00" } },
    });
    const friday = errors[0].children?.find((child) => child.property === "friday");
    expect(friday?.children?.map((child) => child.property)).toEqual(["open", "close"]);
  });

  it("checks the dates and the numbers", async () => {
    const errors = await errorsFor({ ...valid, closedDates: ["24.12.2026"], dailyBookingLimit: 0, lastJoinMinutesBeforeClose: 1.5 });
    expect(errors.map((error) => error.property).sort((a, b) => a.localeCompare(b))).toEqual(["closedDates", "dailyBookingLimit", "lastJoinMinutesBeforeClose"]);
  });
});
