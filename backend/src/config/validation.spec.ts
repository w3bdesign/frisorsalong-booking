import { ArgumentMetadata, BadRequestException, ValidationError } from "@nestjs/common";
import { IsNotEmpty, IsString, IsUUID, MaxLength } from "class-validator";
import {
  INVALID_ID_MESSAGE,
  createValidationPipe,
  norwegianValidationMessages,
  parseUuid,
} from "./validation";

const error = (
  property: string,
  constraints?: Record<string, string>,
  children: ValidationError[] = [],
): ValidationError => ({ property, constraints, children });

class SampleDto {
  @IsNotEmpty()
  @IsUUID()
  serviceId!: string;

  @IsString()
  @MaxLength(5)
  firstName!: string;
}

const bodyOf = (metatype: ArgumentMetadata["metatype"]): ArgumentMetadata => ({
  type: "body",
  metatype,
});

const messagesOf = async (promise: Promise<unknown>): Promise<string[]> => {
  const thrown = await promise.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect(thrown).toBeInstanceOf(BadRequestException);
  return (thrown as BadRequestException).getResponse() as unknown as string[] &
    ReturnType<BadRequestException["getResponse"]>;
};

describe("norwegianValidationMessages", () => {
  it("names the field in Norwegian and describes the rule", () => {
    expect(
      norwegianValidationMessages([
        error("firstName", { isNotEmpty: "x" }),
        error("serviceId", { isUuid: "x" }),
      ]),
    ).toEqual(["Fornavn må fylles ut", "Tjeneste må være en gyldig ID"]);
  });

  it("uses field-specific wording where it exists", () => {
    expect(
      norwegianValidationMessages([
        error("email", { isEmail: "x" }),
        error("newPassword", { isString: "x", minLength: "x" }),
      ]),
    ).toEqual([
      "Vennligst oppgi en gyldig e-postadresse",
      "Det nye passordet må være tekst",
      "Det nye passordet må være minst 15 tegn langt",
    ]);
  });

  it("falls back to the field path and a generic rule for unknown names", () => {
    expect(
      norwegianValidationMessages([error("hacker", { whitelistValidation: "x", somethingNew: "x" })]),
    ).toEqual(["hacker er ikke et tillatt felt", "hacker er ugyldig"]);
  });

  it("flattens nested errors and uses the dotted path for unlabelled fields", () => {
    expect(
      norwegianValidationMessages([
        error("settings", undefined, [error("extra", { isArray: "x" })]),
      ]),
    ).toEqual(["settings.extra må være en liste"]);
  });

  it("says which day a nested opening-hours error belongs to", () => {
    expect(
      norwegianValidationMessages([
        error("openingHours", undefined, [error("monday", undefined, [error("open", { matches: "x" })])]),
        error("availability", undefined, [error("monday", { isArray: "x" })]),
      ]),
    ).toEqual(["Mandag: Åpningstiden har ugyldig format", "Tilgjengelighet: Mandag må være en liste"]);
  });
});

describe("createValidationPipe", () => {
  const pipe = createValidationPipe();

  it("rejects invalid bodies with Norwegian messages", async () => {
    const response = await messagesOf(
      pipe.transform({ serviceId: "", firstName: "Kristoffer", extra: 1 }, bodyOf(SampleDto)),
    );
    expect(response).toMatchObject({
      message: [
        "extra er ikke et tillatt felt",
        "Tjeneste må være en gyldig ID",
        "Tjeneste må fylles ut",
        "Fornavn er for lang",
      ],
    });
  });

  it("passes valid bodies through as DTO instances", async () => {
    const valid = { serviceId: "8f5d2a4e-1c3b-4a6d-9e8f-0a1b2c3d4e5f", firstName: "Ola" };
    await expect(pipe.transform(valid, bodyOf(SampleDto))).resolves.toBeInstanceOf(SampleDto);
  });
});

describe("parseUuid", () => {
  const metadata: ArgumentMetadata = { type: "param", data: "id" };

  it("rejects anything that is not a UUID with a Norwegian message", async () => {
    const response = await messagesOf(parseUuid().transform("abc", metadata));
    expect(response).toMatchObject({ message: INVALID_ID_MESSAGE });
  });

  it("accepts a UUID", async () => {
    const id = "8f5d2a4e-1c3b-4a6d-9e8f-0a1b2c3d4e5f";
    await expect(parseUuid().transform(id, metadata)).resolves.toBe(id);
  });
});
