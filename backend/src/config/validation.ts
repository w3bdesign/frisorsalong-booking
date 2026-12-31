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
  challengeToken: "Innloggingen",
  close: "Stengetiden",
  closedDates: "Stengte dager",
  code: "Koden",
  dailyBookingLimit: "Den daglige grensen",
  currentPassword: "Nåværende passord",
  customerId: "Kunde",
  email: "E-postadressen",
  employeeId: "Ansatt",
  firstName: "Fornavn",
  isActive: "Aktiv",
  lastJoinMinutesBeforeClose: "Siste innsjekk før stenging",
  lastName: "Etternavn",
  newPassword: "Det nye passordet",
  notes: "Notater",
  open: "Åpningstiden",
  openingHours: "Åpningstidene",
  page: "Sidetallet",
  pageSize: "Sidestørrelsen",
  password: "Passordet",
  phoneNumber: "Telefonnummeret",
  serviceId: "Tjeneste",
  shopName: "Salongnavnet",
  specializations: "Spesialiseringer",
  startTime: "Starttid",
  status: "Status",
  monday: "Mandag",
  tuesday: "Tirsdag",
  wednesday: "Onsdag",
  thursday: "Torsdag",
  friday: "Fredag",
  saturday: "Lørdag",
  sunday: "Søndag",
};

const RULES: Readonly<Partial<Record<string, string>>> = {
  arrayMaxSize: "har for mange verdier",
  isArray: "må være en liste",
  isBoolean: "må være sann eller usann",
  isDateString: "må være en gyldig dato",
  isEmail: "må være en gyldig e-postadresse",
  isEnum: "har en ugyldig verdi",
  isInt: "må være et heltall",
  isNotEmpty: "må fylles ut",
  isObject: "må være et objekt",
  isString: "må være tekst",
  isUuid: "må være en gyldig ID",
  matches: "har ugyldig format",
  max: "er for høy",
  maxLength: "er for lang",
  min: "er for lav",
  minLength: "er for kort",
  nestedValidation: "har ugyldig innhold",
  whitelistValidation: "er ikke et tillatt felt",
};

/** Field-specific wording where the generic rule is too vague. */
const OVERRIDES: Readonly<Partial<Record<string, string>>> = {
  "email.isEmail": "Vennligst oppgi en gyldig e-postadresse",
  "password.minLength": "Passordet må være minst 15 tegn langt",
  "password.maxLength": "Passordet kan være høyst 72 tegn langt",
  "currentPassword.minLength": "Skriv inn det nåværende passordet",
  "newPassword.minLength": "Det nye passordet må være minst 15 tegn langt",
  "newPassword.maxLength": "Det nye passordet kan være høyst 72 tegn langt",
};

export const INVALID_ID_MESSAGE = "Ugyldig ID";

/** The closest enclosing field with a label, e.g. "Mandag" for openingHours.monday.open. */
function nearestLabel(path: string[]): string | undefined {
  // Innermost first. findLast would read better, but it is ES2023 and the
  // backend compiles for ES2022.
  return [...path]
    .reverse()
    .map((property) => FIELD_LABELS[property])
    .find((label) => label !== undefined);
}

function messagesFor(error: ValidationError, path: string[]): string[] {
  const fieldPath = [...path, error.property];
  const own = Object.keys(error.constraints ?? {}).map((rule) => {
    const override = OVERRIDES[`${error.property}.${rule}`];
    if (override) return override;
    const label = FIELD_LABELS[error.property];
    const message = `${label ?? fieldPath.join(".")} ${RULES[rule] ?? "er ugyldig"}`;
    // Nested fields say where they are: "Mandag: Åpningstiden har ugyldig format".
    const context = label ? nearestLabel(path) : undefined;
    return context ? `${context}: ${message}` : message;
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
