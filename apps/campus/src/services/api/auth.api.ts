/* eslint-disable @typescript-eslint/no-explicit-any */
import { isNativePlatform, openExternalUrl } from "@cs/mobile";
import { supabase } from "@/lib/supabase";

const CAMPUS_PUBLIC_ORIGIN = "https://campussphere.app";

function getPublicCampusOrigin(): string {
  if (isNativePlatform()) return CAMPUS_PUBLIC_ORIGIN;
  if (typeof window !== "undefined" && window.location.origin) {
    return window.location.origin;
  }
  return CAMPUS_PUBLIC_ORIGIN;
}
import {
  apiFetch,
  clearTokens,
  getAccessToken,
  getRefreshToken,
  normalizeUser,
  performRefreshRaw,
  setAccountType,
  setTokens,
  withSupabaseRateLimitError,
} from "./client";

// ============================================================================
// SUPABASE AUTH
// ============================================================================

export async function supabaseSignUp(
  email: string,
  password: string,
  metadata: {
    first_name: string;
    last_name: string;
    username: string;
    date_of_birth?: string;
  }
) {
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: metadata,
      emailRedirectTo: `${getPublicCampusOrigin()}/register?verified=true`,
    },
  });
  if (error) withSupabaseRateLimitError(error);
  return data;
}

export async function supabaseSignIn(email: string, password: string) {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw new Error(error.message);
  return data;
}

export async function supabaseSignInWithGoogle() {
  if (isNativePlatform()) {
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${CAMPUS_PUBLIC_ORIGIN}/auth/callback?mobile=1`,
        skipBrowserRedirect: true,
      },
    });
    if (error) throw new Error(error.message);
    if (data?.url) {
      await openExternalUrl(data.url);
    }
    return;
  }
  const { error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${getPublicCampusOrigin()}/auth/callback` },
  });
  if (error) throw new Error(error.message);
}

export async function supabaseSignInWithFacebook() {
  if (isNativePlatform()) {
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "facebook",
      options: {
        redirectTo: `${CAMPUS_PUBLIC_ORIGIN}/auth/callback?mobile=1`,
        skipBrowserRedirect: true,
      },
    });
    if (error) throw new Error(error.message);
    if (data?.url) {
      await openExternalUrl(data.url);
    }
    return;
  }
  const { error } = await supabase.auth.signInWithOAuth({
    provider: "facebook",
    options: { redirectTo: `${getPublicCampusOrigin()}/auth/callback` },
  });
  if (error) throw new Error(error.message);
}

export async function supabaseResetPassword(email: string) {
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${getPublicCampusOrigin()}/reset-password`,
  });
  if (error) withSupabaseRateLimitError(error);
}

export async function supabaseResendSignupEmail(email: string) {
  const { error } = await supabase.auth.resend({ type: "signup", email });
  if (error) withSupabaseRateLimitError(error);
}

export async function supabaseSignOut() {
  await supabase.auth.signOut();
}

let inFlightExchange: {
  token: string;
  promise: Promise<any>;
} | null = null;

export async function exchangeSupabaseToken(supabaseAccessToken: string) {
  if (inFlightExchange && inFlightExchange.token === supabaseAccessToken) {
    return inFlightExchange.promise;
  }

  const exchangePromise = (async () => {
    try {
      const response = await apiFetch<{
        success: boolean;
        data: {
          tokens: { accessToken: string; refreshToken: string };
          user: any;
          needs_profile_completion?: boolean;
          is_new_user?: boolean;
        };
      }>("api/auth/supabase/exchange/", {
        method: "POST",
        body: { access_token: supabaseAccessToken },
      });
      const tokens = response?.data?.tokens;
      if (tokens?.accessToken) {
        setAccountType("user");
        setTokens(tokens.accessToken, tokens.refreshToken);
      }
      return response;
    } finally {
      if (inFlightExchange?.token === supabaseAccessToken) {
        inFlightExchange = null;
      }
    }
  })();

  inFlightExchange = { token: supabaseAccessToken, promise: exchangePromise };
  return exchangePromise;
}

export async function completeSupabaseProfile(data: {
  username?: string;
  first_name?: string;
  last_name?: string;
  phone_number?: string;
  date_of_birth?: string;
  university?: string;
  faculty?: string;
  study_year?: string;
  student_id?: string;
  campus?: string;
  town?: string;
  language?: string[];
  bio?: string;
  skills?: string[];
  interests?: string[];
  previous_education?: any[];
  experiences?: any[];
  portfolio_links?: any[];
}) {
  const response = await apiFetch<any>("api/auth/supabase/complete-profile/", {
    method: "POST",
    body: data,
  });
  return normalizeUser(response?.data ?? response);
}

export async function verifyStudentStatus(matricule: string, cardImage: File) {
  const formData = new FormData();
  formData.append("student_id", matricule);
  formData.append("card_image", cardImage);

  const response = await apiFetch<any>("api/users/me/verify/", {
    method: "POST",
    body: formData,
  });
  return response;
}

// ============================================================================
// APPLICATION AUTH & ACCOUNT LIFECYCLE
// ============================================================================

export async function register(payload: {
  first_name: string;
  last_name: string;
  username: string;
  email: string;
  password: string;
  confirm_password: string;
  university?: string;
  faculty?: string;
  study_year?: string;
  student_id?: string;
  campus?: string;
  town?: string;
  language?: string[];
  bio?: string;
  skills?: string[];
  interests?: string[];
  previous_education?: Array<{ degree: string; school: string; year: string }>;
  experiences?: Array<{ title: string; company: string; duration: string; description: string }>;
  portfolio_links?: Array<{ name: string; url: string }>;
}) {
  return apiFetch<{
    success: boolean;
    data: { user: any; tokens: { accessToken: string; refreshToken: string } };
    message: string;
  }>("api/users/auth/register/", { method: "POST", body: payload });
}

export async function checkUserAvailability(payload: { email?: string; username?: string }) {
  return apiFetch<{
    success: boolean;
    data: {
      email: { value: string; available: boolean };
      username: { value: string; available: boolean };
    };
    field_messages: Record<string, string>;
  }>("api/users/check-availability/", {
    method: "POST",
    body: payload,
  });
}

export async function login(payload: { email: string; password: string }) {
  const response = await apiFetch<{
    success: boolean;
    data: { user: any; tokens: { accessToken: string; refreshToken: string } };
    message: string;
  }>("api/users/auth/login/", { method: "POST", body: payload });

  const dataAny = (response as any)?.data ?? (response as any);
  const access = dataAny?.tokens?.accessToken || dataAny?.tokens?.access || dataAny?.access || null;
  const refresh = dataAny?.tokens?.refreshToken || dataAny?.tokens?.refresh || null;
  if (access) setAccountType("user");
  setTokens(access, refresh);

  return response;
}

export async function refreshToken(refresh: string) {
  return performRefreshRaw(refresh);
}

export async function changeUserPassword(payload: { current_password: string; new_password: string }, token?: string) {
  const response = await apiFetch<any>("api/users/auth/change-password/", {
    method: "POST",
    body: payload,
    token: token || getAccessToken(),
  });
  const tokens = response?.data?.tokens;
  if (tokens?.accessToken && tokens?.refreshToken) {
    setTokens(tokens.accessToken, tokens.refreshToken);
  }
  return response;
}

export async function changeUserEmail(payload: { current_email: string; new_email: string }, token?: string) {
  const response = await apiFetch<any>("api/users/auth/change-email/", {
    method: "POST",
    body: payload,
    token: token || getAccessToken(),
  });
  return normalizeUser(response?.data ?? response);
}

export async function logoutUser(token?: string) {
  const refresh = getRefreshToken();
  try {
    await apiFetch<any>("api/users/auth/logout/", {
      method: "POST",
      body: refresh ? { refresh } : {},
      token: token || getAccessToken(),
    });
  } finally {
    clearTokens();
  }
}

export async function deleteUserAccount(confirmationText: string, token?: string) {
  try {
    await apiFetch<any>("api/users/auth/delete-account/", {
      method: "DELETE",
      body: { confirmation_text: confirmationText },
      token: token || getAccessToken(),
    });
  } finally {
    clearTokens();
  }
}

export interface CampusStatusData {
  slug: string;
  name: string;
  shortName: string;
  city: string;
  isOpen: boolean;
  currentCount: number;
  targetCount: number;
  remainingCount: number;
  percentage: number;
  campuses?: CampusStatusData[];
}

export async function getCampusStatus(slug?: string): Promise<CampusStatusData> {
  const query = slug ? `?slug=${encodeURIComponent(slug)}` : "";
  const response = await apiFetch<any>(`api/auth/campus-status/${query}`);
  const payload = (response as any)?.data ?? response;
  return payload as CampusStatusData;
}

export async function createSsoCode(): Promise<string> {
  const response = await apiFetch<any>("api/auth/sso/code/", {
    method: "POST",
    token: getAccessToken(),
  });
  const code = response?.data?.code ?? response?.code;
  if (!code || typeof code !== "string") {
    throw new Error("Failed to create SSO exchange code.");
  }
  return code;
}

export async function exchangeSsoCode(code: string): Promise<{ access: string; refresh: string | null }> {
  const response = await apiFetch<any>("api/auth/sso/exchange/", {
    method: "POST",
    body: { code },
  });
  const payload = response?.data ?? response;
  const access = payload?.tokens?.accessToken ?? payload?.access ?? payload?.accessToken;
  const refresh = payload?.tokens?.refreshToken ?? payload?.refresh ?? payload?.refreshToken ?? null;
  if (!access || typeof access !== "string") {
    throw new Error("Invalid SSO exchange response.");
  }
  setAccountType("user");
  setTokens(access, refresh);
  return { access, refresh };
}

export async function createWsTicket(): Promise<string> {
  const response = await apiFetch<any>("api/auth/ws-ticket/", {
    method: "POST",
    token: getAccessToken(),
  });
  const ticket = response?.data?.ticket ?? response?.ticket;
  if (!ticket || typeof ticket !== "string") {
    throw new Error("Failed to create WebSocket ticket.");
  }
  return ticket;
}

