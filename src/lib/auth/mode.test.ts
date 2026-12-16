import { afterEach, describe, expect, it, vi } from "vitest";
import { getPublicAppOrigin, isPrivateOwnerMode, isSignupEnabled, isWorkspaceUserAllowed } from "./mode";

afterEach(() => vi.unstubAllEnvs());

describe("Vanessa commercial/private access boundaries", () => {
  it("defaults to closed registration and rejects unverified accounts", () => {
    vi.stubEnv("VANESSA_PRIVATE_OWNER_MODE", undefined);
    vi.stubEnv("VANESSA_ALLOW_SIGNUP", undefined);
    expect(isPrivateOwnerMode()).toBe(false);
    expect(isSignupEnabled()).toBe(false);
    expect(isWorkspaceUserAllowed({ email: "OWNER@VANESSA.LOCAL" })).toBe(false);
    expect(isWorkspaceUserAllowed({ email: "sales@example.com", email_confirmed_at: "2026-01-01" })).toBe(true);
  });
  it("allows disabling signup explicitly and disables signup in private owner mode", () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("VANESSA_PRIVATE_OWNER_MODE", "false");
    vi.stubEnv("VANESSA_ALLOW_SIGNUP", "false");
    expect(isSignupEnabled()).toBe(false);
    vi.stubEnv("VANESSA_ALLOW_SIGNUP", "true");
    expect(isSignupEnabled()).toBe(true);
    vi.stubEnv("VANESSA_PRIVATE_OWNER_MODE", "true");
    expect(isSignupEnabled()).toBe(false);
    expect(isWorkspaceUserAllowed({ email: "owner@vanessa.local" })).toBe(true);
  });
  it("blocks even explicitly enabled owner mode and signup in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VANESSA_PRIVATE_OWNER_MODE", "true");
    vi.stubEnv("VANESSA_ALLOW_SIGNUP", "true");
    expect(isPrivateOwnerMode()).toBe(false);
    expect(isSignupEnabled()).toBe(false);
    expect(isWorkspaceUserAllowed({ email: "unverified@example.com" })).toBe(false);
  });
  it("requires a trusted HTTPS callback origin, except local development", () => {
    vi.stubEnv("VANESSA_APP_URL", "https://vanessa.example.com/something");
    expect(getPublicAppOrigin()).toBe("https://vanessa.example.com");
    vi.stubEnv("VANESSA_APP_URL", "http://vanessa.example.com");
    expect(getPublicAppOrigin()).toBeNull();
    vi.stubEnv("VANESSA_APP_URL", "http://localhost:3000");
    expect(getPublicAppOrigin()).toBe("http://localhost:3000");
  });
});
