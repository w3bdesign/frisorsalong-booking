import { defineStore } from "pinia";
import { AxiosError } from "axios";
import api from "@/lib/api";
import { extractErrorMessage } from "@/lib/errors";

interface AuthState {
  token: string | null;
  user: User | null;
  isAuthenticated: boolean;
  error: string | null;
  isLoading: boolean;
  /** Set when the password was right and the server now wants a code. */
  challengeToken: string | null;
}

interface User {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: "customer" | "admin" | "employee";
  mfaEnabled?: boolean;
  /** The API refuses the staff routes until this is done; the router sends the user there. */
  setupRequired?: "password" | "mfa" | null;
}

interface LoginCredentials {
  email: string;
  password: string;
}

interface AuthResponse {
  token: string;
  user: User;
}

interface MfaChallenge {
  mfaRequired: true;
  challengeToken: string;
}

interface ErrorResponse {
  message?: string | string[];
}

function isStaff(user: User): boolean {
  return user.role === "admin" || user.role === "employee";
}

function getHttpStatusErrorMessage(status: number): string {
  switch (status) {
    case 401:
      return "Feil e-postadresse eller passord";
    case 403:
      return "Ingen tilgang: Krever ansatt- eller administratortilgang";
    case 404:
      return "Tjenesten er ikke tilgjengelig. Vennligst prøv igjen senere";
    case 429:
      return "For mange innloggingsforsøk. Vent et minutt og prøv igjen";
    case 500:
      return "En serverfeil har oppstått. Vennligst prøv igjen senere";
    default:
      return "Kunne ikke koble til serveren. Sjekk internettforbindelsen din";
  }
}

function extractBackendMessage(message: string | string[]): string {
  return Array.isArray(message) ? message.join(", ") : message;
}

function handleAxiosError(error: AxiosError<ErrorResponse>): string {
  // Handle specific HTTP status codes first
  if (error.response?.status) {
    const statusMessage = getHttpStatusErrorMessage(error.response.status);
    if (error.response.status >= 400 && error.response.status < 500) {
      return statusMessage; // Use localized message for client errors
    }
    // For server errors, try backend message first, then fallback to localized
    if (error.response.data.message) {
      return extractBackendMessage(error.response.data.message);
    }
    return statusMessage;
  }

  // No status code, try backend message
  if (error.response?.data.message) {
    return extractBackendMessage(error.response.data.message);
  }

  // Handle network/connection errors
  if (error.code === "ECONNREFUSED" || error.code === "ERR_NETWORK") {
    return "Kunne ikke koble til serveren. Sjekk internettforbindelsen din";
  }

  return "En feil oppstod under innlogging. Vennligst prøv igjen";
}

function resolveLoginError(error: unknown): string {
  if (error instanceof AxiosError) {
    return handleAxiosError(error as AxiosError<ErrorResponse>);
  }

  if (error instanceof Error) {
    return error.message;
  }

  return "En feil oppstod under innlogging. Vennligst prøv igjen";
}

export const useAuthStore = defineStore("auth", {
  state: (): AuthState => ({
    token: localStorage.getItem("admin_token"),
    user: null,
    isAuthenticated: !!localStorage.getItem("admin_token"),
    error: null,
    isLoading: false,
    challengeToken: null,
  }),

  getters: {
    isAdmin: (state) => state.user?.role === "admin",
    isEmployee: (state) => state.user?.role === "employee",
    hasAdminAccess: (state) =>
      state.user?.role === "admin" || state.user?.role === "employee",
  },

  actions: {
    /** False means not signed in yet: either `error` or `challengeToken` is set. */
    async login(credentials: LoginCredentials): Promise<boolean> {
      this.challengeToken = null;
      try {
        this.isLoading = true;
        this.error = null;

        const response = await api.post<AuthResponse | MfaChallenge>(
          "/auth/login",
          credentials
        );

        if ("mfaRequired" in response.data) {
          this.challengeToken = response.data.challengeToken;
          return false;
        }

        const { token, user } = response.data;

        // Only staff may use the admin panel (allowlist, so new roles are denied by default)
        if (!isStaff(user)) {
          throw new Error(
            "Ingen tilgang: Krever ansatt- eller administratortilgang"
          );
        }

        this.setToken(token);
        this.user = user;

        return true;
      } catch (error) {
        console.error("Login error:", error);
        this.error = resolveLoginError(error);
        return false;
      } finally {
        this.isLoading = false;
      }
    },

    /** Second login step. An expired challenge sends the user back to the password. */
    async verifyMfa(code: string): Promise<boolean> {
      this.isLoading = true;
      this.error = null;
      try {
        const response = await api.post<AuthResponse>("/auth/mfa/verify", {
          challengeToken: this.challengeToken,
          code,
        });
        this.setToken(response.data.token);
        this.user = response.data.user;
        this.challengeToken = null;
        return true;
      } catch (error) {
        this.error = extractErrorMessage(error, "Kunne ikke sjekke koden. Prøv igjen");
        if (error instanceof AxiosError && error.response?.status === 401) {
          this.challengeToken = null;
        }
        return false;
      } finally {
        this.isLoading = false;
      }
    },

    cancelMfa() {
      this.challengeToken = null;
      this.error = null;
    },

    /** Fetches the profile again after a password or MFA change. */
    async refreshUser() {
      const response = await api.get<User>("/auth/profile");
      this.user = response.data;
    },

    /** Starts using a new session token (after sign-in or a password change). */
    setToken(token: string) {
      this.token = token;
      this.isAuthenticated = true;
      localStorage.setItem("admin_token", token);
    },

    logout() {
      // Clear state
      this.token = null;
      this.user = null;
      this.isAuthenticated = false;
      this.error = null;
      this.challengeToken = null;

      // Remove token from localStorage
      localStorage.removeItem("admin_token");
    },

    async checkAuth(): Promise<boolean> {
      const token = localStorage.getItem("admin_token");
      if (!token) {
        this.logout();
        return false;
      }

      this.token = token;
      this.isAuthenticated = true;

      // If we don't have user data yet, fetch the profile to restore it
      if (!this.user) {
        try {
          const response = await api.get<User>("/auth/profile");
          this.user = response.data;
        } catch {
          // Token is invalid or expired — log out
          this.logout();
          return false;
        }
        // A stored token that belongs to a customer must not open the admin panel
        if (!isStaff(this.user)) {
          this.logout();
          return false;
        }
      }

      return true;
    },

    clearError() {
      this.error = null;
    },
  },
});
