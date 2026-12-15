export type UserRole = "farmer" | "consumer" | "admin";

export type CropStatus = "pending" | "approved" | "rejected";

export type CropCategory =
  | "Vegetables"
  | "Fruits"
  | "Grains"
  | "Pulses"
  | "Spices"
  | "Dairy & Honey"
  | "Other";

export interface Profile {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  role: UserRole;
  farm_name?: string | null;
  location: string;
  bio?: string | null;
  created_at: string;
}

export interface Crop {
  id: string;
  farmer_id: string;
  name: string;
  category: CropCategory;
  description: string;
  price_per_unit: number;
  unit: string;
  quantity_available: number;
  location: string;
  harvest_date?: string | null;
  is_organic: boolean;
  image_url: string | null;
  status: CropStatus;
  availability?: ListingAvailability;
  rejection_reason?: string | null;
  created_at: string;
  updated_at?: string;
  farmer?: Profile;
}

export interface RegisterPayload {
  full_name: string;
  email: string;
  password: string;
  phone: string;
  role: Extract<UserRole, "farmer" | "consumer">;
  farm_name?: string;
  location: string;
  village?: string;
  district?: string;
  bio?: string;
}

export interface RegisterResult {
  profile: Profile | null;
  emailConfirmationRequired: boolean;
  message: string;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface CreateCropPayload {
  name: string;
  category: CropCategory;
  description: string;
  price_per_unit: number;
  unit: string;
  quantity_available: number;
  location: string;
  harvest_date?: string;
  is_organic: boolean;
  image_file?: File | null;
  image_url?: string | null;
}

export interface UpdateProfilePayload {
  full_name: string;
  phone: string;
  farm_name?: string;
  location: string;
  bio?: string;
}

export interface MarketplaceFilters {
  search?: string;
  category?: CropCategory | "All";
  location?: string;
  organicOnly?: boolean;
  sortBy?: "newest" | "price_asc" | "price_desc";
}

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: Profile;
        Insert: Omit<Profile, "created_at"> & { created_at?: string };
        Update: Partial<Omit<Profile, "id" | "created_at">>;
        Relationships: [];
      };
      crops: {
        Row: Omit<Crop, "farmer">;
        Insert: Omit<Crop, "id" | "created_at" | "updated_at" | "farmer"> & {
          id?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Omit<Crop, "id" | "farmer_id" | "created_at" | "farmer">>;
        Relationships: [
          {
            foreignKeyName: "crops_farmer_id_fkey";
            columns: ["farmer_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}

// ---------------------------------------------------------------------------
// FastAPI Backend-Aligned Types
// ---------------------------------------------------------------------------

export type ListingAvailability = "available" | "unavailable";
export type ListingApprovalStatus = "pending" | "approved" | "rejected";

export interface BackendProfile {
  id: string;
  full_name: string | null;
  phone: string | null;
  role: UserRole;
  created_at: string;
}

export interface BackendFarmer {
  id: string;
  user_id: string;
  village: string;
  district: string;
  address: string | null;
}

export interface AuthProfileResponse {
  success: boolean;
  profile: BackendProfile;
  farmer: BackendFarmer | null;
}

export interface AuthMeResponse {
  success: boolean;
  message: string;
  user_id: string;
  email: string | null;
}

export interface FarmerProfileSetupPayload {
  full_name: string;
  phone?: string | null;
  village: string;
  district: string;
  address?: string | null;
}

export interface FarmerProfileUpdatePayload {
  full_name?: string | null;
  phone?: string | null;
  village?: string | null;
  district?: string | null;
  address?: string | null;
}

export interface ConsumerProfileUpdatePayload {
  full_name?: string | null;
  phone?: string | null;
}

export interface BackendCropCatalogItem {
  id: number;
  crop_name: string;
  category: string;
  description: string | null;
}

export interface BackendCropsResponse {
  success: boolean;
  count: number;
  data: BackendCropCatalogItem[];
}

export interface BackendListingCropSummary {
  crop_name: string;
  category: string;
  description?: string | null;
}

export interface BackendListingFarmerSummary {
  full_name?: string | null;
  phone?: string | null;
  village: string;
  district: string;
  address?: string | null;
  email?: string | null;
}

export interface BackendListing {
  id: string;
  farmer_id?: string;
  crop_id?: number;
  listing_name?: string | null;
  price: number;
  quantity: number;
  unit: string;
  location?: string | null;
  harvest_date?: string | null;
  is_organic?: boolean;
  description?: string | null;
  image_url: string | null;
  availability: ListingAvailability;
  approval_status?: ListingApprovalStatus;
  rejection_reason?: string | null;
  created_at: string;
  crops?: BackendListingCropSummary | null;
  farmers?: BackendListingFarmerSummary | null;
}

export interface ListingCreatePayload {
  crop_id: number;
  listing_name?: string | null;
  price: number;
  quantity: number;
  unit?: string;
  location?: string | null;
  harvest_date?: string | null;
  is_organic?: boolean;
  description?: string | null;
  image_url?: string | null;
  availability?: ListingAvailability;
}

export interface ListingUpdatePayload {
  crop_id?: number;
  listing_name?: string | null;
  price?: number;
  quantity?: number;
  unit?: string;
  location?: string | null;
  harvest_date?: string | null;
  is_organic?: boolean;
  description?: string | null;
  image_url?: string | null;
  availability?: ListingAvailability;
}

export interface MarketplaceQueryParams {
  search?: string;
  category?: string;
  min_price?: number;
  max_price?: number;
  sort_by?: "newest" | "price_low" | "price_high";
  page?: number;
  page_size?: number;
}

export interface MarketplaceListResponse {
  success: boolean;
  count: number;
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
  listings: BackendListing[];
}

export interface MarketplaceDetailResponse {
  success: boolean;
  listing: BackendListing;
}

export interface FarmerListingsResponse {
  success: boolean;
  count: number;
  listings: BackendListing[];
}

export interface FarmerListingResponse {
  success: boolean;
  message?: string;
  listing: BackendListing;
}

export interface AdminListingsResponse {
  success: boolean;
  count: number;
  listings: BackendListing[];
}

export interface AdminModerationResponse {
  success: boolean;
  message: string;
  listing: {
    id: string;
    approval_status: ListingApprovalStatus;
    rejection_reason?: string | null;
  };
}

export interface ImageUploadResponse {
  success: boolean;
  message: string;
  image: {
    file_name: string;
    file_path: string;
    image_url: string;
    content_type: string;
    size_bytes: number;
  };
}

// ---------------------------------------------------------------------------
// Cart, Orders, Payments, Notifications & Admin Types
// ---------------------------------------------------------------------------

export interface CartListingSummary {
  id: string;
  price: number;
  quantity: number;
  unit: string;
  availability: ListingAvailability;
  crops?: {
    crop_name: string;
    category: string;
  } | null;
  farmers?: {
    village: string;
    district: string;
  } | null;
}

export interface CartItem {
  id: string;
  listing_id: string;
  quantity: number;
  added_at: string;
  listings: CartListingSummary;
}

export interface CartResponse {
  success: boolean;
  cart_id: string;
  item_count: number;
  total: number;
  items: CartItem[];
}

export interface CheckoutResponse {
  success?: boolean;
  order_id?: string;
  total_amount?: number;
  message?: string;
}

export type OrderItemStatus =
  | "pending"
  | "confirmed"
  | "preparing"
  | "shipped"
  | "delivered"
  | "cancelled";

export interface OrderItem {
  id: string;
  listing_id: string;
  farmer_id?: string;
  crop_id?: number;
  crop_name: string;
  quantity: number;
  unit: string;
  unit_price: number;
  subtotal: number;
  item_status: OrderItemStatus;
}

export interface Order {
  id: string;
  consumer_id?: string;
  delivery_address: string;
  total_amount: number;
  status: string;
  payment_status: string;
  payment_method?: string;
  created_at: string;
  updated_at?: string;
  order_items: OrderItem[];
}

export interface FarmerIncomingOrderItem extends OrderItem {
  order_id: string;
  created_at: string;
  orders: {
    id: string;
    consumer_id: string;
    delivery_address: string;
    total_amount: number;
    status: string;
    payment_status: string;
    created_at: string;
  };
}

export interface PaymentInitiateResponse {
  success: boolean;
  message: string;
  payment_url: string;
  checkout_method: string;
  checkout_fields: Record<string, string>;
}

export interface PaymentRecord {
  id: string;
  order_id: string;
  transaction_id: string;
  gateway: string;
  amount: string | number;
  status: string;
  provider_reference?: string | null;
  payment_mode?: string | null;
  refund_status?: string | null;
  refund_amount?: string | number | null;
  created_at: string;
  verified_at?: string | null;
}

export interface NotificationItem {
  id: string;
  user_id: string;
  event_type: string;
  title: string;
  message: string;
  related_id?: string | null;
  is_read: boolean;
  created_at: string;
  read_at?: string | null;
}

export interface AdminOverview {
  listings: {
    pending: number;
    approved: number;
    rejected: number;
    total: number;
  };
  users: {
    total: number;
    farmers: number;
    consumers: number;
    admins: number;
  };
  orders: {
    total: number;
    paid: number;
    pending: number;
    cancelled: number;
  };
}

export interface AdminUserRecord {
  id: string;
  full_name: string | null;
  phone: string | null;
  role: UserRole;
  created_at: string;
  farmer?: BackendFarmer | null;
}

