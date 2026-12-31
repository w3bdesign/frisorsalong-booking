import { ExecutionContext, Type } from "@nestjs/common";
import { ROUTE_ARGS_METADATA } from "@nestjs/common/constants";
import { GetUser } from "./get-user.decorator";
import { User, UserRole } from "../../users/entities/user.entity";
import { Request } from "express";

interface RequestWithUser extends Request {
  user?: User;
}

describe("GetUser", () => {
  const mockUser: User = {
    id: "user-1",
    email: "test@example.com",
    firstName: "Test",
    lastName: "User",
    password: "hashed_password",
    role: UserRole.CUSTOMER,
    phoneNumber: null,
    tokenVersion: 0,
    mustChangePassword: false,
    createdAt: new Date(),
    updatedAt: new Date(),
    async validatePassword(): Promise<boolean> {
      await Promise.resolve();
      return true;
    },
    async hashPassword(): Promise<void> {
      await Promise.resolve();
    },
  };

  // Read the real factory Nest registered for the decorator
  type DecoratorFactory = (data: unknown, ctx: ExecutionContext) => User;
  const decoratorFunction: DecoratorFactory = (() => {
    class TestController {
      handler(@GetUser() _user: User): void {
        // Only the parameter decorator is under test.
      }
    }
    const args = Reflect.getMetadata(
      ROUTE_ARGS_METADATA,
      TestController,
      "handler",
    ) as Record<string, { factory: DecoratorFactory }>;
    return Object.values(args)[0].factory;
  })();

  function createMockExecutionContext(
    request: Partial<RequestWithUser>
  ): ExecutionContext {
    // Cast the mock implementations to their respective interfaces
    const mockHttpContext = {
      getRequest: <T>() => request as T,
      getResponse: <T>() => ({}) as T,
      getNext: <T>() => (() => undefined) as T,
    };

    const mockRpcContext = {
      getData: <T>() => ({}) as T,
      getContext: <T>() => ({}) as T,
    };

    const mockWsContext = {
      getData: <T>() => ({}) as T,
      getClient: <T>() => ({}) as T,
      getPattern: () => "",
    };

    const mockExecutionContext = {
      switchToHttp: () => mockHttpContext,
      switchToRpc: () => mockRpcContext,
      switchToWs: () => mockWsContext,
      getType: () => "http",
      getClass: () => Object as Type<unknown>,
      getHandler: () => () => undefined,
      getArgs: () => [],
      getArgByIndex: () => null,
    } as ExecutionContext;

    return mockExecutionContext;
  }

  it("should extract user from request", () => {
    const mockContext = createMockExecutionContext({ user: mockUser });

    const result = decoratorFunction(undefined, mockContext);

    expect(result).toEqual(mockUser);
  });

  it("should throw when the request has no user", () => {
    const mockContext = createMockExecutionContext({});

    expect(() => decoratorFunction(undefined, mockContext)).toThrow(
      "User not found in request",
    );
  });

  it("should ignore data parameter", () => {
    const mockContext = createMockExecutionContext({ user: mockUser });

    const result = decoratorFunction("some-data", mockContext);

    expect(result).toEqual(mockUser);
  });

  it("should be defined", () => {
    expect(GetUser).toBeDefined();
  });
});
