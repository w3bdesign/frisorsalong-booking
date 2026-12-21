import {
  BadRequestException,
  ParseUUIDPipe,
  ValidationError,
  ValidationPipe,
} from "@nestjs/common";

/**
 * Request validation with Norwegian messages. class-validator's defaults are
 * English ("firstName must be a string") and the frontend shows the backend's
 * message as-is, so every validation error is rewritten here as
 * "<field> <rule>", for example "Fornavn må fylles ut".
 */

const FIELD_LABELS: Readonly<Partial<Record<string, string>>> = {
  availability: "Tilgjengelighet",
  cancellationReason: "Årsak til avbestilling",
  customerId: "Kunde",
  email: "E-postadressen",
  employeeId: "Ansatt",
  firstName: "Fornavn",
  isActive: "Aktiv",
  lastName: "Etternavn",
  notes: "Notater",
  password: "Passordet",
  phoneNumber: "Telefonnummeret",
  serviceId: "Tjeneste",
  specializations: "Spesialiseringer",
  startTime: "Starttid",
  status: "Status",
};

const RULES: Readonly<Partial<Record<string, string>>> = {
  isArray: "må være en liste",
  isBoolean: "må være sann eller usann",
  isDateString: "må være en gyldig dato",
  isEmail: "må være en gyldig e-postadresse",
  isEnum: "har en ugyldig verdi",
  isNotEmpty: "må fylles ut",
  isObject: "må være et objekt",
  isString: "må være tekst",
  isUuid: "må være en gyldig ID",
  matches: "har ugyldig format",
  maxLength: "er for lang",
  minLength: "er for kort",
  whitelistValidation: "er ikke et tillatt felt",
};

/** Field-specific wording where the generic rule is too vague. */
const OVERRIDES: Readonly<Partial<Record<string, string>>> = {
  "email.isEmail": "Vennligst oppgi en gyldig e-postadresse",
  "password.minLength": "Passordet må være minst 8 tegn langt",
};

export const INVALID_ID_MESSAGE = "Ugyldig ID";

function messagesFor(error: ValidationError, path: string[]): string[] {
  const fieldPath = [...path, error.property];
  const own = Object.keys(error.constraints ?? {}).map((rule) => {
    const override = OVERRIDES[`${error.property}.${rule}`];
    if (override) return override;
    const label = FIELD_LABELS[error.property] ?? fieldPath.join(".");
    return `${label} ${RULES[rule] ?? "er ugyldig"}`;
  });
  const nested = (error.children ?? []).flatMap((child) => messagesFor(child, fieldPath));
  return [...own, ...nested];
}

/** Flattens class-validator errors (including nested ones) into Norwegian messages. */
export function norwegianValidationMessages(errors: ValidationError[]): string[] {
  return errors.flatMap((error) => messagesFor(error, []));
}

/** The app-wide validation pipe; the e2e tests use the same one. */
export function createValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    whitelist: true,
    transform: true,
    forbidNonWhitelisted: true,
    transformOptions: { enableImplicitConversion: true },
    validationError: { target: false, value: false },
    exceptionFactory: (errors) => new BadRequestException(norwegianValidationMessages(errors)),
  });
}

/** ParseUUIDPipe with a Norwegian error instead of "Validation failed (uuid is expected)". */
export function parseUuid(): ParseUUIDPipe {
  return new ParseUUIDPipe({ exceptionFactory: () => new BadRequestException(INVALID_ID_MESSAGE) });
}
