import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { setActivePinia, createPinia } from "pinia";
import { useAuthStore } from "../auth";
import { AxiosError, AxiosHeaders } from "axios";

const { mockPost, mockGet } = vi.hoisted(() => ({
  mockPost: vi.fn(),
  mockGet: vi.fn(),
}));

vi.mock("@/lib/api", () => {
  return {
    default: {
      post: mockPost,
      get: mockGet,
      interceptors: {
        request: { use: vi.fn() },
        response: { use: vi.fn() },
      },
    },
  };
});

describe("Auth Store", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    localStorage.clear();
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("Initial State", () => {
    it("should have correct initial state", () => {
      const store = useAuthStore();
      expect(store.token).toBeNull();
      expect(store.user).toBeNull();
      expect(store.isAuthenticated).toBeFalsy();
      expect(store.error).toBeNull();
      expect(store.isLoading).toBeFalsy();
    });

    it("should initialize with token from localStorage", () => {
      localStorage.setItem("admin_token", "test-token");
      const store = useAuthStore();
      expect(store.token).toBe("test-token");
      expect(store.isAuthenticated).toBeTruthy();
    });
  });

  describe("Login", () => {
    const mockCredentials = {
      email: "admin@test.com",
      password: "password123",
    };

    const mockAdminResponse = {
      data: {
        token: "test-token",
        user: {
          id: "1",
          email: "admin@test.com",
          role: "admin",
          firstName: "Admin",
          lastName: "User",
        },
      },
    };

    it("should successfully login admin user", async () => {
      mockPost.mockResolvedValueOnce(mockAdminResponse);

      const store = useAuthStore();
      const success = await store.login(mockCredentials);

      expect(success).toBeTruthy();
      expect(store.token).toBe("test-token");
      expect(store.user).toEqual(mockAdminResponse.data.user);
      expect(store.isAuthenticated).toBeTruthy();
      expect(store.error).toBeNull();
      expect(localStorage.getItem("admin_token")).toBe("test-token");
    });

    it("should reject regular user login", async () => {
      const mockUserResponse = {
        data: {
          token: "test-token",
          user: {
            id: "2",
            email: "user@test.com",
            role: "customer",
            firstName: "Regular",
            lastName: "User",
          },
        },
      };
      mockPost.mockResolvedValueOnce(mockUserResponse);

      const store = useAuthStore();
      const success = await store.login(mockCredentials);

      expect(success).toBeFalsy();
      expect(store.error).toBe(
        "Ingen tilgang: Krever ansatt- eller administratortilgang"
      );
      expect(store.isAuthenticated).toBeFalsy();
    });

    it("should handle login error with invalid credentials", async () => {
      const mockError = new AxiosError("Unauthorized");
      mockError.response = {
        status: 401,
        statusText: "Unauthorized",
        data: { message: "Invalid credentials" },
        headers: {},
        config: {
          url: "/auth/login",
          method: "post",
        },
      } as unknown as typeof mockError.response;

      mockPost.mockRejectedValueOnce(mockError);

      const store = useAuthStore();
      const success = await store.login(mockCredentials);

      expect(success).toBeFalsy();
      expect(store.error).toBe("Feil e-postadresse eller passord");
      expect(store.isAuthenticated).toBeFalsy();
      expect(localStorage.getItem("admin_token")).toBeNull();
    });

    it("should handle server connection error", async () => {
      const mockError = new AxiosError("Network Error", "ECONNREFUSED");
      mockError.code = "ECONNREFUSED";

      mockPost.mockRejectedValueOnce(mockError);

      const store = useAuthStore();
      const success = await store.login(mockCredentials);

      expect(success).toBeFalsy();
      expect(store.error).toBe(
        "Kunne ikke koble til serveren. Sjekk internettforbindelsen din"
      );
      expect(store.isAuthenticated).toBeFalsy();
    });
  });

  describe("Two-step login", () => {
    const failure = (status: number, message: string) => {
      const error = new AxiosError("Failed");
      error.response = { status, data: { message } } as typeof error.response;
      return error;
    };
    const atCodeStep = async () => {
      const store = useAuthStore();
      mockPost.mockResolvedValueOnce({ data: { mfaRequired: true, challengeToken: "challenge" } });
      const signedIn = await store.login({ email: "admin@test.com", password: "password123" });
      return { store, signedIn };
    };

    it("asks for a code without signing in", async () => {
      const { store, signedIn } = await atCodeStep();

      expect(signedIn).toBe(false);
      expect(store.challengeToken).toBe("challenge");
      expect(store.error).toBeNull();
      expect(store.isAuthenticated).toBe(false);
      expect(localStorage.getItem("admin_token")).toBeNull();
    });

    it("signs in with the code", async () => {
      const { store } = await atCodeStep();
      const user = { id: "1", email: "admin@test.com", role: "admin", firstName: "A", lastName: "B" };
      mockPost.mockResolvedValueOnce({ data: { token: "session", user } });

      await expect(store.verifyMfa("123456")).resolves.toBe(true);

      expect(mockPost).toHaveBeenLastCalledWith("/auth/mfa/verify", { challengeToken: "challenge", code: "123456" });
      expect(store).toMatchObject({ token: "session", user, challengeToken: null, isLoading: false });
    });

    it("lets the user try again after a wrong code", async () => {
      const { store } = await atCodeStep();
      mockPost.mockRejectedValueOnce(failure(400, "Koden er feil eller allerede brukt"));

      await expect(store.verifyMfa("000000")).resolves.toBe(false);

      expect(store.error).toBe("Koden er feil eller allerede brukt");
      expect(store.challengeToken).toBe("challenge");
    });

    it("keeps the challenge when the server cannot be reached", async () => {
      const { store } = await atCodeStep();
      mockPost.mockRejectedValueOnce(new AxiosError("Network Error"));

      await store.verifyMfa("123456");

      expect(store.error).toBe("Kunne ikke sjekke koden. Prøv igjen");
      expect(store.challengeToken).toBe("challenge");
    });

    it("goes back to the password when the challenge has expired", async () => {
      const { store } = await atCodeStep();
      mockPost.mockRejectedValueOnce(failure(401, "x"));

      await store.verifyMfa("123456");

      expect(store.challengeToken).toBeNull();
      expect(store.error).toBe("Økt utløpt. Vennligst logg inn igjen.");
    });

    it("can be cancelled", async () => {
      const { store } = await atCodeStep();
      store.error = "feil";
      store.cancelMfa();
      expect(store).toMatchObject({ challengeToken: null, error: null });
    });
  });

  describe("Logout", () => {
    it("should clear auth state and localStorage", () => {
      const store = useAuthStore();

      // Setup initial authenticated state
      localStorage.setItem("admin_token", "test-token");
      store.$patch({
        token: "test-token",
        user: {
          id: "1",
          email: "admin@test.com",
          role: "admin",
          firstName: "Admin",
          lastName: "User",
        },
        isAuthenticated: true,
      });

      store.logout();

      expect(store.token).toBeNull();
      expect(store.user).toBeNull();
      expect(store.isAuthenticated).toBeFalsy();
      expect(store.error).toBeNull();
      expect(localStorage.getItem("admin_token")).toBeNull();
    });
  });

  describe("Check Auth", () => {
    const mockUserProfile = {
      id: "1",
      email: "admin@test.com",
      firstName: "Admin",
      lastName: "User",
      role: "admin" as const,
    };

    it("should fetch profile and return true when token is valid", async () => {
      localStorage.setItem("admin_token", "test-token");
      mockGet.mockResolvedValueOnce({ data: mockUserProfile });

      const store = useAuthStore();
      const isValid = await store.checkAuth();

      expect(isValid).toBeTruthy();
      expect(store.token).toBe("test-token");
      expect(store.isAuthenticated).toBeTruthy();
      expect(store.user).toEqual(mockUserProfile);
      expect(mockGet).toHaveBeenCalledWith("/auth/profile");
    });

    it("should not re-fetch profile if user data already exists", async () => {
      localStorage.setItem("admin_token", "test-token");

      const store = useAuthStore();
      store.$patch({ user: mockUserProfile });

      const isValid = await store.checkAuth();

      expect(isValid).toBeTruthy();
      expect(mockGet).not.toHaveBeenCalled();
    });

    it("should logout when profile fetch fails (expired token)", async () => {
      localStorage.setItem("admin_token", "expired-token");
      mockGet.mockRejectedValueOnce(
        new AxiosError("Unauthorized", "401")
      );

      const store = useAuthStore();
      const isValid = await store.checkAuth();

      expect(isValid).toBeFalsy();
      expect(store.token).toBeNull();
      expect(store.user).toBeNull();
      expect(store.isAuthenticated).toBeFalsy();
      expect(localStorage.getItem("admin_token")).toBeNull();
    });

    it("logs out a stored session that belongs to a customer", async () => {
      localStorage.setItem("admin_token", "customer-token");
      mockGet.mockResolvedValueOnce({ data: { ...mockUserProfile, role: "customer" } });

      const store = useAuthStore();
      const isValid = await store.checkAuth();

      expect(isValid).toBeFalsy();
      expect(store.user).toBeNull();
      expect(localStorage.getItem("admin_token")).toBeNull();
    });

    it("should return false when no token in localStorage", async () => {
      const store = useAuthStore();
      const isValid = await store.checkAuth();

      expect(isValid).toBeFalsy();
      expect(store.token).toBeNull();
      expect(store.isAuthenticated).toBeFalsy();
      expect(mockGet).not.toHaveBeenCalled();
    });
  });

  describe("Error Handling", () => {
    it("should clear error message", () => {
      const store = useAuthStore();

      // Set an error
      store.$patch({ error: "Test error" });
      expect(store.error).toBe("Test error");

      // Clear error
      store.clearError();
      expect(store.error).toBeNull();
    });
  });
  describe("Getters", () => {
    const withRole = (role: "admin" | "employee" | "customer") => {
      const store = useAuthStore();
      store.$patch({
        user: { id: "1", email: "a@b.no", firstName: "A", lastName: "B", role },
      });
      return store;
    };

    it("recognises admins", () => {
      const store = withRole("admin");
      expect(store.isAdmin).toBe(true);
      expect(store.isEmployee).toBe(false);
      expect(store.hasAdminAccess).toBe(true);
    });

    it("recognises employees", () => {
      const store = withRole("employee");
      expect(store.isAdmin).toBe(false);
      expect(store.isEmployee).toBe(true);
      expect(store.hasAdminAccess).toBe(true);
    });

    it("denies admin access to regular users and anonymous sessions", () => {
      expect(withRole("customer").hasAdminAccess).toBe(false);
      setActivePinia(createPinia());
      const anonymous = useAuthStore();
      expect(anonymous.isAdmin).toBe(false);
      expect(anonymous.isEmployee).toBe(false);
      expect(anonymous.hasAdminAccess).toBe(false);
    });
  });

  describe("Login error messages", () => {
    const credentials = { email: "admin@test.com", password: "pw" };

    const httpError = (status: number, data: unknown = {}, code?: string) =>
      new AxiosError("Request failed", code, undefined, undefined, {
        data,
        status,
        statusText: "",
        headers: {},
        config: { headers: new AxiosHeaders() },
      });

    const loginFailingWith = async (error: unknown) => {
      vi.spyOn(console, "error").mockImplementation(() => undefined);
      mockPost.mockRejectedValueOnce(error);
      const store = useAuthStore();
      const success = await store.login(credentials);
      expect(success).toBe(false);
      expect(store.isLoading).toBe(false);
      return store.error;
    };

    it.each([
      [403, "Ingen tilgang: Krever ansatt- eller administratortilgang"],
      [404, "Tjenesten er ikke tilgjengelig. Vennligst prøv igjen senere"],
      [429, "For mange innloggingsforsøk. Vent et minutt og prøv igjen"],
      [418, "Kunne ikke koble til serveren. Sjekk internettforbindelsen din"],
    ])("uses the localized message for HTTP %i even when the backend sends one", async (status, message) => {
      await expect(loginFailingWith(httpError(status, { message: "backend" }))).resolves.toBe(message);
    });

    it("prefers the backend message for server errors", async () => {
      await expect(loginFailingWith(httpError(500, { message: "Database nede" }))).resolves.toBe(
        "Database nede"
      );
      await expect(
        loginFailingWith(httpError(503, { message: ["feil en", "feil to"] }))
      ).resolves.toBe("feil en, feil to");
    });

    it("falls back to the localized server error text", async () => {
      await expect(loginFailingWith(httpError(500))).resolves.toBe(
        "En serverfeil har oppstått. Vennligst prøv igjen senere"
      );
      await expect(loginFailingWith(httpError(502))).resolves.toBe(
        "Kunne ikke koble til serveren. Sjekk internettforbindelsen din"
      );
    });

    it("uses the backend message when the response has no status", async () => {
      await expect(loginFailingWith(httpError(0, { message: "Uten status" }))).resolves.toBe(
        "Uten status"
      );
    });

    it("reports network errors as a connection problem", async () => {
      await expect(loginFailingWith(new AxiosError("Network Error", "ERR_NETWORK"))).resolves.toBe(
        "Kunne ikke koble til serveren. Sjekk internettforbindelsen din"
      );
    });

    it("uses a generic message for other axios errors", async () => {
      await expect(loginFailingWith(new AxiosError("timeout", "ECONNABORTED"))).resolves.toBe(
        "En feil oppstod under innlogging. Vennligst prøv igjen"
      );
      await expect(loginFailingWith(httpError(0, {}, "ERR_BAD_RESPONSE"))).resolves.toBe(
        "En feil oppstod under innlogging. Vennligst prøv igjen"
      );
    });

    it("uses a generic message when something other than an Error is thrown", async () => {
      await expect(loginFailingWith("boom")).resolves.toBe(
        "En feil oppstod under innlogging. Vennligst prøv igjen"
      );
    });

    it("logs the failure", async () => {
      const error = new Error("Uventet");
      await expect(loginFailingWith(error)).resolves.toBe("Uventet");
      expect(console.error).toHaveBeenCalledWith("Login error:", error);
    });
  });
});
