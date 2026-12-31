import { ApiProperty } from "@nestjs/swagger";
import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from "class-validator";
import { DayName } from "../../config/time";
import { OpeningHours, OpeningStatus } from "../opening-hours";

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

export class DayHoursDto {
  @ApiProperty({ example: "09:00" })
  @Matches(TIME)
  open!: string;

  @ApiProperty({ example: "17:00" })
  @Matches(TIME)
  close!: string;
}

/** Hours per weekday; a missing or null day is closed. */
export class OpeningHoursDto implements Partial<Record<DayName, DayHoursDto | null>> {
  @ApiProperty({ type: DayHoursDto, nullable: true })
  @IsOptional() @ValidateNested() @Type(() => DayHoursDto)
  monday?: DayHoursDto | null;

  @ApiProperty({ type: DayHoursDto, nullable: true })
  @IsOptional() @ValidateNested() @Type(() => DayHoursDto)
  tuesday?: DayHoursDto | null;

  @ApiProperty({ type: DayHoursDto, nullable: true })
  @IsOptional() @ValidateNested() @Type(() => DayHoursDto)
  wednesday?: DayHoursDto | null;

  @ApiProperty({ type: DayHoursDto, nullable: true })
  @IsOptional() @ValidateNested() @Type(() => DayHoursDto)
  thursday?: DayHoursDto | null;

  @ApiProperty({ type: DayHoursDto, nullable: true })
  @IsOptional() @ValidateNested() @Type(() => DayHoursDto)
  friday?: DayHoursDto | null;

  @ApiProperty({ type: DayHoursDto, nullable: true })
  @IsOptional() @ValidateNested() @Type(() => DayHoursDto)
  saturday?: DayHoursDto | null;

  @ApiProperty({ type: DayHoursDto, nullable: true })
  @IsOptional() @ValidateNested() @Type(() => DayHoursDto)
  sunday?: DayHoursDto | null;
}

/** Everything the admin can change on the "Innstillinger" page (the whole set is saved at once). */
export class UpdateShopSettingsDto {
  @ApiProperty({ example: "Frisørsalong" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  shopName!: string;

  @ApiProperty({ example: 100, description: "Walk-ins per day, an abuse limit for the public queue" })
  @IsInt()
  @Min(1)
  @Max(1000)
  dailyBookingLimit!: number;

  @ApiProperty({ example: 30 })
  @IsInt()
  @Min(0)
  @Max(240)
  lastJoinMinutesBeforeClose!: number;

  @ApiProperty({ type: OpeningHoursDto })
  @IsObject()
  @ValidateNested()
  @Type(() => OpeningHoursDto)
  openingHours!: OpeningHoursDto;

  @ApiProperty({ type: [String], example: ["2026-12-24", "2026-12-25"] })
  @IsArray()
  @ArrayMaxSize(366)
  @Matches(DATE, { each: true })
  closedDates!: string[];

  @ApiProperty({ example: "Frisørsalong AS, post@salongen.no", description: "Shown on the public privacy page; may be empty" })
  @IsString()
  @MaxLength(200)
  privacyContact!: string;
}

export class ShopSettingsDto {
  @ApiProperty() shopName!: string;
  @ApiProperty() dailyBookingLimit!: number;
  @ApiProperty() lastJoinMinutesBeforeClose!: number;
  @ApiProperty({ type: OpeningHoursDto }) openingHours!: OpeningHours;
  @ApiProperty({ type: [String] }) closedDates!: string[];
  @ApiProperty() privacyContact!: string;
}

class NextOpeningDto {
  @ApiProperty({ example: "2026-02-10" }) date!: string;
  @ApiProperty({ example: "tuesday" }) weekday!: DayName;
  @ApiProperty({ example: "09:00" }) time!: string;
}

/** Public: whether customers can join the queue now, for the customer pages. */
export class ShopStatusDto implements OpeningStatus {
  @ApiProperty() shopName!: string;
  @ApiProperty() privacyContact!: string;
  @ApiProperty({ type: OpeningHoursDto }) openingHours!: OpeningHours;
  @ApiProperty() isOpen!: boolean;
  @ApiProperty() acceptsWalkIns!: boolean;
  @ApiProperty({ nullable: true, type: String, example: "17:00" }) closesAt!: string | null;
  @ApiProperty({ nullable: true, type: String, example: "16:30" }) joinUntil!: string | null;
  @ApiProperty({ nullable: true, type: NextOpeningDto }) nextOpening!: NextOpeningDto | null;
}
