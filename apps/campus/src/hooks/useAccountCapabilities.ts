import { useMemo } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { getAccountCapabilities, type AccountCapabilities } from "@/config/accountCapabilities";

/**
 * Returns the declarative capability policy for the active actor
 * (guest, student, partner, or admin).
 */
export function useAccountCapabilities(): AccountCapabilities {
  const { user, isAuthenticated } = useAuth();
  return useMemo(
    () => getAccountCapabilities(user, isAuthenticated),
    [user, isAuthenticated],
  );
}
