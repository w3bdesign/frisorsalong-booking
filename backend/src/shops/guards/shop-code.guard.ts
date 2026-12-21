import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
  HttpException,
} from "@nestjs/common";
import { ShopsService } from "../shops.service";
import { Request } from "express";
import { ShopCode } from "../entities/shop-code.entity";

// Extend Express Request to include shop property
/** A request that passed ShopCodeGuard carries the validated shop. */
export interface RequestWithShop extends Request {
  shop?: ShopCode;
}

@Injectable()
export class ShopCodeGuard implements CanActivate {
  constructor(private readonly shopsService: ShopsService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request: RequestWithShop = context.switchToHttp().getRequest();
    const shopCode = this.getShopCodeFromHeaders(request);

    if (!shopCode) {
      throw new UnauthorizedException("Salongkode mangler");
    }

    try {
      // Validate shop code and check rate limits
      const shop = await this.shopsService.validateShopCode(shopCode);

      // Add shop info to request for use in controllers
      request.shop = shop;

      return true;
    } catch (error) {
      // The service's own HTTP errors (e.g. the daily limit) carry Norwegian messages; anything else is hidden.
      if (error instanceof HttpException) {
        throw error;
      }
      throw new UnauthorizedException("Ugyldig salongkode");
    }
  }

  private getShopCodeFromHeaders(request: RequestWithShop): string | undefined {
    const header = request.headers["x-shop-code"];
    if (Array.isArray(header)) {
      return header[0];
    }
    return header;
  }
}
