/**
 * Couche API — point d'entrée unique
 * --------------------------------------------------------------------------
 * Toute la communication frontend ↔ backend passe par ce dossier.
 * Les composants/hooks/services n'importent JAMAIS `fetch` directement :
 * ils utilisent les modules exportés ici (ou leurs imports ciblés).
 *
 * Séparation stricte :
 *   composants → hooks/services → lib/api (cette couche) → backend REST/WS
 */

export * from "./config";
export * from "./types";
export * from "./session";
export { apiFetch, ApiError } from "./http";
export { authApi } from "./auth";
export {
  usersApi,
  type ApiProfile,
  type ApiAffiliationDetails,
  type ApiReferee,
  type ApiPointTransaction,
} from "./users";
export { adminApi } from "./admin";
export { shopsApi, type ApiTeamMember } from "./shops";
export { catalogueApi } from "./catalogue";
export { ordersApi } from "./orders";
export { dashboardApi, type ApiMultiStoreAnalytics } from "./dashboard";
export { productsApi } from "./products";
export { categoriesApi } from "./categories";
export { brandsApi } from "./brands";
export {
  searchApi,
  type ApiSearchPagination,
  type ApiSearchSort,
  type ApiSearchOptions,
} from "./search";
export { reviewsApi, type ApiCreatedReview } from "./reviews";
export {
  moderationApi,
  REPORT_REASONS,
  type ApiModerationReport,
  type ApiModerationTargetType,
} from "./moderation";
export {
  metadataApi,
  type AttributeInput,
  type AttributeOptionInput,
} from "./metadata";
export {
  messagingApi,
  createMessagingSocket,
  ApiMessagingError,
} from "./messaging";
export { notificationsApi, type ApiNotification } from "./notifications";
export {
  toPublicProduct,
  toShopConfig,
  toShopConfigPatch,
  toDashboardProduct,
  toOrder,
  toCustomer,
  toOverview,
  toStats,
  toOrderRecord,
  toApiOrderStatus,
  toApiPaymentMethod,
  initialsOf,
  shortDate,
  publicProductImage,
  orderStatusLabel,
  paymentMethodLabel,
} from "./mappers";
export { refundsApi } from "./refunds";
export {
  trafficApi,
  type ApiTrafficSummary,
  type ApiBoutiqueTraffic,
  type ApiTrafficTotals,
} from "./traffic";
