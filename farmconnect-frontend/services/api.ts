import {
  CROP_IMAGES_BUCKET,
  isSupabaseConfigured,
  supabase,
} from "@/lib/supabase";
import { SEED_CROPS, SEED_PROFILES } from "@/lib/demo-data";
import type {
  AdminListingsResponse,
  AdminModerationResponse,
  AdminOverview,
  AdminUserRecord,
  AuthMeResponse,
  AuthProfileResponse,
  BackendCropsResponse,
  BackendFarmer,
  BackendListing,
  BackendProfile,
  CartResponse,
  CheckoutResponse,
  ConsumerProfileUpdatePayload,
  CreateCropPayload,
  Crop,
  CropCategory,
  CropStatus,
  FarmerIncomingOrderItem,
  FarmerListingResponse,
  FarmerListingsResponse,
  FarmerProfileSetupPayload,
  FarmerProfileUpdatePayload,
  ImageUploadResponse,
  ListingApprovalStatus,
  ListingAvailability,
  ListingCreatePayload,
  ListingUpdatePayload,
  LoginPayload,
  MarketplaceDetailResponse,
  MarketplaceFilters,
  MarketplaceListResponse,
  MarketplaceQueryParams,
  NotificationItem,
  Order,
  OrderItemStatus,
  PaymentInitiateResponse,
  PaymentRecord,
  Profile,
  RegisterPayload,
  RegisterResult,
  UpdateProfilePayload,
  UserRole,
} from "@/types/database";

// ---------------------------------------------------------------------------
// Centralized FastAPI Backend Client Foundation
// ---------------------------------------------------------------------------

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/+$/, "") ?? "";

export const isBackendConfigured = Boolean(API_BASE_URL);

export class ApiError extends Error {
  status: number;
  detail: unknown;
  isAuthError: boolean;

  constructor(status: number, message: string, detail?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.detail = detail;
    this.isAuthError = status === 401;
  }
}

export interface ApiRequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  headers?: Record<string, string>;
  auth?: boolean;
  signal?: AbortSignal;
}

export async function getAccessToken(): Promise<string> {
  if (!isSupabaseConfigured || !supabase) {
    throw new ApiError(
      401,
      "Supabase authentication is not configured. Please sign in again."
    );
  }

  const {
    data: { session },
    error,
  } = await supabase.auth.getSession();

  if (error || !session?.access_token) {
    throw new ApiError(
      401,
      "Your session has expired or you are not signed in. Please sign in again."
    );
  }

  // Refresh proactively if the token is expired or within 30s of expiring
  const nowSeconds = Math.floor(Date.now() / 1000);
  if (session.expires_at && session.expires_at - nowSeconds < 30) {
    const { data: refreshed, error: refreshError } =
      await supabase.auth.refreshSession();
    if (refreshError || !refreshed.session?.access_token) {
      throw new ApiError(
        401,
        "Your session has expired. Please sign in again."
      );
    }
    return refreshed.session.access_token;
  }

  return session.access_token;
}

function formatBackendDetail(detail: unknown, fallback: string): string {
  if (typeof detail === "string" && detail.trim()) {
    return detail;
  }
  if (Array.isArray(detail) && detail.length > 0) {
    const messages = detail
      .map((item) =>
        item && typeof item === "object" && "msg" in item
          ? String((item as { msg: unknown }).msg)
          : ""
      )
      .filter(Boolean);
    if (messages.length > 0) {
      return messages.join("; ");
    }
  }
  return fallback;
}

export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {}
): Promise<T> {
  if (!API_BASE_URL) {
    throw new ApiError(
      503,
      "Backend API URL (NEXT_PUBLIC_API_URL) is not configured."
    );
  }

  const { method = "GET", body, headers = {}, auth = true, signal } = options;
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const requestHeaders: Record<string, string> = { ...headers };

  if (auth) {
    const token = await getAccessToken();
    requestHeaders["Authorization"] = `Bearer ${token}`;
  }

  let requestBody: BodyInit | undefined;
  if (body !== undefined && body !== null) {
    if (body instanceof FormData) {
      requestBody = body;
    } else if (typeof body === "string") {
      requestHeaders["Content-Type"] ??= "application/json";
      requestBody = body;
    } else {
      requestHeaders["Content-Type"] ??= "application/json";
      requestBody = JSON.stringify(body);
    }
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${normalizedPath}`, {
      method,
      headers: requestHeaders,
      body: requestBody,
      signal,
    });
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw new ApiError(
      0,
      "Unable to reach the FarmConnect backend server. Please check your connection."
    );
  }

  const contentType = response.headers.get("content-type") ?? "";
  const isJson = contentType.includes("application/json");
  const payload = isJson ? await response.json().catch(() => null) : null;

  if (!response.ok) {
    const detail =
      payload && typeof payload === "object" && "detail" in payload
        ? (payload as { detail: unknown }).detail
        : payload;
    const fallback =
      response.status === 401
        ? "Your session has expired or is invalid. Please sign in again."
        : `Request failed with status ${response.status}.`;
    throw new ApiError(
      response.status,
      formatBackendDetail(detail, fallback),
      detail
    );
  }

  return payload as T;
}

// ---------------------------------------------------------------------------
// FastAPI Foundation Endpoints (Auth/Profile, Crops, Marketplace, Listings, Admin)
// ---------------------------------------------------------------------------

export async function fetchAuthProfile(): Promise<AuthProfileResponse> {
  return apiRequest<AuthProfileResponse>("/api/auth/profile");
}

export async function fetchMyAccount(): Promise<AuthMeResponse> {
  return apiRequest<AuthMeResponse>("/api/auth/me");
}

export async function setupFarmerProfile(
  payload: FarmerProfileSetupPayload
): Promise<{ success: boolean; message: string; user_id: string }> {
  return apiRequest("/api/auth/setup-farmer-profile", {
    method: "POST",
    body: payload,
  });
}

export async function fetchFarmerProfile(): Promise<{
  success: boolean;
  message: string;
  profile: BackendProfile;
  farmer: BackendFarmer;
}> {
  return apiRequest("/api/auth/farmer-profile");
}

export async function updateFarmerProfile(
  payload: FarmerProfileUpdatePayload
): Promise<{ success: boolean; message: string }> {
  return apiRequest("/api/auth/farmer-profile", {
    method: "PUT",
    body: payload,
  });
}

export async function fetchConsumerProfile(): Promise<{
  success: boolean;
  message: string;
  profile: BackendProfile;
}> {
  return apiRequest("/api/auth/consumer-profile");
}

export async function updateConsumerProfile(
  payload: ConsumerProfileUpdatePayload
): Promise<{
  success: boolean;
  message: string;
  profile: Omit<BackendProfile, "created_at">;
}> {
  return apiRequest("/api/auth/consumer-profile", {
    method: "PUT",
    body: payload,
  });
}

export async function fetchCropCatalog(): Promise<BackendCropsResponse> {
  return apiRequest<BackendCropsResponse>("/api/crops", { auth: false });
}

export async function fetchMarketplaceListings(
  params?: MarketplaceQueryParams
): Promise<MarketplaceListResponse> {
  const query = new URLSearchParams();
  if (params?.search?.trim()) query.set("search", params.search.trim());
  if (params?.category?.trim()) query.set("category", params.category.trim());
  if (params?.min_price !== undefined)
    query.set("min_price", String(params.min_price));
  if (params?.max_price !== undefined)
    query.set("max_price", String(params.max_price));
  if (params?.sort_by) query.set("sort_by", params.sort_by);
  if (params?.page !== undefined) query.set("page", String(params.page));
  if (params?.page_size !== undefined)
    query.set("page_size", String(params.page_size));

  const qs = query.toString();
  return apiRequest<MarketplaceListResponse>(
    `/api/marketplace/${qs ? `?${qs}` : ""}`,
    { auth: false }
  );
}

export async function fetchMarketplaceListingById(
  listingId: string
): Promise<MarketplaceDetailResponse> {
  return apiRequest<MarketplaceDetailResponse>(
    `/api/marketplace/${encodeURIComponent(listingId)}`,
    { auth: false }
  );
}

export async function fetchMyListings(): Promise<FarmerListingsResponse> {
  return apiRequest<FarmerListingsResponse>("/api/listings/my-listings");
}

export async function fetchFarmerListingById(
  listingId: string
): Promise<FarmerListingResponse> {
  return apiRequest<FarmerListingResponse>(
    `/api/listings/${encodeURIComponent(listingId)}`
  );
}

export async function createListing(
  payload: ListingCreatePayload
): Promise<FarmerListingResponse> {
  return apiRequest<FarmerListingResponse>("/api/listings/", {
    method: "POST",
    body: payload,
  });
}

export async function updateListing(
  listingId: string,
  payload: ListingUpdatePayload
): Promise<FarmerListingResponse> {
  return apiRequest<FarmerListingResponse>(
    `/api/listings/${encodeURIComponent(listingId)}`,
    {
      method: "PUT",
      body: payload,
    }
  );
}

export async function deleteListing(
  listingId: string
): Promise<{ success: boolean; message: string }> {
  return apiRequest(`/api/listings/${encodeURIComponent(listingId)}`, {
    method: "DELETE",
  });
}

export async function uploadListingImage(
  file: File
): Promise<ImageUploadResponse> {
  const formData = new FormData();
  formData.append("file", file);
  return apiRequest<ImageUploadResponse>("/api/images/upload", {
    method: "POST",
    body: formData,
  });
}

export async function fetchAdminListings(
  status: ListingApprovalStatus = "pending"
): Promise<AdminListingsResponse> {
  return apiRequest<AdminListingsResponse>(
    `/api/admin/listings?status=${encodeURIComponent(status)}`
  );
}

export async function approveAdminListing(
  listingId: string
): Promise<AdminModerationResponse> {
  return apiRequest<AdminModerationResponse>(
    `/api/admin/listings/${encodeURIComponent(listingId)}/approve`,
    { method: "PATCH" }
  );
}

export async function rejectAdminListing(
  listingId: string,
  rejectionReason?: string
): Promise<AdminModerationResponse> {
  return apiRequest<AdminModerationResponse>(
    `/api/admin/listings/${encodeURIComponent(listingId)}/reject`,
    {
      method: "PATCH",
      body: rejectionReason?.trim()
        ? { rejection_reason: rejectionReason.trim() }
        : undefined,
    }
  );
}

const STORAGE_KEYS = {
  PROFILES: "lfm_demo_profiles_v1",
  CROPS: "lfm_demo_crops_v1",
  CURRENT_USER_ID: "lfm_demo_current_user_id_v1",
  PASSWORDS: "lfm_demo_passwords_v1",
} as const;

function isBrowser(): boolean {
  return typeof window !== "undefined";
}

function readDemoStore(): {
  profiles: Profile[];
  crops: Crop[];
  passwords: Record<string, string>;
} {
  if (!isBrowser()) {
    return { profiles: SEED_PROFILES, crops: SEED_CROPS, passwords: {} };
  }

  const rawProfiles = window.localStorage.getItem(STORAGE_KEYS.PROFILES);
  const rawCrops = window.localStorage.getItem(STORAGE_KEYS.CROPS);
  const rawPasswords = window.localStorage.getItem(STORAGE_KEYS.PASSWORDS);

  let profiles: Profile[];
  if (rawProfiles) {
    profiles = JSON.parse(rawProfiles) as Profile[];
  } else {
    profiles = SEED_PROFILES;
    window.localStorage.setItem(STORAGE_KEYS.PROFILES, JSON.stringify(profiles));
  }

  let crops: Crop[];
  if (rawCrops) {
    crops = JSON.parse(rawCrops) as Crop[];
  } else {
    crops = SEED_CROPS;
    window.localStorage.setItem(STORAGE_KEYS.CROPS, JSON.stringify(crops));
  }

  let passwords: Record<string, string>;
  if (rawPasswords) {
    passwords = JSON.parse(rawPasswords) as Record<string, string>;
  } else {
    passwords = {
      "ramesh.farm@localmarket.test": "demo1234",
      "lakshmi.orchard@localmarket.test": "demo1234",
      "suresh.grains@localmarket.test": "demo1234",
      "consumer@localmarket.test": "demo1234",
      "admin@localmarket.test": "demo1234",
    };
    window.localStorage.setItem(
      STORAGE_KEYS.PASSWORDS,
      JSON.stringify(passwords)
    );
  }

  return { profiles, crops, passwords };
}

function saveDemoProfiles(profiles: Profile[]): void {
  if (isBrowser()) {
    window.localStorage.setItem(STORAGE_KEYS.PROFILES, JSON.stringify(profiles));
  }
}

function saveDemoCrops(crops: Crop[]): void {
  if (isBrowser()) {
    window.localStorage.setItem(STORAGE_KEYS.CROPS, JSON.stringify(crops));
  }
}

function attachFarmers(crops: Crop[], profiles: Profile[]): Crop[] {
  const byId = new Map(profiles.map((p) => [p.id, p]));
  return crops.map((crop) => ({
    ...crop,
    farmer: crop.farmer ?? byId.get(crop.farmer_id),
  }));
}

function filterAndSortCrops(
  crops: Crop[],
  filters?: MarketplaceFilters
): Crop[] {
  let result = [...crops];

  if (filters?.search?.trim()) {
    const q = filters.search.trim().toLowerCase();
    result = result.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        c.location.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q) ||
        (c.farmer?.full_name.toLowerCase().includes(q) ?? false) ||
        (c.farmer?.farm_name?.toLowerCase().includes(q) ?? false)
    );
  }

  if (filters?.category && filters.category !== "All") {
    result = result.filter((c) => c.category === filters.category);
  }

  if (filters?.location?.trim()) {
    const loc = filters.location.trim().toLowerCase();
    result = result.filter((c) => c.location.toLowerCase().includes(loc));
  }

  if (filters?.organicOnly) {
    result = result.filter((c) => c.is_organic);
  }

  switch (filters?.sortBy) {
    case "price_asc":
      result.sort((a, b) => a.price_per_unit - b.price_per_unit);
      break;
    case "price_desc":
      result.sort((a, b) => b.price_per_unit - a.price_per_unit);
      break;
    case "newest":
    default:
      result.sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
      break;
  }

  return result;
}

async function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Failed to read image file."));
    reader.readAsDataURL(file);
  });
}

// ---------------------------------------------------------------------------
// Authentication & Profile
// ---------------------------------------------------------------------------

function mapAuthProfileToProfile(
  authProfile: AuthProfileResponse,
  email: string
): Profile {
  const { profile, farmer } = authProfile;
  const location = farmer
    ? farmer.address ||
      [farmer.village, farmer.district].filter(Boolean).join(", ")
    : "";

  return {
    id: profile.id,
    full_name: profile.full_name ?? "",
    email,
    phone: profile.phone ?? "",
    role: profile.role,
    farm_name: profile.role === "farmer" ? profile.full_name ?? null : null,
    location,
    bio: null,
    created_at: profile.created_at,
  };
}

async function loadOrSetupBackendProfile(user: {
  id: string;
  email?: string | null;
  user_metadata?: Record<string, unknown>;
}): Promise<Profile> {
  const meta = user.user_metadata ?? {};
  const metaRole = typeof meta.role === "string" ? meta.role : undefined;

  let authProfile: AuthProfileResponse | null = null;
  try {
    authProfile = await fetchAuthProfile();
  } catch (err) {
    if (!(err instanceof ApiError && err.status === 404)) {
      throw err;
    }
  }

  const needsFarmerSetup =
    metaRole === "farmer" && (!authProfile || authProfile.farmer === null);

  if (needsFarmerSetup) {
    const village = typeof meta.village === "string" ? meta.village.trim() : "";
    const district =
      typeof meta.district === "string" ? meta.district.trim() : "";
    const fullName =
      typeof meta.full_name === "string" ? meta.full_name.trim() : "";

    if (!village || !district) {
      throw new ApiError(
        400,
        "Farmer profile setup requires both village and district."
      );
    }

    await setupFarmerProfile({
      full_name: fullName || (user.email ?? "Farmer"),
      phone: typeof meta.phone === "string" ? meta.phone : null,
      village,
      district,
      address: typeof meta.address === "string" ? meta.address : null,
    });

    authProfile = await fetchAuthProfile();
  }

  if (!authProfile) {
    throw new ApiError(404, "User profile not found.");
  }

  return mapAuthProfileToProfile(authProfile, user.email ?? "");
}

export async function registerUser(
  payload: RegisterPayload
): Promise<RegisterResult> {
  if (isSupabaseConfigured && supabase) {
    const personalName =
      payload.role === "farmer"
        ? payload.farm_name?.trim() || payload.full_name.trim()
        : payload.full_name.trim();

    const metadata: Record<string, string | null> =
      payload.role === "farmer"
        ? {
            full_name: personalName,
            phone: payload.phone.trim() || null,
            role: "farmer",
            village: payload.village?.trim() || null,
            district: payload.district?.trim() || null,
            address: payload.location.trim() || null,
          }
        : {
            full_name: personalName,
            phone: payload.phone.trim() || null,
            role: "consumer",
          };

    const { data: authData, error: authError } = await supabase.auth.signUp({
      email: payload.email.trim(),
      password: payload.password,
      options: {
        data: metadata,
      },
    });

    if (authError || !authData.user) {
      throw new Error(authError?.message ?? "Registration failed.");
    }

    // Email confirmation is enabled: no session/access token is issued yet.
    if (!authData.session) {
      return {
        profile: null,
        emailConfirmationRequired: true,
        message:
          "Registration successful! Please check your email and verify your account before signing in.",
      };
    }

    // If a session was issued immediately, complete backend profile setup if configured.
    if (isBackendConfigured) {
      const profile = await loadOrSetupBackendProfile(authData.user);
      return {
        profile,
        emailConfirmationRequired: false,
        message: "Registration successful!",
      };
    }

    const fallbackProfile: Profile = {
      id: authData.user.id,
      full_name: personalName,
      email: payload.email.trim(),
      phone: payload.phone.trim(),
      role: payload.role,
      farm_name: payload.role === "farmer" ? personalName : null,
      location: payload.location.trim(),
      bio: null,
      created_at: new Date().toISOString(),
    };

    return {
      profile: fallbackProfile,
      emailConfirmationRequired: false,
      message: "Registration successful!",
    };
  }

  // Demo mode fallback
  const store = readDemoStore();
  const normalizedEmail = payload.email.trim().toLowerCase();
  if (store.profiles.some((p) => p.email.toLowerCase() === normalizedEmail)) {
    throw new Error("An account with this email already exists.");
  }

  const newProfile: Profile = {
    id: `${payload.role}-${Date.now()}`,
    full_name: payload.full_name.trim(),
    email: normalizedEmail,
    phone: payload.phone.trim(),
    role: payload.role,
    farm_name:
      payload.role === "farmer" ? payload.farm_name?.trim() || null : null,
    location: payload.location.trim(),
    bio: payload.bio?.trim() || null,
    created_at: new Date().toISOString(),
  };

  const nextProfiles = [...store.profiles, newProfile];
  saveDemoProfiles(nextProfiles);

  if (isBrowser()) {
    const nextPasswords = {
      ...store.passwords,
      [normalizedEmail]: payload.password,
    };
    window.localStorage.setItem(
      STORAGE_KEYS.PASSWORDS,
      JSON.stringify(nextPasswords)
    );
    window.localStorage.setItem(STORAGE_KEYS.CURRENT_USER_ID, newProfile.id);
  }

  return {
    profile: newProfile,
    emailConfirmationRequired: false,
    message: "Demo registration successful!",
  };
}

export async function loginUser(payload: LoginPayload): Promise<Profile> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: payload.email.trim(),
      password: payload.password,
    });

    if (error) {
      if (/email not confirmed/i.test(error.message)) {
        throw new Error(
          "Your email is not verified yet. Please check your inbox and confirm your email before signing in."
        );
      }
      if (/invalid login credentials/i.test(error.message)) {
        throw new Error("Invalid email or password.");
      }
      throw new Error(error.message);
    }

    if (!data.user || !data.session) {
      throw new Error("Sign-in failed. Please try again.");
    }

    if (isBackendConfigured) {
      return await loadOrSetupBackendProfile(data.user);
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", data.user.id)
      .single();

    if (profileError || !profile) {
      throw new Error(
        profileError?.message ?? "User profile could not be loaded."
      );
    }

    return profile as Profile;
  }

  // Demo mode fallback
  const store = readDemoStore();
  const normalizedEmail = payload.email.trim().toLowerCase();
  const found = store.profiles.find(
    (p) => p.email.toLowerCase() === normalizedEmail
  );

  if (!found) {
    throw new Error("No account found with that email address.");
  }

  const expectedPassword = store.passwords[normalizedEmail];
  if (expectedPassword && expectedPassword !== payload.password) {
    throw new Error("Incorrect password. Please try again.");
  }

  if (isBrowser()) {
    window.localStorage.setItem(STORAGE_KEYS.CURRENT_USER_ID, found.id);
  }

  return found;
}

export async function loginDemoRole(role: UserRole): Promise<Profile> {
  const store = readDemoStore();
  const target = store.profiles.find((p) => p.role === role);
  if (!target) {
    throw new Error(`No demo profile configured for role: ${role}`);
  }
  if (isBrowser()) {
    window.localStorage.setItem(STORAGE_KEYS.CURRENT_USER_ID, target.id);
  }
  return target;
}

export async function logoutUser(): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    await supabase.auth.signOut();
    return;
  }
  if (isBrowser()) {
    window.localStorage.removeItem(STORAGE_KEYS.CURRENT_USER_ID);
  }
}

export async function getCurrentProfile(): Promise<Profile | null> {
  if (isSupabaseConfigured && supabase) {
    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session?.user) {
      return null;
    }

    if (isBackendConfigured) {
      try {
        return await loadOrSetupBackendProfile(session.user);
      } catch (err) {
        if (err instanceof ApiError && err.isAuthError) {
          return null;
        }
        throw err;
      }
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", session.user.id)
      .single();

    return (profile as Profile | null) ?? null;
  }

  if (!isBrowser()) {
    return null;
  }

  const currentId = window.localStorage.getItem(STORAGE_KEYS.CURRENT_USER_ID);
  if (!currentId) {
    return null;
  }

  const store = readDemoStore();
  return store.profiles.find((p) => p.id === currentId) ?? null;
}

export async function updateProfile(
  userId: string,
  payload: UpdateProfilePayload
): Promise<Profile> {
  if (isBackendConfigured && isSupabaseConfigured && supabase) {
    const {
      data: { session },
    } = await supabase.auth.getSession();

    const personalName =
      payload.farm_name?.trim() || payload.full_name.trim();

    await updateFarmerProfile({
      full_name: personalName,
      phone: payload.phone.trim(),
      address: payload.location.trim(),
    });

    const refreshed = await fetchAuthProfile();
    return mapAuthProfileToProfile(refreshed, session?.user?.email ?? "");
  }

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from("profiles")
      .update({
        full_name: payload.full_name,
        phone: payload.phone,
        farm_name: payload.farm_name ?? null,
        location: payload.location,
        bio: payload.bio ?? null,
      })
      .eq("id", userId)
      .select("*")
      .single();

    if (error || !data) {
      throw new Error(error?.message ?? "Failed to update profile.");
    }
    return data as Profile;
  }

  const store = readDemoStore();
  let updated: Profile | null = null;
  const nextProfiles = store.profiles.map((p) => {
    if (p.id !== userId) return p;
    updated = {
      ...p,
      full_name: payload.full_name.trim(),
      phone: payload.phone.trim(),
      farm_name: payload.farm_name?.trim() || null,
      location: payload.location.trim(),
      bio: payload.bio?.trim() || null,
    };
    return updated;
  });

  if (!updated) {
    throw new Error("Profile not found.");
  }

  saveDemoProfiles(nextProfiles);
  return updated;
}

// ---------------------------------------------------------------------------
// Crops & Storage
// ---------------------------------------------------------------------------

export async function uploadCropImage(
  file: File,
  farmerId: string
): Promise<string> {
  if (isSupabaseConfigured && supabase) {
    const ext = file.name.split(".").pop() || "jpg";
    const filePath = `${farmerId}/${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 8)}.${ext}`;

    const { error: uploadError } = await supabase.storage
      .from(CROP_IMAGES_BUCKET)
      .upload(filePath, file, {
        cacheControl: "3600",
        upsert: false,
      });

    if (uploadError) {
      throw new Error(uploadError.message);
    }

    const { data } = supabase.storage
      .from(CROP_IMAGES_BUCKET)
      .getPublicUrl(filePath);

    return data.publicUrl;
  }

  return fileToDataUrl(file);
}

export async function createCrop(
  farmerId: string,
  payload: CreateCropPayload
): Promise<Crop> {
  let imageUrl = payload.image_url ?? null;
  if (payload.image_file) {
    imageUrl = await uploadCropImage(payload.image_file, farmerId);
  }

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from("crops")
      .insert({
        farmer_id: farmerId,
        name: payload.name,
        category: payload.category,
        description: payload.description,
        price_per_unit: payload.price_per_unit,
        unit: payload.unit,
        quantity_available: payload.quantity_available,
        location: payload.location,
        harvest_date: payload.harvest_date || null,
        is_organic: payload.is_organic,
        image_url: imageUrl,
        status: "pending",
      })
      .select("*, farmer:profiles(*)")
      .single();

    if (error || !data) {
      throw new Error(error?.message ?? "Failed to create crop listing.");
    }

    return data as unknown as Crop;
  }

  const store = readDemoStore();
  const farmer = store.profiles.find((p) => p.id === farmerId);
  const newCrop: Crop = {
    id: `crop-${Date.now()}`,
    farmer_id: farmerId,
    name: payload.name.trim(),
    category: payload.category,
    description: payload.description.trim(),
    price_per_unit: payload.price_per_unit,
    unit: payload.unit,
    quantity_available: payload.quantity_available,
    location: payload.location.trim(),
    harvest_date: payload.harvest_date || null,
    is_organic: payload.is_organic,
    image_url: imageUrl,
    status: "pending",
    created_at: new Date().toISOString(),
    farmer,
  };

  saveDemoCrops([newCrop, ...store.crops]);
  return newCrop;
}

export function mapBackendListingToCrop(
  listing: BackendListing,
  fallbackFarmer?: Profile
): Crop {
  const locationParts = listing.farmers
    ? [listing.farmers.village, listing.farmers.district].filter(Boolean)
    : [];
  const location =
    listing.location?.trim() ||
    locationParts.join(", ") ||
    fallbackFarmer?.location ||
    "Local Farm";

  const farmerAddress = listing.farmers?.address?.trim() || "";
  const farmerLocation =
    farmerAddress ||
    locationParts.join(", ") ||
    fallbackFarmer?.location ||
    location;

  const farmerName = listing.farmers?.full_name?.trim() || "";
  const farmerPhone = listing.farmers?.phone?.trim() || "";
  const farmerEmail = listing.farmers?.email?.trim() || "";

  const farmerProfile: Profile | undefined =
    fallbackFarmer ??
    (listing.farmers
      ? {
          id: listing.farmer_id ?? "",
          full_name: farmerName,
          email: farmerEmail,
          phone: farmerPhone,
          role: "farmer",
          farm_name: null,
          location: farmerLocation,
          bio: null,
          created_at: listing.created_at,
        }
      : undefined);

  return {
    id: listing.id,
    farmer_id: listing.farmer_id ?? "",
    name:
      listing.listing_name?.trim() ||
      listing.crops?.crop_name ||
      "Crop Listing",
    category: (listing.crops?.category as CropCategory) ?? "Other",
    description:
      listing.description?.trim() || listing.crops?.description || "",
    price_per_unit: Number(listing.price),
    unit: listing.unit,
    quantity_available: Number(listing.quantity),
    location,
    harvest_date: listing.harvest_date ?? null,
    is_organic: Boolean(listing.is_organic),
    image_url: listing.image_url ?? null,
    status: listing.approval_status ?? "approved",
    availability: listing.availability,
    rejection_reason: listing.rejection_reason ?? null,
    created_at: listing.created_at,
    farmer: farmerProfile,
  };
}

export async function getMarketplaceCrops(
  filters?: MarketplaceFilters
): Promise<Crop[]> {
  if (isBackendConfigured) {
    const queryParams: MarketplaceQueryParams = {
      search: filters?.search?.trim() || undefined,
      category:
        filters?.category && filters.category !== "All"
          ? filters.category
          : undefined,
      sort_by:
        filters?.sortBy === "price_asc"
          ? "price_low"
          : filters?.sortBy === "price_desc"
            ? "price_high"
            : "newest",
      page_size: 50,
    };

    const res = await fetchMarketplaceListings(queryParams);
    const mapped = (res.listings ?? []).map((item) =>
      mapBackendListingToCrop(item)
    );
    return filterAndSortCrops(mapped, filters);
  }

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from("listings")
      .select(
        "id, farmer_id, price, quantity, unit, image_url, availability, approval_status, created_at, crops!inner(crop_name, category, description), farmers(village, district)"
      )
      .eq("approval_status", "approved")
      .eq("availability", "available")
      .order("created_at", { ascending: false });

    if (error) {
      throw new Error(error.message);
    }

    const mapped = ((data as unknown as BackendListing[]) ?? []).map((item) =>
      mapBackendListingToCrop(item)
    );
    return filterAndSortCrops(mapped, filters);
  }

  const store = readDemoStore();
  const approved = attachFarmers(
    store.crops.filter((c) => c.status === "approved" && c.quantity_available > 0),
    store.profiles
  );
  return filterAndSortCrops(approved, filters);
}

export async function getCropById(cropId: string): Promise<Crop | null> {
  if (isBackendConfigured) {
    try {
      const res = await fetchMarketplaceListingById(cropId);
      return mapBackendListingToCrop(res.listing);
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        return null;
      }
      throw err;
    }
  }

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from("listings")
      .select(
        "id, farmer_id, price, quantity, unit, image_url, availability, approval_status, created_at, crops!inner(crop_name, category, description), farmers(village, district)"
      )
      .eq("id", cropId)
      .eq("approval_status", "approved")
      .eq("availability", "available")
      .single();

    if (error || !data) {
      return null;
    }

    return mapBackendListingToCrop(data as unknown as BackendListing);
  }

  const store = readDemoStore();
  const crops = attachFarmers(store.crops, store.profiles);
  return crops.find((c) => c.id === cropId) ?? null;
}

export async function getFarmerCrops(farmerId: string): Promise<Crop[]> {
  if (isBackendConfigured) {
    const res = await fetchMyListings();
    return (res.listings ?? []).map((item) => mapBackendListingToCrop(item));
  }

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from("listings")
      .select(
        "id, farmer_id, price, quantity, unit, image_url, availability, approval_status, created_at, crops(crop_name, category, description), farmers!inner(user_id, village, district)"
      )
      .eq("farmers.user_id", farmerId)
      .order("created_at", { ascending: false });

    if (error) {
      throw new Error(error.message);
    }

    return ((data as unknown as BackendListing[]) ?? []).map((item) =>
      mapBackendListingToCrop(item)
    );
  }

  const store = readDemoStore();
  const farmerCrops = attachFarmers(
    store.crops.filter((c) => c.farmer_id === farmerId),
    store.profiles
  );
  return farmerCrops.sort(
    (a, b) =>
      new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
}

export async function updateCropStock(
  cropId: string,
  quantityAvailable: number,
  pricePerUnit: number
): Promise<Crop> {
  if (isBackendConfigured) {
    const res = await updateListing(cropId, {
      quantity: quantityAvailable,
      price: pricePerUnit,
    });
    return mapBackendListingToCrop(res.listing);
  }

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from("listings")
      .update({
        quantity: quantityAvailable,
        price: pricePerUnit,
      })
      .eq("id", cropId)
      .select(
        "id, farmer_id, price, quantity, unit, image_url, availability, approval_status, created_at, crops(crop_name, category, description), farmers(village, district)"
      )
      .single();

    if (error || !data) {
      throw new Error(error?.message ?? "Failed to update crop stock.");
    }

    return mapBackendListingToCrop(data as unknown as BackendListing);
  }

  const store = readDemoStore();
  let updated: Crop | null = null;
  const nextCrops = store.crops.map((c) => {
    if (c.id !== cropId) return c;
    updated = {
      ...c,
      quantity_available: quantityAvailable,
      price_per_unit: pricePerUnit,
      updated_at: new Date().toISOString(),
    };
    return updated;
  });

  if (!updated) {
    throw new Error("Crop listing not found.");
  }

  saveDemoCrops(nextCrops);
  return attachFarmers([updated], store.profiles)[0];
}

export async function deleteCrop(cropId: string): Promise<void> {
  if (isBackendConfigured) {
    await deleteListing(cropId);
    return;
  }

  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from("listings").delete().eq("id", cropId);
    if (error) {
      throw new Error(error.message);
    }
    return;
  }

  const store = readDemoStore();
  saveDemoCrops(store.crops.filter((c) => c.id !== cropId));
}

export async function updateCropAvailability(
  cropId: string,
  availability: ListingAvailability
): Promise<Crop> {
  const res = await updateListing(cropId, { availability });
  return mapBackendListingToCrop(res.listing);
}

// ---------------------------------------------------------------------------
// Admin Moderation & Management
// ---------------------------------------------------------------------------

export async function getAdminCrops(
  statusFilter: CropStatus | "all" = "all"
): Promise<Crop[]> {
  if (isBackendConfigured) {
    if (statusFilter === "all") {
      const [pending, approved, rejected] = await Promise.all([
        fetchAdminListings("pending"),
        fetchAdminListings("approved"),
        fetchAdminListings("rejected"),
      ]);
      const combined = [
        ...(pending.listings ?? []),
        ...(approved.listings ?? []),
        ...(rejected.listings ?? []),
      ].map((item) => mapBackendListingToCrop(item));
      return combined.sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
    }

    const res = await fetchAdminListings(statusFilter);
    return (res.listings ?? []).map((item) => mapBackendListingToCrop(item));
  }

  if (isSupabaseConfigured && supabase) {
    let query = supabase
      .from("listings")
      .select(
        "id, farmer_id, listing_name, price, quantity, unit, location, harvest_date, is_organic, description, image_url, availability, approval_status, rejection_reason, created_at, crops(crop_name, category, description), farmers(village, district)"
      )
      .order("created_at", { ascending: false });

    if (statusFilter !== "all") {
      query = query.eq("approval_status", statusFilter);
    }

    const { data, error } = await query;
    if (error) {
      throw new Error(error.message);
    }
    return ((data as unknown as BackendListing[]) ?? []).map((item) =>
      mapBackendListingToCrop(item)
    );
  }

  const store = readDemoStore();
  const withFarmers = attachFarmers(store.crops, store.profiles).sort(
    (a, b) =>
      new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );

  if (statusFilter === "all") {
    return withFarmers;
  }

  return withFarmers.filter((c) => c.status === statusFilter);
}

export async function moderateCropListing(
  cropId: string,
  decision: Extract<CropStatus, "approved" | "rejected">,
  rejectionReason?: string
): Promise<Crop> {
  if (isBackendConfigured) {
    const res =
      decision === "approved"
        ? await approveAdminListing(cropId)
        : await rejectAdminListing(cropId, rejectionReason);

    return {
      id: res.listing.id,
      farmer_id: "",
      name: "Listing",
      category: "Other",
      description: "",
      price_per_unit: 0,
      unit: "kg",
      quantity_available: 0,
      location: "",
      is_organic: false,
      image_url: null,
      status: res.listing.approval_status,
      rejection_reason: res.listing.rejection_reason ?? null,
      created_at: new Date().toISOString(),
    };
  }

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from("listings")
      .update({
        approval_status: decision,
        rejection_reason:
          decision === "rejected" ? rejectionReason ?? null : null,
      })
      .eq("id", cropId)
      .select(
        "id, farmer_id, listing_name, price, quantity, unit, location, harvest_date, is_organic, description, image_url, availability, approval_status, rejection_reason, created_at, crops(crop_name, category, description), farmers(village, district)"
      )
      .single();

    if (error || !data) {
      throw new Error(error?.message ?? "Failed to update listing status.");
    }
    return mapBackendListingToCrop(data as unknown as BackendListing);
  }

  const store = readDemoStore();
  let updated: Crop | null = null;
  const nextCrops = store.crops.map((c) => {
    if (c.id !== cropId) return c;
    updated = {
      ...c,
      status: decision,
      rejection_reason:
        decision === "rejected" ? rejectionReason?.trim() || null : null,
      updated_at: new Date().toISOString(),
    };
    return updated;
  });

  if (!updated) {
    throw new Error("Crop listing not found.");
  }

  saveDemoCrops(nextCrops);
  return attachFarmers([updated], store.profiles)[0];
}

export async function fetchAdminOverview(): Promise<{
  success: boolean;
  overview: AdminOverview;
}> {
  return apiRequest("/api/admin/overview");
}

export async function fetchAdminUsers(): Promise<{
  success: boolean;
  count: number;
  users: AdminUserRecord[];
}> {
  return apiRequest("/api/admin/users");
}

export async function updateAdminUserRole(
  userId: string,
  role: UserRole
): Promise<{ success: boolean; message: string; user: AdminUserRecord }> {
  return apiRequest(`/api/admin/users/${encodeURIComponent(userId)}/role`, {
    method: "PATCH",
    body: { role },
  });
}

export async function fetchAdminOrders(): Promise<{
  success: boolean;
  count: number;
  orders: Order[];
}> {
  return apiRequest("/api/admin/orders");
}

export async function initiateOrderRefund(
  orderId: string,
  refundReference?: string
): Promise<{
  success: boolean;
  order_id: string;
  refund_status: string;
  refund_id: string | null;
}> {
  return apiRequest(`/api/payments/${encodeURIComponent(orderId)}/refund`, {
    method: "POST",
    body: refundReference?.trim()
      ? { refund_reference: refundReference.trim() }
      : undefined,
  });
}

// ---------------------------------------------------------------------------
// Shopping Cart, Checkout & Orders
// ---------------------------------------------------------------------------

export async function fetchCart(): Promise<CartResponse> {
  return apiRequest<CartResponse>("/api/cart/");
}

export async function addToCart(
  listingId: string,
  quantity: number
): Promise<{ success: boolean; message: string }> {
  return apiRequest("/api/cart/add", {
    method: "POST",
    body: { listing_id: listingId, quantity },
  });
}

export async function updateCartItem(
  itemId: string,
  quantity: number
): Promise<{ success: boolean; message: string }> {
  return apiRequest(`/api/cart/items/${encodeURIComponent(itemId)}`, {
    method: "PUT",
    body: { quantity },
  });
}

export async function removeCartItem(
  itemId: string
): Promise<{ success: boolean; message: string }> {
  return apiRequest(`/api/cart/items/${encodeURIComponent(itemId)}`, {
    method: "DELETE",
  });
}

export async function clearCart(): Promise<{
  success: boolean;
  message: string;
}> {
  return apiRequest("/api/cart/", { method: "DELETE" });
}

export async function checkoutCart(
  deliveryAddress: string
): Promise<CheckoutResponse> {
  return apiRequest<CheckoutResponse>("/api/orders/checkout", {
    method: "POST",
    body: { delivery_address: deliveryAddress },
  });
}

export async function fetchMyOrders(): Promise<{
  success: boolean;
  count: number;
  orders: Order[];
}> {
  return apiRequest("/api/orders/my-orders");
}

export async function fetchOrderById(
  orderId: string
): Promise<{ success: boolean; order: Order }> {
  return apiRequest(`/api/orders/${encodeURIComponent(orderId)}`);
}

export async function cancelOrder(orderId: string): Promise<{
  success: boolean;
  message: string;
  order_id: string;
  status: string;
  refund_status?: string | null;
}> {
  return apiRequest(`/api/orders/${encodeURIComponent(orderId)}/cancel`, {
    method: "POST",
  });
}

export async function fetchFarmerIncomingOrders(): Promise<{
  success: boolean;
  count: number;
  farmer_id: string;
  incoming_orders: FarmerIncomingOrderItem[];
}> {
  return apiRequest("/api/orders/farmer/incoming");
}

export async function updateFarmerOrderItemStatus(
  itemId: string,
  itemStatus: Exclude<OrderItemStatus, "pending">
): Promise<{
  success: boolean;
  message: string;
  item: { id: string; order_id: string; item_status: OrderItemStatus };
  order_status?: string;
}> {
  return apiRequest(
    `/api/orders/farmer/items/${encodeURIComponent(itemId)}/status`,
    {
      method: "PATCH",
      body: { item_status: itemStatus },
    }
  );
}

// ---------------------------------------------------------------------------
// Payments & Notifications
// ---------------------------------------------------------------------------

export async function initiatePayment(
  orderId: string
): Promise<PaymentInitiateResponse> {
  return apiRequest<PaymentInitiateResponse>(
    `/api/payments/initiate/${encodeURIComponent(orderId)}`,
    { method: "POST" }
  );
}

export async function fetchMyTransactions(): Promise<{
  success: boolean;
  count: number;
  transactions: PaymentRecord[];
}> {
  return apiRequest("/api/payments/my-transactions");
}

export async function fetchOrderPayments(orderId: string): Promise<{
  success: boolean;
  order_payment_status: string;
  payments: PaymentRecord[];
}> {
  return apiRequest(`/api/payments/order/${encodeURIComponent(orderId)}`);
}

export async function fetchNotifications(
  unreadOnly = false
): Promise<{
  success: boolean;
  count: number;
  unread_count: number;
  notifications: NotificationItem[];
}> {
  return apiRequest(
    `/api/notifications/?unread_only=${unreadOnly ? "true" : "false"}`
  );
}

export async function markNotificationRead(
  notificationId: string
): Promise<{ success: boolean }> {
  return apiRequest(
    `/api/notifications/${encodeURIComponent(notificationId)}/read`,
    { method: "PATCH" }
  );
}

export async function markAllNotificationsRead(): Promise<{
  success: boolean;
  message: string;
}> {
  return apiRequest("/api/notifications/read-all", { method: "PATCH" });
}
