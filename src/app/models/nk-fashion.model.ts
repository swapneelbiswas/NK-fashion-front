/**
 * NK Fashion API v1 TypeScript Models & Enums
 * Derived from docs/api/openapi.json (OpenAPI 3.0.3).
 */

/**
 * Standard API error payload.
 */
export interface ErrorMessage {
  message: string;
}

/**
 * Payload for signing in (POST /api/Auth/login).
 */
export interface LoginRequest {
  /** Email address or phone number. */
  identifier: string;
  password: string;
}

/**
 * Payload for renewing an expired access token (POST /api/Auth/refresh).
 */
export interface RefreshTokenRequest {
  refreshToken: string;
}

/**
 * Token pair returned by both /api/Auth/login and /api/Auth/refresh.
 */
export interface AuthTokenResponse {
  accessToken: string;
  refreshToken: string;
}

/**
 * Full response of the login, registration and refresh endpoints.
 */
export interface AuthResponse extends AuthTokenResponse {
  accessTokenExpiresAtUtc: string;
  refreshTokenExpiresAtUtc: string;
  userId: string;
  /** 0 for employees. */
  customerId: number;
  email?: string | null;
  phoneNumber?: string | null;
  /** Empty for employees. */
  firstName: string;
  lastName: string;
  emailVerified: boolean;
  phoneVerified: boolean;
  roles: string[];
}

/**
 * Payload for POST /api/Auth/register. Needs an email with its code, a phone
 * number with its Firebase token, or both.
 */
export interface RegisterCustomerRequest {
  firstName: string;
  lastName: string;
  password: string;
  email?: string;
  emailOtp?: string;
  phoneNumber?: string;
  firebaseIdToken?: string;
}

/**
 * Product classification enum as the API writes it.
 */
export enum ProductType {
  Clothing = 'Clothing',
  Jewellery = 'Jewellery',
  Accessories = 'Accessories',
}

/**
 * Display labels for ProductType enum values.
 */
export const PRODUCT_TYPE_LABELS: Record<ProductType, string> = {
  [ProductType.Clothing]: 'Clothing',
  [ProductType.Jewellery]: 'Jewellery',
  [ProductType.Accessories]: 'Accessories',
};

/**
 * Pricing method for jewellery variants as the API writes it.
 */
export enum JewelleryPricingMethod {
  FixedPrice = 'FixedPrice',
  WeightBased = 'WeightBased',
}

/**
 * Display labels for JewelleryPricingMethod enum values.
 */
export const JEWELLERY_PRICING_METHOD_LABELS: Record<JewelleryPricingMethod, string> = {
  [JewelleryPricingMethod.FixedPrice]: 'Fixed Price',
  [JewelleryPricingMethod.WeightBased]: 'Weight Based',
};

/**
 * Inventory status enum for individually tracked jewellery items.
 */
export enum JewelleryItemStatus {
  InStock = 'InStock',
  Reserved = 'Reserved',
  Sold = 'Sold',
  Returned = 'Returned',
  Damaged = 'Damaged',
  Transferred = 'Transferred',
}

/**
 * String status returned by JewelleryItemResponse.status.
 */
export type JewelleryItemStatusName = `${JewelleryItemStatus}`;

/**
 * Display labels for JewelleryItemStatus values.
 */
export const JEWELLERY_ITEM_STATUS_LABELS: Record<JewelleryItemStatus, JewelleryItemStatusName> = {
  [JewelleryItemStatus.InStock]: 'InStock',
  [JewelleryItemStatus.Reserved]: 'Reserved',
  [JewelleryItemStatus.Sold]: 'Sold',
  [JewelleryItemStatus.Returned]: 'Returned',
  [JewelleryItemStatus.Damaged]: 'Damaged',
  [JewelleryItemStatus.Transferred]: 'Transferred',
};

/**
 * Brand entity returned by /api/brands endpoints.
 */
export interface BrandResponse {
  id: number;
  name: string;
  slug: string;
  description?: string | null;
  isActive: boolean;
}

/**
 * Payload for creating a brand (POST /api/brands).
 */
export interface CreateBrandRequest {
  name: string;
  description?: string | null;
}

/**
 * Payload for updating a brand (PUT /api/brands/{id}).
 */
export interface UpdateBrandRequest {
  name: string;
  description?: string | null;
  isActive?: boolean;
}

/**
 * Hierarchical category node returned by /api/categories endpoints.
 */
export interface CategoryResponse {
  id: number;
  name: string;
  slug: string;
  parentCategoryId?: number | null;
  isActive: boolean;
  subCategories: CategoryResponse[];
}

/**
 * Payload for creating a category (POST /api/categories).
 */
export interface CreateCategoryRequest {
  name: string;
  parentCategoryId?: number | null;
}

/**
 * Payload for updating a category (PUT /api/categories/{id}).
 */
export interface UpdateCategoryRequest {
  name: string;
  parentCategoryId?: number | null;
  isActive?: boolean;
}

/**
 * Summary of a category attached to a product.
 */
export interface ProductCategoryResponse {
  id: number;
  name: string;
  slug: string;
}

/**
 * Product entity returned by /api/products endpoints.
 */
export interface ProductResponse {
  id: number;
  name: string;
  slug: string;
  description: string;
  productType: ProductType;
  categories: ProductCategoryResponse[];
  brandId?: number | null;
  brand?: string | null;
  isActive: boolean;
  isFeatured: boolean;
  createdAtUtc: string;
  /** Always empty in create and update responses. */
  images?: ProductImageResponse[];
}

/**
 * Photo of a product. `imageUrl` is relative to the API's address.
 */
export interface ProductImageResponse {
  id: number;
  productId: number;
  imageUrl: string;
  altText?: string | null;
  displayOrder: number;
  isPrimary: boolean;
  fileSizeBytes: number;
  createdAtUtc: string;
}

/**
 * Query parameters for GET /api/products.
 */
export interface GetProductsQuery {
  search?: string;
  categoryId?: number;
  brandId?: number;
  productType?: ProductType;
  isActive?: boolean;
  isFeatured?: boolean;
}

/**
 * Payload for creating a product (POST /api/products).
 */
export interface CreateProductRequest {
  name: string;
  description?: string | null;
  categoryIds: number[];
  brandId?: number | null;
  productType?: ProductType;
  isFeatured?: boolean;
}

/**
 * Payload for updating a product (PUT /api/products/{id}).
 */
export interface UpdateProductRequest {
  name: string;
  description?: string | null;
  categoryIds: number[];
  brandId?: number | null;
  productType?: ProductType;
  isFeatured?: boolean;
  isActive?: boolean;
}

/**
 * Product variant entity returned by /api/products/{productId}/variants endpoints.
 */
export interface ProductVariantResponse {
  id: number;
  productId: number;
  sku: string;
  size?: string | null;
  colour?: string | null;
  price: number;
  isActive: boolean;
  createdAtUtc: string;
  barcode?: string | null;
}

/**
 * Payload for creating a product variant (POST /api/products/{productId}/variants).
 */
export interface CreateProductVariantRequest {
  sku: string;
  size?: string | null;
  colour?: string | null;
  price?: number;
}

/**
 * Payload for updating a product variant (PUT /api/products/{productId}/variants/{id}).
 */
export interface UpdateProductVariantRequest {
  sku: string;
  size?: string | null;
  colour?: string | null;
  price?: number;
  isActive?: boolean;
}

/**
 * Precious metal type entity (e.g., Gold, Silver).
 */
export interface MetalTypeResponse {
  id: number;
  name: string;
  code: string;
  isActive: boolean;
}

/**
 * Payload for creating a metal type (POST /api/metaltypes).
 */
export interface CreateMetalTypeRequest {
  name: string;
  code: string;
}

/**
 * Metal purity entity linked to a metal type (e.g., 22K, 18K).
 */
export interface MetalPurityResponse {
  id: number;
  metalTypeId: number;
  metalType: string;
  name: string;
  purityPercentage: number;
  isActive: boolean;
}

/**
 * Payload for creating a metal purity (POST /api/metalpurities).
 */
export interface CreateMetalPurityRequest {
  metalTypeId: number;
  name: string;
  purityPercentage?: number;
}

/**
 * Time-effective metal rate per gram.
 */
export interface MetalRateResponse {
  id: number;
  metalTypeId: number;
  metalType: string;
  metalPurityId: number;
  metalPurity: string;
  ratePerGram: number;
  currencyCode: string;
  effectiveFromUtc: string;
  effectiveToUtc?: string | null;
  rateSource: string;
  isManualOverride: boolean;
  createdAtUtc: string;
}

/**
 * Payload for creating a metal rate (POST /api/metalrates).
 */
export interface CreateMetalRateRequest {
  metalTypeId: number;
  metalPurityId: number;
  ratePerGram?: number;
  currencyCode: string;
  effectiveFromUtc?: string;
  rateSource: string;
  isManualOverride?: boolean;
}

/**
 * Jewellery configuration linked to a product variant.
 */
export interface JewelleryDetailResponse {
  id: number;
  productVariantId: number;
  sku: string;
  metalTypeId: number;
  metalType: string;
  metalPurityId: number;
  metalPurity: string;
  purityPercentage: number;
  pricingMethod: JewelleryPricingMethod;
  makingChargePercentage: number;
  stoneCharge: number;
  certificationNumber?: string | null;
  isIndividuallyTracked: boolean;
}

/**
 * Payload for creating a jewellery detail configuration (POST /api/jewellerydetails).
 */
export interface CreateJewelleryDetailRequest {
  productVariantId: number;
  metalTypeId: number;
  metalPurityId: number;
  pricingMethod?: JewelleryPricingMethod;
  makingChargePercentage?: number;
  stoneCharge?: number;
  certificationNumber?: string | null;
  isIndividuallyTracked?: boolean;
}

/**
 * Individually tracked, barcoded jewellery piece with live pricing breakdown.
 */
export interface JewelleryItemResponse {
  id: number;
  jewelleryDetailId: number;
  barcode: string;
  productName: string;
  metalType: string;
  metalPurity: string;
  grossWeightGrams: number;
  netMetalWeightGrams: number;
  stoneWeightCarats: number;
  goldRatePerGram: number;
  goldValue: number;
  makingChargePercentage: number;
  makingChargeAmount: number;
  stoneCharge: number;
  sellingPrice: number;
  currencyCode: string;
  rateSource: string;
  pricedAtUtc: string;
  status: JewelleryItemStatusName;
  createdAtUtc: string;
}

/**
 * Paginated jewellery items response from GET /api/jewellery-items.
 */
export interface PagedJewelleryItemResponse {
  items: JewelleryItemResponse[];
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
  hasPreviousPage: boolean;
  hasNextPage: boolean;
}

/**
 * Sort options supported by GET /api/jewellery-items.
 */
export type JewelleryItemSortBy =
  | 'newest'
  | 'oldest'
  | 'price_low'
  | 'price_high'
  | 'name';

/**
 * Query parameters for GET /api/jewellery-items.
 */
export interface GetJewelleryItemsQuery {
  search?: string;
  metalTypeId?: number;
  metalPurityId?: number;
  status?: JewelleryItemStatus;
  minPrice?: number;
  maxPrice?: number;
  sortBy?: JewelleryItemSortBy;
  page?: number;
  pageSize?: number;
}

/**
 * Payload for creating an individually tracked jewellery item (POST /api/jewellery-items/{jewelleryDetailId}).
 */
export interface CreateJewelleryItemRequest {
  grossWeightGrams?: number;
  netMetalWeightGrams?: number;
  stoneWeightCarats?: number;
  fixedSellingPrice?: number | null;
  makingChargePercentage?: number | null;
  stoneCharge?: number | null;
  currencyCode?: string;
}

/**
 * Payload for updating a jewellery item's status (PATCH /api/jewellery-items/{id}/status).
 */
export interface UpdateJewelleryItemStatusRequest {
  status: JewelleryItemStatus;
}

/** A shop or warehouse (/api/store-locations). */
export interface StoreLocationResponse {
  id: number;
  name: string;
  code: string;
  locationType: string;
  isActive: boolean;
}

/** Payload for creating a store location. */
export interface CreateStoreLocationRequest {
  name: string;
  code: string;
  locationType: string;
}

/** Payload for updating a store location. */
export interface UpdateStoreLocationRequest extends CreateStoreLocationRequest {
  isActive: boolean;
}

/** Stock of one variant at one location (GET /api/inventory). */
export interface InventoryBalanceResponse {
  productVariantId: number;
  sku: string;
  productName: string;
  size?: string | null;
  colour?: string | null;
  storeLocationId: number;
  storeLocationName: string;
  quantityOnHand: number;
  quantityReserved: number;
  quantityAvailable: number;
  barcode?: string | null;
}

/** Filters for stock levels and stock history. */
export interface InventoryQuery {
  storeLocationId?: number;
  productVariantId?: number;
}

/** Payload for receiving stock. */
export interface ReceiveStockRequest {
  productVariantId: number;
  storeLocationId: number;
  quantity: number;
  reference?: string;
  notes?: string;
}

/** Payload for correcting stock. */
export interface AdjustStockRequest {
  productVariantId: number;
  storeLocationId: number;
  /** Positive to add, negative to remove. */
  quantityChange: number;
  reason: string;
}

/** Payload for moving stock. It takes effect immediately. */
export interface TransferStockRequest {
  productVariantId: number;
  fromStoreLocationId: number;
  toStoreLocationId: number;
  quantity: number;
  reference?: string;
  notes?: string;
}

/** One entry of the stock history. */
export interface StockMovementResponse {
  id: number;
  productVariantId: number;
  sku: string;
  productName: string;
  storeLocationId: number;
  storeLocationName: string;
  movementType: string;
  quantityChange: number;
  reference: string;
  notes: string;
  createdAtUtc: string;
}

/** Payload for putting a jewellery piece in stock (POST /api/jewellery-stock/receive). */
export interface ReceiveJewelleryStockRequest {
  jewelleryItemId: number;
  storeLocationId: number;
  reference?: string;
  notes?: string;
}

/** One entry of a jewellery piece's stock history. */
export interface JewelleryStockMovementResponse {
  id: number;
  jewelleryItemId: number;
  barcode: string;
  productName: string;
  storeLocationId: number;
  storeLocationName: string;
  movementType: string;
  quantityChange: number;
  reference: string;
  notes: string;
  createdAtUtc: string;
}

/** What a barcode belongs to (GET /api/barcodes/{barcode}). */
export interface BarcodeLookupResponse {
  barcode: string;
  itemType: 'Product' | 'Jewellery';
  productId: number;
  productName: string;
  productVariantId?: number | null;
  sku?: string | null;
  size?: string | null;
  colour?: string | null;
  jewelleryItemId?: number | null;
  metalType?: string | null;
  metalPurity?: string | null;
  price: number;
  status: string;
}

/** Barcode created for a variant. */
export interface VariantBarcodeResponse {
  productVariantId: number;
  barcode: string;
}

/** Customer record (/api/customers). */
export interface CustomerResponse {
  id: number;
  firstName: string;
  lastName: string;
  fullName: string;
  phone: string;
  email?: string | null;
  addressLine1?: string | null;
  addressLine2?: string | null;
  suburb?: string | null;
  state?: string | null;
  postcode?: string | null;
  country?: string | null;
  notes?: string | null;
  isActive: boolean;
  createdAtUtc: string;
  updatedAtUtc?: string | null;
}

/** Payload for creating a customer. */
export interface CreateCustomerRequest {
  firstName: string;
  lastName: string;
  phone: string;
  email?: string | null;
  addressLine1?: string | null;
  addressLine2?: string | null;
  suburb?: string | null;
  state?: string | null;
  postcode?: string | null;
  country?: string | null;
  notes?: string | null;
}

/** Payload for updating a customer. */
export interface UpdateCustomerRequest extends CreateCustomerRequest {
  isActive: boolean;
}

/** Filters for GET /api/customers. */
export interface CustomerQuery {
  search?: string;
  isActive?: boolean;
  page?: number;
  pageSize?: number;
}

export type OrderChannel = 'Online' | 'POS' | 'Admin';

export type OrderStatus =
  | 'Draft'
  | 'PendingPayment'
  | 'Confirmed'
  | 'Processing'
  | 'Completed'
  | 'Cancelled';

/** Order line: a product variant or one jewellery piece, never both. */
export interface CreateOrderItemRequest {
  productVariantId?: number;
  jewelleryItemId?: number;
  quantity: number;
}

/** Payload for POST /api/orders. The new order is a draft. */
export interface CreateOrderRequest {
  customerId?: number;
  storeLocationId: number;
  channel: OrderChannel;
  items: CreateOrderItemRequest[];
  notes?: string;
  shippingAddressLine1?: string;
  shippingAddressLine2?: string;
  shippingSuburb?: string;
  shippingState?: string;
  shippingPostcode?: string;
  shippingCountry?: string;
}

/** Line of an order. */
export interface OrderItemResponse {
  id: number;
  productVariantId?: number | null;
  jewelleryItemId?: number | null;
  productName: string;
  sku?: string | null;
  barcode?: string | null;
  quantity: number;
  unitPrice: number;
  discountAmount: number;
  taxAmount: number;
  lineTotal: number;
}

/** Fields that every order response has. */
export interface OrderSummary {
  id: number;
  orderNumber: string;
  channel: OrderChannel;
  status: OrderStatus;
  currencyCode: string;
  grandTotal: number;
  createdAtUtc: string;
}

/** Order with its lines (/api/orders and /api/admin/orders/{id}). */
export interface OrderResponse extends OrderSummary {
  customerId?: number | null;
  customerName: string;
  customerEmail?: string | null;
  customerPhone?: string | null;
  storeLocationId?: number | null;
  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  shippingTotal: number;
  confirmedAtUtc?: string | null;
  completedAtUtc?: string | null;
  cancelledAtUtc?: string | null;
  items: OrderItemResponse[];
  requiresDelivery: boolean;
  trackingNumber?: string | null;
  trackingProvider?: string | null;
  trackingUrl?: string | null;
  dispatchedAtUtc?: string | null;
  cancellationReason?: string | null;
}

/** Row of GET /api/admin/orders. */
export interface AdminOrderListItem extends OrderSummary {
  customerName: string;
  customerEmail?: string | null;
  customerPhone?: string | null;
}

/** Filters for GET /api/admin/orders. */
export interface AdminOrderQuery {
  search?: string;
  status?: OrderStatus;
  channel?: OrderChannel;
  fromUtc?: string;
  toUtc?: string;
  page?: number;
  pageSize?: number;
}

/** Page of GET /api/admin/orders. */
export interface PagedAdminOrders {
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  items: AdminOrderListItem[];
}

/** Payload for PUT /api/admin/orders/{id}/delivery. */
export interface UpdateOrderDeliveryRequest {
  requiresDelivery: boolean;
  trackingProvider?: string | null;
  trackingNumber?: string | null;
  trackingUrl?: string | null;
}

/** Row of GET /api/account/orders. */
export interface CustomerOrderResponse extends OrderSummary {
  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  shippingTotal: number;
  totalItems: number;
  completedAtUtc?: string | null;
}

/** The signed-in customer's order with its lines. */
export interface CustomerOrderDetailResponse extends CustomerOrderResponse {
  customerName: string;
  customerEmail?: string | null;
  customerPhone?: string | null;
  shippingAddressLine1?: string | null;
  shippingAddressLine2?: string | null;
  shippingSuburb?: string | null;
  shippingState?: string | null;
  shippingPostcode?: string | null;
  shippingCountry?: string | null;
  notes?: string | null;
  items: OrderItemResponse[];
}

/** Page of GET /api/account/orders. */
export interface PagedCustomerOrders {
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  orders: CustomerOrderResponse[];
}

/** Payload for PUT /api/account/profile. Fields left out are cleared. */
export interface UpdateCustomerProfileRequest {
  firstName: string;
  lastName: string;
  addressLine1?: string | null;
  addressLine2?: string | null;
  suburb?: string | null;
  state?: string | null;
  postcode?: string | null;
  country?: string | null;
}

/** The signed-in customer (GET /api/account/profile). */
export interface CustomerProfileResponse extends UpdateCustomerProfileRequest {
  customerId: number;
  email?: string | null;
  phoneNumber?: string | null;
  emailVerified: boolean;
  phoneVerified: boolean;
}

export type EmployeeRole = 'Admin' | 'Staff';

/** Employee account (/api/admin/users). */
export interface EmployeeResponse {
  id: string;
  email: string;
  fullName: string;
  role: string;
  isActive: boolean;
  emailConfirmed: boolean;
}

/** Payload for inviting an employee by email. */
export interface CreateEmployeeRequest {
  email: string;
  fullName: string;
  role: EmployeeRole;
}

/** Payload for accepting an employee invitation. */
export interface AcceptInvitationRequest {
  userId: string;
  token: string;
  password: string;
}

/** Period for the dashboard figures. */
export interface DashboardPeriod {
  fromUtc?: string;
  toUtc?: string;
}

/** Figures of GET /api/admin/dashboard/overview. */
export interface DashboardOverviewResponse {
  totalOrders: number;
  totalSales: number;
  averageOrderValue: number;
  totalCustomers: number;
  totalProducts: number;
  lowStockVariants: number;
  outOfStockVariants: number;
  fromUtc: string;
  toUtc: string;
}

/** Sales of one day. */
export interface DailySalesResponse {
  date: string;
  orderCount: number;
  sales: number;
}

/** Row of the recent orders on the dashboard. */
export interface RecentOrderResponse {
  id: number;
  orderNumber: string;
  customerName: string;
  customerEmail?: string | null;
  channel: string;
  status: string;
  grandTotal: number;
  createdAtUtc: string;
}

/** Variant that is running out at a location. */
export interface LowStockResponse {
  productVariantId: number;
  productName: string;
  sku: string;
  size?: string | null;
  colour?: string | null;
  storeLocation: string;
  quantityOnHand: number;
  quantityReserved: number;
  quantityAvailable: number;
}

/** Best-selling product. */
export interface TopSellingProductResponse {
  productName: string;
  quantitySold: number;
  revenue: number;
}

export type CustomDressMeasurementType = 'StandardSize' | 'CustomMeasurements';

export type CustomDressOrderStatus =
  | 'Submitted'
  | 'UnderReview'
  | 'QuotationSent'
  | 'AwaitingCustomerApproval'
  | 'Approved'
  | 'Rejected'
  | 'AwaitingDeposit'
  | 'DepositPaid'
  | 'InProduction'
  | 'ReadyForCollection'
  | 'Completed'
  | 'Cancelled';

/** One body measurement of a custom dress. */
export interface CustomDressMeasurement {
  measurementName: string;
  value: number;
  unit: string;
  notes?: string | null;
}

/** Payload for requesting a custom dress. */
export interface CreateCustomDressOrderRequest {
  outfitType: string;
  description?: string | null;
  measurementType: CustomDressMeasurementType;
  standardSize?: string | null;
  requiredDateUtc?: string | null;
  measurements: CustomDressMeasurement[];
}

/** Reference picture of a custom dress. The file needs the customer's token. */
export interface CustomDressImageResponse {
  id: number;
  imageUrl: string;
  originalFileName?: string | null;
  uploadedAtUtc: string;
}

/** Custom dress order. */
export interface CustomDressOrderResponse {
  id: number;
  customerId: number;
  outfitType: string;
  description?: string | null;
  measurementType: CustomDressMeasurementType;
  standardSize?: string | null;
  status: CustomDressOrderStatus;
  quotedPrice?: number | null;
  depositAmount?: number | null;
  depositPercentage?: number | null;
  amountPaid?: number | null;
  requiredDateUtc?: string | null;
  createdAtUtc: string;
  measurements: Array<CustomDressMeasurement & { id: number }>;
  images: CustomDressImageResponse[];
}

/** Payload for quoting a custom dress. Give the deposit as an amount or a percentage. */
export interface CustomDressQuotationRequest {
  quotedPrice: number;
  quotationNotes?: string | null;
  requiresDeposit: boolean;
  depositAmount?: number | null;
  depositPercentage?: number | null;
}

/**
 * Sample weather forecast schema from /WeatherForecast.
 */
export interface WeatherForecast {
  date: string;
  temperatureC: number;
  temperatureF: number;
  summary?: string | null;
}

