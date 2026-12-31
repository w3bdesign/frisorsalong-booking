import { BadRequestException, Body, Controller, Get, Put, Req, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiHeader, ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import { ShopsService } from "./shops.service";
import { RequestWithShop, ShopCodeGuard } from "./guards/shop-code.guard";
import { ShopSettingsDto, ShopStatusDto, UpdateShopSettingsDto } from "./dto/shop-settings.dto";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { RolesGuard } from "../auth/guards/roles.guard";
import { Roles } from "../auth/decorators/roles.decorator";
import { GetUser } from "../auth/decorators/get-user.decorator";
import { User, UserRole } from "../users/entities/user.entity";

@ApiTags("shop")
@Controller("shop")
export class ShopsController {
  constructor(private readonly shopsService: ShopsService) {}

  /** Public: the customer pages show "Stengt – åpner …" instead of the form when closed. */
  @Get("status")
  @UseGuards(ShopCodeGuard)
  @ApiOperation({ summary: "Whether the salon is open and takes walk-ins now" })
  @ApiHeader({ name: "x-shop-code", required: true })
  @ApiOkResponse({ type: ShopStatusDto })
  status(@Req() request: RequestWithShop): ShopStatusDto {
    if (!request.shop) {
      throw new BadRequestException("Salonginformasjon mangler");
    }
    return this.shopsService.statusOf(request.shop);
  }

  @Get("settings")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Salon name, daily limit and opening hours (admin only)" })
  @ApiOkResponse({ type: ShopSettingsDto })
  settings(): Promise<ShopSettingsDto> {
    return this.shopsService.getSettings();
  }

  @Put("settings")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Save all salon settings at once (admin only)" })
  @ApiOkResponse({ type: ShopSettingsDto })
  updateSettings(@Body() dto: UpdateShopSettingsDto, @GetUser() user: User): Promise<ShopSettingsDto> {
    return this.shopsService.updateSettings(dto, user.id);
  }
}
