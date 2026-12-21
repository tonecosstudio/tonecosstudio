/**
 * Tests for Notification Preferences Service
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  fetchNotificationPreferences,
  updateNotificationPreferences,
} from "../notification-preferences-service";

// Correção do estágio 11 (arbitragem SITE-COVERAGE-ARBITRAGEM):
// shouldSendNotification e resetNotificationPreferences foram
// removidas do serviço; os describes delas (5 testes) foram
// APOSENTADOS. Registro: a RPC should_send_notification segue no
// contrato do banco (porte de notificações, e4706aef) mas sem
// chamador no cliente; e "resetar" vive como
// updateNotificationPreferences(DEFAULT_NOTIFICATION_PREFERENCES)
// pela função viva de update (merge completo dos padrões).
import { supabase } from "@/integrations/supabase/client";
import type { User } from "@supabase/supabase-js";
import { DEFAULT_NOTIFICATION_PREFERENCES } from "@/types/notification-preferences";

// Mock Supabase client
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getUser: vi.fn(),
    },
    from: vi.fn(),
    rpc: vi.fn(),
  },
}));
vi.mock("@/config/supabase-environment", () => ({
  LOCAL_SUPABASE_FALLBACK: false,
}));

describe("Notification Preferences Service", () => {
  const mockUserId = "user-123";
  const mockUser = { id: mockUserId };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(supabase.from).mockReset();
    vi.mocked(supabase.rpc).mockReset();
    vi.mocked(supabase.auth.getUser).mockReset();
    vi.mocked(supabase.auth.getUser).mockResolvedValue({
      data: { user: mockUser as unknown as User },
      error: null,
    });
  });

  describe("fetchNotificationPreferences", () => {
    it("fetches preferences for authenticated user", async () => {
      const mockPreferences = {
        production_stage_updates: true,
        item_shipped: false,
        item_delivered: true,
        marketing_emails: false,
      };

      const mockFrom = {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue({
          data: { notification_preferences: mockPreferences },
          error: null,
        }),
      };

      vi.mocked(supabase.from).mockReturnValue(
        mockFrom as unknown as ReturnType<typeof supabase.from>,
      );

      const result = await fetchNotificationPreferences();

      expect(supabase.from).toHaveBeenCalledWith("profiles");
      expect(mockFrom.select).toHaveBeenCalledWith("notification_preferences");
      expect(mockFrom.eq).toHaveBeenCalledWith("id", mockUserId);
      expect(result).toEqual(mockPreferences);
    });

    it("returns default preferences when none are set", async () => {
      const mockFrom = {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue({
          data: { notification_preferences: null },
          error: null,
        }),
      };

      vi.mocked(supabase.from).mockReturnValue(
        mockFrom as unknown as ReturnType<typeof supabase.from>,
      );

      const result = await fetchNotificationPreferences();

      expect(result).toEqual(DEFAULT_NOTIFICATION_PREFERENCES);
    });

    it("throws error when user is not authenticated", async () => {
      vi.mocked(supabase.auth.getUser).mockResolvedValue({
        data: { user: null },
        error: null,
      });

      await expect(fetchNotificationPreferences()).rejects.toThrow(
        "User not authenticated",
      );
    });

    it("throws error when database query fails", async () => {
      const mockError = new Error("Database error");
      const mockFrom = {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue({
          data: null,
          error: mockError,
        }),
      };

      vi.mocked(supabase.from).mockReturnValue(
        mockFrom as unknown as ReturnType<typeof supabase.from>,
      );

      await expect(fetchNotificationPreferences()).rejects.toThrow(mockError);
    });
  });

  describe("updateNotificationPreferences", () => {
    it("updates preferences for authenticated user", async () => {
      const currentPreferences = {
        production_stage_updates: true,
        item_shipped: true,
        item_delivered: true,
        marketing_emails: true,
      };

      const updates = {
        production_stage_updates: false,
      };

      const expectedPreferences = {
        ...currentPreferences,
        ...updates,
      };

      // Mock fetch
      const mockFetchFrom = {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue({
          data: { notification_preferences: currentPreferences },
          error: null,
        }),
      };

      vi.mocked(supabase.from).mockReturnValueOnce(
        mockFetchFrom as unknown as ReturnType<typeof supabase.from>,
      );
      vi.mocked(supabase.rpc).mockResolvedValue({
        data: expectedPreferences,
        error: null,
      });

      const result = await updateNotificationPreferences(updates);

      expect(supabase.rpc).toHaveBeenCalledWith(
        "update_customer_notification_preferences",
        {
          p_preferences: expectedPreferences,
        },
      );
      expect(result).toEqual(expectedPreferences);
    });

    it("throws error when user is not authenticated", async () => {
      vi.mocked(supabase.auth.getUser).mockResolvedValue({
        data: { user: null },
        error: null,
      });

      await expect(updateNotificationPreferences({})).rejects.toThrow(
        "User not authenticated",
      );
    });

    it("throws error when update fails", async () => {
      const mockError = new Error("Update failed");

      // Mock fetch
      const mockFetchFrom = {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue({
          data: { notification_preferences: DEFAULT_NOTIFICATION_PREFERENCES },
          error: null,
        }),
      };

      vi.mocked(supabase.from).mockReturnValueOnce(
        mockFetchFrom as unknown as ReturnType<typeof supabase.from>,
      );
      vi.mocked(supabase.rpc).mockResolvedValue({
        data: null,
        error: mockError,
      });

      await expect(updateNotificationPreferences({})).rejects.toThrow(
        mockError,
      );
    });
  });
});
