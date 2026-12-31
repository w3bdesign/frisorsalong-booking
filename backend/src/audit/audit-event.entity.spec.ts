import { getMetadataArgsStorage } from "typeorm";
import { AuditEvent } from "./audit-event.entity";

describe("AuditEvent", () => {
  it("has no column for names, emails or changed values, and no foreign keys", () => {
    const storage = getMetadataArgsStorage();
    const columns = storage.columns.filter(({ target }) => target === AuditEvent);

    expect(new Set(columns.map(({ propertyName }) => propertyName))).toEqual(
      new Set(["id", "occurredAt", "actorId", "action", "targetType", "targetId", "outcome", "ip"]),
    );
    expect(storage.relations.filter(({ target }) => target === AuditEvent)).toEqual([]);
  });

  it("takes its time from the database", () => {
    const column = getMetadataArgsStorage().columns.find(
      ({ target, propertyName }) => target === AuditEvent && propertyName === "occurredAt",
    );
    expect((column?.options.default as () => string)()).toBe("clock_timestamp()");
  });
});
