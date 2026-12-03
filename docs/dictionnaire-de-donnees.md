# Dictionnaire de données — ZennShop

_Généré le 2026-12-01T20:10:31.936Z depuis schema.prisma (DMMF Prisma) + registre des métadonnées._

## 1. Métadonnées gouvernées

| Clé | Libellé | Type | Unité | Filtre | Usage | Catégories |
| --- | --- | --- | --- | --- | --- | --- |
| `couleur` | Couleur | ENUM | — | oui | 150 | telephone, audio, accessoires, mode, tech, tissus, artisanat |
| `taille` | Taille | ENUM | — | oui | 52 | mode |
| `matiere` | Matière | TEXT | — | oui | 157 | accessoires, mode, beaute, tissus, artisanat |
| `poids` | Poids | NUMBER | g | oui | 90 | beaute, tissus, artisanat |
| `dimensions` | Dimensions | TEXT | — | non | 68 | accessoires, tissus, artisanat |
| `garantie` | Garantie | NUMBER | mois | oui | 30 | telephone, audio, tech |
| `etat` | État | ENUM | — | oui | 51 | mode |
| `capacite` | Contenance | NUMBER | mL | oui | 37 | beaute |
| `stockage` | Stockage | NUMBER | Go | oui | 28 | telephone, tech |
| `connectivite` | Connectivité | TEXT | — | non | 30 | telephone, audio, tech |
| `alimentation` | Alimentation | ENUM | — | oui | 30 | telephone, audio, tech |
| `date_expiration` | Date d’expiration | DATE | — | non | 37 | beaute |

## 2. Taxonomie de plateforme

| Slug | Catégorie | Attributs | Produits |
| --- | --- | --- | --- |
| `accessoires` | Accessoires | matiere, couleur, dimensions | 15 |
| `artisanat` | Artisanat | matiere, poids, dimensions, couleur | 23 |
| `audio` | Audio | couleur, connectivite, garantie, alimentation | 2 |
| `beaute` | Beauté & Soins | matiere, capacite, poids, date_expiration | 37 |
| `tech` | High-Tech | couleur, connectivite, stockage, garantie, alimentation | 25 |
| `mode` | Mode & Vêtements | taille, matiere, couleur, etat | 52 |
| `tissus` | Tissus Wax | matiere, dimensions, poids, couleur | 30 |
| `telephone` | Téléphones | stockage, couleur, connectivite, garantie, alimentation | 3 |

## 3. Structure de la base

### User

| Champ | Type | Requis | Liste |
| --- | --- | --- | --- |
| id | String | oui | non |
| email | String | oui | non |
| password | String | non | non |
| googleId | String | non | non |
| facebookId | String | non | non |
| authProvider | String | non | non |
| name | String | non | non |
| phone | String | non | non |
| avatarUrl | String | non | non |
| role | Role | oui | non |
| status | UserStatus | oui | non |
| refreshTokenHash | String | non | non |
| defaultAddress | String | non | non |
| defaultCity | String | non | non |
| defaultPaymentMethod | PaymentMethod | non | non |
| pointsBalance | Int | oui | non |
| referralCode | String | non | non |
| referredById | String | non | non |
| createdAt | DateTime | oui | non |
| updatedAt | DateTime | oui | non |
| adminLogs | AdminLog | oui | oui |
| adminNotes | AdminNote | oui | oui |
| boutiques | Boutique | oui | oui |
| conversations | Conversation | oui | oui |
| messages | Message | oui | oui |
| reportsSubmitted | ModerationReport | oui | oui |
| reportsResolved | ModerationReport | oui | oui |
| orders | Order | oui | oui |
| settingsUpdates | PlatformSettings | oui | oui |
| pointTransactions | PointTransaction | oui | oui |
| refundRequests | RefundRequest | oui | oui |
| teamInvitations | TeamMember | oui | oui |
| teamMemberships | TeamMember | oui | oui |
| referredBy | User | non | non |
| referees | User | oui | oui |
| courierProfile | CourierProfile | non | non |
| ownedAgencies | DeliveryAgency | oui | oui |
| addressSnapshots | AddressSnapshot | oui | oui |
| customerShipments | Shipment | oui | oui |
| courierConversations | Conversation | oui | oui |
| deliveryDisputes | DeliveryDispute | oui | oui |
| storedObjects | StoredObject | oui | oui |
| kycDossiers | KycDossier | oui | oui |
| verificationDocuments | VerificationDocument | oui | oui |
| legalAcceptances | LegalAcceptance | oui | oui |
| productChangeLogs | ProductChangeLog | oui | oui |

### Boutique

| Champ | Type | Requis | Liste |
| --- | --- | --- | --- |
| id | String | oui | non |
| name | String | oui | non |
| slug | String | oui | non |
| tagline | String | non | non |
| description | String | non | non |
| status | BoutiqueStatus | oui | non |
| verificationStatus | VerificationStatus | oui | non |
| plan | String | oui | non |
| email | String | non | non |
| phone | String | non | non |
| city | String | non | non |
| country | String | non | non |
| whatsappNumber | String | non | non |
| coverImage | String | non | non |
| logoImage | String | non | non |
| deliveryShortLabel | String | non | non |
| deliveryNote | String | non | non |
| warrantyNote | String | non | non |
| paymentNote | String | non | non |
| socialLinks | Json | non | non |
| deliveryPacks | Json | non | non |
| promotions | Json | non | non |
| notifications | Json | non | non |
| ownerId | String | oui | non |
| balance | Decimal | oui | non |
| createdAt | DateTime | oui | non |
| updatedAt | DateTime | oui | non |
| monthlyGoalFcfa | Decimal | oui | non |
| owner | User | oui | non |
| brands | Brand | oui | oui |
| categories | Category | oui | oui |
| conversations | Conversation | oui | oui |
| sellerNotifications | Notification | oui | oui |
| orders | Order | oui | oui |
| products | Product | oui | oui |
| refundRequests | RefundRequest | oui | oui |
| subscribers | Subscriber | oui | oui |
| subscription | Subscription | non | non |
| teamMembers | TeamMember | oui | oui |
| verificationDocuments | VerificationDocument | oui | oui |
| withdrawals | WithdrawalRequest | oui | oui |
| financialEntries | FinancialEntry | oui | oui |
| shipments | Shipment | oui | oui |
| deliveryMissions | DeliveryMission | oui | oui |
| deliveryDisputes | DeliveryDispute | oui | oui |
| storedObjects | StoredObject | oui | oui |
| kycDossier | KycDossier | non | non |
| certificationStatus | ShopCertificationStatus | oui | non |
| certificationRequiredAt | DateTime | non | non |
| certificationGraceDeadlineAt | DateTime | non | non |
| certificationMandatoryReason | String | non | non |
| certificationReminderSentAt | DateTime | non | non |
| certificationDossier | ShopCertificationDossier | non | non |
| certificationDocs | ShopCertificationDocument | oui | oui |
| financialVouchers | FinancialVoucher | oui | oui |

### Brand

| Champ | Type | Requis | Liste |
| --- | --- | --- | --- |
| id | String | oui | non |
| name | String | oui | non |
| slug | String | oui | non |
| boutiqueId | String | oui | non |
| createdAt | DateTime | oui | non |
| updatedAt | DateTime | oui | non |
| boutique | Boutique | oui | non |
| products | Product | oui | oui |

### Category

| Champ | Type | Requis | Liste |
| --- | --- | --- | --- |
| id | String | oui | non |
| name | String | oui | non |
| slug | String | oui | non |
| boutiqueId | String | oui | non |
| parentId | String | non | non |
| createdAt | DateTime | oui | non |
| updatedAt | DateTime | oui | non |
| boutique | Boutique | oui | non |
| parent | Category | non | non |
| children | Category | oui | oui |
| products | Product | oui | oui |

### Product

| Champ | Type | Requis | Liste |
| --- | --- | --- | --- |
| id | String | oui | non |
| name | String | oui | non |
| slug | String | oui | non |
| description | String | non | non |
| price | Decimal | oui | non |
| oldPrice | Decimal | non | non |
| currency | String | oui | non |
| stock | Int | oui | non |
| sku | String | non | non |
| isFeatured | Boolean | oui | non |
| isActive | Boolean | oui | non |
| images | String | oui | oui |
| boutiqueId | String | oui | non |
| categoryId | String | non | non |
| brandId | String | non | non |
| platformCategoryId | String | non | non |
| extraMetadata | Json | non | non |
| createdAt | DateTime | oui | non |
| updatedAt | DateTime | oui | non |
| orderItems | OrderItem | oui | oui |
| boutique | Boutique | oui | non |
| brand | Brand | non | non |
| category | Category | non | non |
| platformCategory | PlatformCategory | non | non |
| reviews | Review | oui | oui |
| variants | Variant | oui | oui |
| attributes | ProductAttribute | oui | oui |
| changeLogs | ProductChangeLog | oui | oui |

### Variant

| Champ | Type | Requis | Liste |
| --- | --- | --- | --- |
| id | String | oui | non |
| productId | String | oui | non |
| name | String | oui | non |
| value | String | oui | non |
| priceDelta | Decimal | non | non |
| stock | Int | oui | non |
| orderItems | OrderItem | oui | oui |
| product | Product | oui | non |

### Review

| Champ | Type | Requis | Liste |
| --- | --- | --- | --- |
| id | String | oui | non |
| productId | String | oui | non |
| author | String | oui | non |
| rating | Int | oui | non |
| comment | String | non | non |
| createdAt | DateTime | oui | non |
| product | Product | oui | non |

### Order

| Champ | Type | Requis | Liste |
| --- | --- | --- | --- |
| id | String | oui | non |
| reference | String | oui | non |
| boutiqueId | String | oui | non |
| userId | String | non | non |
| customerName | String | oui | non |
| customerPhone | String | oui | non |
| customerEmail | String | non | non |
| address | String | non | non |
| city | String | non | non |
| country | String | non | non |
| status | OrderStatus | oui | non |
| paymentMethod | PaymentMethod | oui | non |
| pointsUsed | Int | oui | non |
| paymentRef | String | non | non |
| paidAt | DateTime | non | non |
| cancellationReason | String | non | non |
| deliveryName | String | non | non |
| deliveryPrice | Decimal | oui | non |
| total | Decimal | oui | non |
| notes | String | non | non |
| commissionRate | Decimal | non | non |
| commissionAmount | Decimal | non | non |
| netAmount | Decimal | non | non |
| planAtPurchase | String | non | non |
| createdAt | DateTime | oui | non |
| updatedAt | DateTime | oui | non |
| deliveryContact | String | non | non |
| boutique | Boutique | oui | non |
| user | User | non | non |
| items | OrderItem | oui | oui |
| refundRequest | RefundRequest | non | non |
| shipments | Shipment | oui | oui |
| settlements | SettlementAllocation | oui | oui |
| deliveryDisputes | DeliveryDispute | oui | oui |
| receipt | Receipt | non | non |
| legalAcceptances | LegalAcceptance | oui | oui |

### Receipt

| Champ | Type | Requis | Liste |
| --- | --- | --- | --- |
| id | String | oui | non |
| orderId | String | oui | non |
| paymentReference | String | oui | non |
| receiptNumber | String | oui | non |
| verificationToken | String | oui | non |
| issuedAt | DateTime | oui | non |
| snapshot | Json | oui | non |
| pdf | Bytes | oui | non |
| order | Order | oui | non |

### OrderItem

| Champ | Type | Requis | Liste |
| --- | --- | --- | --- |
| id | String | oui | non |
| orderId | String | oui | non |
| productId | String | non | non |
| variantId | String | non | non |
| productName | String | oui | non |
| variantLabel | String | non | non |
| quantity | Int | oui | non |
| unitPrice | Decimal | oui | non |
| order | Order | oui | non |
| product | Product | non | non |
| variant | Variant | non | non |

### Conversation

| Champ | Type | Requis | Liste |
| --- | --- | --- | --- |
| id | String | oui | non |
| boutiqueId | String | oui | non |
| userId | String | non | non |
| clientName | String | oui | non |
| clientPhone | String | non | non |
| lastMessageAt | DateTime | oui | non |
| productId | String | non | non |
| productName | String | non | non |
| productPrice | String | non | non |
| productDescription | String | non | non |
| productImage | String | non | non |
| agreedPrice | Decimal | non | non |
| orderId | String | non | non |
| orderReference | String | non | non |
| courierUserId | String | non | non |
| channelType | String | oui | non |
| createdAt | DateTime | oui | non |
| updatedAt | DateTime | oui | non |
| boutique | Boutique | oui | non |
| user | User | non | non |
| courierUser | User | non | non |
| messages | Message | oui | oui |
| shipmentAccesses | ShipmentConversationAccess | oui | oui |

### Message

| Champ | Type | Requis | Liste |
| --- | --- | --- | --- |
| id | String | oui | non |
| conversationId | String | oui | non |
| senderRole | MessageSender | oui | non |
| senderId | String | non | non |
| content | String | oui | non |
| readAt | DateTime | non | non |
| createdAt | DateTime | oui | non |
| conversation | Conversation | oui | non |
| sender | User | non | non |

### Subscriber

| Champ | Type | Requis | Liste |
| --- | --- | --- | --- |
| id | String | oui | non |
| email | String | oui | non |
| boutiqueId | String | oui | non |
| createdAt | DateTime | oui | non |
| boutique | Boutique | oui | non |

### Notification

| Champ | Type | Requis | Liste |
| --- | --- | --- | --- |
| id | String | oui | non |
| boutiqueId | String | oui | non |
| idempotencyKey | String | non | non |
| type | String | oui | non |
| title | String | oui | non |
| message | String | non | non |
| orderReference | String | non | non |
| readAt | DateTime | non | non |
| createdAt | DateTime | oui | non |
| boutique | Boutique | oui | non |

### AdminNotification

| Champ | Type | Requis | Liste |
| --- | --- | --- | --- |
| id | String | oui | non |
| idempotencyKey | String | non | non |
| type | String | oui | non |
| title | String | oui | non |
| message | String | non | non |
| targetType | String | non | non |
| targetId | String | non | non |
| readAt | DateTime | non | non |
| createdAt | DateTime | oui | non |

### Plan

| Champ | Type | Requis | Liste |
| --- | --- | --- | --- |
| id | String | oui | non |
| slug | String | oui | non |
| name | String | oui | non |
| description | String | non | non |
| price | Decimal | oui | non |
| interval | String | oui | non |
| features | Json | non | non |
| limits | Json | non | non |
| isActive | Boolean | oui | non |
| isDefault | Boolean | oui | non |
| sortOrder | Int | oui | non |
| createdAt | DateTime | oui | non |
| updatedAt | DateTime | oui | non |
| subscriptions | Subscription | oui | oui |

### Subscription

| Champ | Type | Requis | Liste |
| --- | --- | --- | --- |
| id | String | oui | non |
| boutiqueId | String | oui | non |
| planId | String | oui | non |
| status | SubscriptionStatus | oui | non |
| price | Decimal | oui | non |
| startsAt | DateTime | oui | non |
| trialEndsAt | DateTime | non | non |
| currentPeriodStart | DateTime | oui | non |
| currentPeriodEnd | DateTime | non | non |
| cancelledAt | DateTime | non | non |
| createdAt | DateTime | oui | non |
| updatedAt | DateTime | oui | non |
| boutique | Boutique | oui | non |
| plan | Plan | oui | non |

### ModerationReport

| Champ | Type | Requis | Liste |
| --- | --- | --- | --- |
| id | String | oui | non |
| targetType | ModerationTargetType | oui | non |
| targetId | String | oui | non |
| targetLabel | String | non | non |
| reason | String | oui | non |
| details | String | non | non |
| severity | String | oui | non |
| status | ModerationStatus | oui | non |
| reporterId | String | non | non |
| resolutionNote | String | non | non |
| resolvedById | String | non | non |
| resolvedAt | DateTime | non | non |
| createdAt | DateTime | oui | non |
| updatedAt | DateTime | oui | non |
| reporter | User | non | non |
| resolvedBy | User | non | non |

### AdminLog

| Champ | Type | Requis | Liste |
| --- | --- | --- | --- |
| id | String | oui | non |
| adminId | String | oui | non |
| action | String | oui | non |
| targetType | String | non | non |
| targetId | String | non | non |
| targetLabel | String | non | non |
| details | Json | non | non |
| createdAt | DateTime | oui | non |
| admin | User | oui | non |

### AdminNote

| Champ | Type | Requis | Liste |
| --- | --- | --- | --- |
| id | String | oui | non |
| targetType | String | oui | non |
| targetId | String | oui | non |
| content | String | oui | non |
| adminId | String | oui | non |
| createdAt | DateTime | oui | non |
| admin | User | oui | non |

### VerificationDocument

| Champ | Type | Requis | Liste |
| --- | --- | --- | --- |
| id | String | oui | non |
| boutiqueId | String | oui | non |
| ownerId | String | non | non |
| type | VerificationDocumentType | oui | non |
| documentSide | String | non | non |
| label | String | oui | non |
| url | String | oui | non |
| storedObjectId | String | non | non |
| storageKey | String | non | non |
| mimeType | String | non | non |
| sizeBytes | Int | non | non |
| status | String | oui | non |
| rejectionReason | String | non | non |
| expiresAt | DateTime | non | non |
| legalHold | Boolean | oui | non |
| replacedAt | DateTime | non | non |
| replacedByDocId | String | non | non |
| createdAt | DateTime | oui | non |
| updatedAt | DateTime | oui | non |
| boutique | Boutique | oui | non |
| owner | User | non | non |
| storedObject | StoredObject | non | non |

### OtpCode

| Champ | Type | Requis | Liste |
| --- | --- | --- | --- |
| id | String | oui | non |
| identifier | String | oui | non |
| purpose | String | oui | non |
| codeHash | String | oui | non |
| attempts | Int | oui | non |
| expiresAt | DateTime | oui | non |
| consumedAt | DateTime | non | non |
| createdAt | DateTime | oui | non |

### PlatformSettings

| Champ | Type | Requis | Liste |
| --- | --- | --- | --- |
| id | String | oui | non |
| data | Json | oui | non |
| updatedById | String | non | non |
| updatedAt | DateTime | oui | non |
| updatedBy | User | non | non |

### PointTransaction

| Champ | Type | Requis | Liste |
| --- | --- | --- | --- |
| id | String | oui | non |
| userId | String | oui | non |
| amount | Int | oui | non |
| reason | String | oui | non |
| orderId | String | non | non |
| createdAt | DateTime | oui | non |
| user | User | oui | non |

### WithdrawalRequest

| Champ | Type | Requis | Liste |
| --- | --- | --- | --- |
| id | String | oui | non |
| boutiqueId | String | oui | non |
| amount | Decimal | oui | non |
| status | WithdrawalStatus | oui | non |
| createdAt | DateTime | oui | non |
| processedAt | DateTime | non | non |
| paymentInfo | String | non | non |
| boutique | Boutique | oui | non |
| voucher | FinancialVoucher | non | non |

### FinancialEntry

| Champ | Type | Requis | Liste |
| --- | --- | --- | --- |
| id | String | oui | non |
| reference | String | oui | non |
| boutiqueId | String | oui | non |
| operationType | String | oui | non |
| operationId | String | oui | non |
| movementType | String | oui | non |
| status | String | oui | non |
| currency | String | oui | non |
| amount | Decimal | oui | non |
| balanceDelta | Decimal | oui | non |
| reversalOfId | String | non | non |
| createdAt | DateTime | oui | non |
| boutique | Boutique | oui | non |
| reversalOf | FinancialEntry | non | non |
| reversal | FinancialEntry | non | non |

### IdempotencyKey

| Champ | Type | Requis | Liste |
| --- | --- | --- | --- |
| id | String | oui | non |
| key | String | oui | non |
| path | String | oui | non |
| statusCode | Int | oui | non |
| responseBody | Json | oui | non |
| createdAt | DateTime | oui | non |
| expiresAt | DateTime | oui | non |

### TeamMember

| Champ | Type | Requis | Liste |
| --- | --- | --- | --- |
| id | String | oui | non |
| boutiqueId | String | oui | non |
| email | String | oui | non |
| name | String | non | non |
| role | TeamMemberRole | oui | non |
| status | TeamMemberStatus | oui | non |
| userId | String | non | non |
| invitedById | String | non | non |
| invitedAt | DateTime | oui | non |
| acceptedAt | DateTime | non | non |
| createdAt | DateTime | oui | non |
| updatedAt | DateTime | oui | non |
| boutique | Boutique | oui | non |
| invitedBy | User | non | non |
| user | User | non | non |

### RefundRequest

| Champ | Type | Requis | Liste |
| --- | --- | --- | --- |
| id | String | oui | non |
| orderId | String | oui | non |
| clientId | String | oui | non |
| boutiqueId | String | oui | non |
| reason | String | oui | non |
| description | String | non | non |
| evidenceUrl | String | non | non |
| vendorComment | String | non | non |
| vendorRepliedAt | DateTime | non | non |
| status | RefundStatus | oui | non |
| adminNotes | String | non | non |
| resolutionText | String | non | non |
| createdAt | DateTime | oui | non |
| updatedAt | DateTime | oui | non |
| boutique | Boutique | oui | non |
| client | User | oui | non |
| order | Order | oui | non |
| voucher | FinancialVoucher | non | non |

### FinancialVoucher

| Champ | Type | Requis | Liste |
| --- | --- | --- | --- |
| id | String | oui | non |
| voucherType | FinancialVoucherType | oui | non |
| voucherNumber | String | oui | non |
| verificationToken | String | oui | non |
| withdrawalId | String | non | non |
| refundId | String | non | non |
| boutiqueId | String | oui | non |
| userId | String | non | non |
| statusLabel | String | oui | non |
| externalConfirmed | Boolean | oui | non |
| issuedAt | DateTime | oui | non |
| snapshot | Json | oui | non |
| pdf | Bytes | oui | non |
| withdrawal | WithdrawalRequest | non | non |
| refund | RefundRequest | non | non |
| boutique | Boutique | oui | non |

### LegalAcceptance

| Champ | Type | Requis | Liste |
| --- | --- | --- | --- |
| id | String | oui | non |
| userId | String | non | non |
| orderId | String | non | non |
| boutiqueId | String | non | non |
| documentSlug | String | oui | non |
| documentTitle | String | oui | non |
| documentVersion | String | oui | non |
| context | String | oui | non |
| acceptedAt | DateTime | oui | non |
| ipHash | String | non | non |
| userAgent | String | non | non |
| user | User | non | non |
| order | Order | non | non |

### DeliveryZone

| Champ | Type | Requis | Liste |
| --- | --- | --- | --- |
| id | String | oui | non |
| code | String | oui | non |
| name | String | oui | non |
| department | String | oui | non |
| commune | String | oui | non |
| arrondissement | String | non | non |
| quartier | String | non | non |
| zoneType | DeliveryZoneType | oui | non |
| latitude | Float | non | non |
| longitude | Float | non | non |
| isActive | Boolean | oui | non |
| createdAt | DateTime | oui | non |
| updatedAt | DateTime | oui | non |
| stations | Station | oui | oui |
| originRules | DeliveryRateRule | oui | oui |
| destinationRules | DeliveryRateRule | oui | oui |

### Station

| Champ | Type | Requis | Liste |
| --- | --- | --- | --- |
| id | String | oui | non |
| code | String | oui | non |
| name | String | oui | non |
| carrierCompany | String | oui | non |
| department | String | oui | non |
| commune | String | oui | non |
| quartier | String | non | non |
| address | String | non | non |
| landmark | String | non | non |
| contactPhone | String | non | non |
| openingHours | String | non | non |
| latitude | Float | non | non |
| longitude | Float | non | non |
| zoneId | String | non | non |
| isActive | Boolean | oui | non |
| createdAt | DateTime | oui | non |
| updatedAt | DateTime | oui | non |
| zone | DeliveryZone | non | non |
| destinationShipments | Shipment | oui | oui |
| originLegs | DeliveryLeg | oui | oui |
| destinationLegs | DeliveryLeg | oui | oui |

### DeliveryRateRule

| Champ | Type | Requis | Liste |
| --- | --- | --- | --- |
| id | String | oui | non |
| name | String | oui | non |
| originZoneId | String | non | non |
| destinationZoneId | String | non | non |
| deliveryMode | DeliveryMode | oui | non |
| packageSize | PackageSize | oui | non |
| basePriceFcfa | Decimal | oui | non |
| agencyFeeSharePct | Decimal | oui | non |
| estimatedMinHours | Int | oui | non |
| estimatedMaxHours | Int | oui | non |
| isActive | Boolean | oui | non |
| createdAt | DateTime | oui | non |
| updatedAt | DateTime | oui | non |
| originZone | DeliveryZone | non | non |
| destinationZone | DeliveryZone | non | non |

### AddressSnapshot

| Champ | Type | Requis | Liste |
| --- | --- | --- | --- |
| id | String | oui | non |
| userId | String | non | non |
| country | String | oui | non |
| department | String | oui | non |
| commune | String | oui | non |
| arrondissement | String | non | non |
| quartier | String | oui | non |
| streetOrLandmark | String | oui | non |
| deliveryInstructions | String | non | non |
| recipientName | String | non | non |
| contactPhone | String | oui | non |
| secondaryPhone | String | non | non |
| latitude | Float | non | non |
| longitude | Float | non | non |
| accuracyMeters | Float | non | non |
| locationSource | AddressLocationSource | oui | non |
| precisionLevel | AddressPrecisionLevel | oui | non |
| confirmedByCustomer | Boolean | oui | non |
| createdAt | DateTime | oui | non |
| user | User | non | non |
| originShipments | Shipment | oui | oui |
| destinationShipments | Shipment | oui | oui |
| originLegs | DeliveryLeg | oui | oui |
| destinationLegs | DeliveryLeg | oui | oui |

### DeliveryAgency

| Champ | Type | Requis | Liste |
| --- | --- | --- | --- |
| id | String | oui | non |
| name | String | oui | non |
| slug | String | oui | non |
| ownerId | String | oui | non |
| phone | String | oui | non |
| whatsappNumber | String | non | non |
| email | String | non | non |
| department | String | oui | non |
| commune | String | oui | non |
| address | String | non | non |
| description | String | non | non |
| logoUrl | String | non | non |
| rccmNumber | String | non | non |
| ifuNumber | String | non | non |
| idDocumentUrl | String | non | non |
| verificationStatus | VerificationStatus | oui | non |
| status | AgencyStatus | oui | non |
| coveredCommunes | String | oui | oui |
| supportsInterurban | Boolean | oui | non |
| baseRateFcfa | Decimal | oui | non |
| balance | Decimal | oui | non |
| pendingBalance | Decimal | oui | non |
| rating | Float | oui | non |
| completedDeliveries | Int | oui | non |
| createdAt | DateTime | oui | non |
| updatedAt | DateTime | oui | non |
| owner | User | oui | non |
| memberships | AgencyMembership | oui | oui |
| activeCouriers | CourierProfile | oui | oui |
| shipments | Shipment | oui | oui |
| missions | DeliveryMission | oui | oui |

### CourierProfile

| Champ | Type | Requis | Liste |
| --- | --- | --- | --- |
| id | String | oui | non |
| userId | String | oui | non |
| courierType | CourierType | oui | non |
| displayName | String | oui | non |
| phone | String | oui | non |
| whatsappNumber | String | non | non |
| department | String | oui | non |
| commune | String | oui | non |
| vehicleType | VehicleType | oui | non |
| plateNumber | String | non | non |
| idDocumentType | String | non | non |
| idDocumentNumber | String | non | non |
| idDocumentUrl | String | non | non |
| selfieUrl | String | non | non |
| verificationStatus | VerificationStatus | oui | non |
| status | CourierStatus | oui | non |
| isAvailable | Boolean | oui | non |
| coveredCommunes | String | oui | oui |
| activeAgencyId | String | non | non |
| balance | Decimal | oui | non |
| pendingBalance | Decimal | oui | non |
| rating | Float | oui | non |
| completedMissions | Int | oui | non |
| createdAt | DateTime | oui | non |
| updatedAt | DateTime | oui | non |
| user | User | oui | non |
| activeAgency | DeliveryAgency | non | non |
| memberships | AgencyMembership | oui | oui |
| assignedShipments | Shipment | oui | oui |
| assignedMissions | DeliveryMission | oui | oui |
| requestedMissions | DeliveryMission | oui | oui |

### AgencyMembership

| Champ | Type | Requis | Liste |
| --- | --- | --- | --- |
| id | String | oui | non |
| agencyId | String | oui | non |
| courierProfileId | String | oui | non |
| status | AgencyMembershipStatus | oui | non |
| role | String | oui | non |
| canBeRequestedBySeller | Boolean | oui | non |
| invitedByUserId | String | non | non |
| joinedAt | DateTime | non | non |
| detachedAt | DateTime | non | non |
| createdAt | DateTime | oui | non |
| updatedAt | DateTime | oui | non |
| agency | DeliveryAgency | oui | non |
| courierProfile | CourierProfile | oui | non |

### Shipment

| Champ | Type | Requis | Liste |
| --- | --- | --- | --- |
| id | String | oui | non |
| reference | String | oui | non |
| orderId | String | oui | non |
| boutiqueId | String | oui | non |
| customerUserId | String | non | non |
| status | ShipmentStatus | oui | non |
| deliveryMode | DeliveryMode | oui | non |
| dispatchMode | DispatchMode | non | non |
| originAddressId | String | non | non |
| destinationAddressId | String | non | non |
| destinationStationId | String | non | non |
| packageCategory | PackageSize | oui | non |
| packageDescription | String | non | non |
| declaredValueFcfa | Decimal | oui | non |
| isFragile | Boolean | oui | non |
| quotedFeeFcfa | Decimal | oui | non |
| chargedToBuyerFcfa | Decimal | oui | non |
| sellerSubsidyFcfa | Decimal | oui | non |
| isFeeIncludedInPack | Boolean | oui | non |
| deliveryCodeHash | String | non | non |
| deliveryCodeCipher | String | non | non |
| deliveryCodeExpiresAt | DateTime | non | non |
| deliveryCodeAttempts | Int | oui | non |
| deliveryCodeLockedUntil | DateTime | non | non |
| guestTrackingTokenHash | String | non | non |
| assignedAgencyId | String | non | non |
| assignedCourierId | String | non | non |
| personalCourierName | String | non | non |
| personalCourierPhone | String | non | non |
| dispatchedAt | DateTime | non | non |
| pickedUpAt | DateTime | non | non |
| arrivedAtStationAt | DateTime | non | non |
| deliveredVerifiedAt | DateTime | non | non |
| conformityDeadlineAt | DateTime | non | non |
| buyerAcceptedAt | DateTime | non | non |
| cancelledAt | DateTime | non | non |
| cancellationReason | String | non | non |
| createdAt | DateTime | oui | non |
| updatedAt | DateTime | oui | non |
| order | Order | oui | non |
| boutique | Boutique | oui | non |
| customer | User | non | non |
| originAddress | AddressSnapshot | non | non |
| destinationAddress | AddressSnapshot | non | non |
| destinationStation | Station | non | non |
| assignedAgency | DeliveryAgency | non | non |
| assignedCourier | CourierProfile | non | non |
| legs | DeliveryLeg | oui | oui |
| missions | DeliveryMission | oui | oui |
| evidences | HandoverEvidence | oui | oui |
| events | DeliveryEvent | oui | oui |
| conversationAccesses | ShipmentConversationAccess | oui | oui |
| settlements | SettlementAllocation | oui | oui |
| disputes | DeliveryDispute | oui | oui |

### DeliveryLeg

| Champ | Type | Requis | Liste |
| --- | --- | --- | --- |
| id | String | oui | non |
| shipmentId | String | oui | non |
| sequence | Int | oui | non |
| legType | DeliveryLegType | oui | non |
| status | DeliveryLegStatus | oui | non |
| originAddressId | String | non | non |
| destinationAddressId | String | non | non |
| originStationId | String | non | non |
| destinationStationId | String | non | non |
| carrierCompany | String | non | non |
| carrierTicketRef | String | non | non |
| carrierContactPhone | String | non | non |
| driverName | String | non | non |
| vehicleIdentifier | String | non | non |
| departureTime | DateTime | non | non |
| estimatedArrivalAt | DateTime | non | non |
| actualArrivalAt | DateTime | non | non |
| agreedFeeFcfa | Decimal | oui | non |
| createdAt | DateTime | oui | non |
| updatedAt | DateTime | oui | non |
| shipment | Shipment | oui | non |
| originAddress | AddressSnapshot | non | non |
| destinationAddress | AddressSnapshot | non | non |
| originStation | Station | non | non |
| destinationStation | Station | non | non |
| missions | DeliveryMission | oui | oui |
| evidences | HandoverEvidence | oui | oui |
| events | DeliveryEvent | oui | oui |

### DeliveryMission

| Champ | Type | Requis | Liste |
| --- | --- | --- | --- |
| id | String | oui | non |
| reference | String | oui | non |
| shipmentId | String | oui | non |
| legId | String | non | non |
| boutiqueId | String | oui | non |
| missionMode | DispatchMode | oui | non |
| status | DeliveryMissionStatus | oui | non |
| agencyId | String | non | non |
| courierProfileId | String | non | non |
| requestedCourierProfileId | String | non | non |
| agencyApprovedPreferred | Boolean | non | non |
| agreedFeeFcfa | Decimal | oui | non |
| appliedCommissionRatePct | Decimal | oui | non |
| platformCommissionFcfa | Decimal | oui | non |
| netCourierPayoutFcfa | Decimal | oui | non |
| isExternalSellerPayment | Boolean | oui | non |
| originSummary | String | non | non |
| destinationSummary | String | non | non |
| reservedUntil | DateTime | non | non |
| expiresAt | DateTime | non | non |
| acceptedAt | DateTime | non | non |
| pickedUpAt | DateTime | non | non |
| completedAt | DateTime | non | non |
| cancelledAt | DateTime | non | non |
| cancellationReason | String | non | non |
| createdAt | DateTime | oui | non |
| updatedAt | DateTime | oui | non |
| shipment | Shipment | oui | non |
| leg | DeliveryLeg | non | non |
| boutique | Boutique | oui | non |
| agency | DeliveryAgency | non | non |
| courierProfile | CourierProfile | non | non |
| requestedCourierProfile | CourierProfile | non | non |
| evidences | HandoverEvidence | oui | oui |
| events | DeliveryEvent | oui | oui |
| conversationAccesses | ShipmentConversationAccess | oui | oui |
| settlements | SettlementAllocation | oui | oui |

### HandoverEvidence

| Champ | Type | Requis | Liste |
| --- | --- | --- | --- |
| id | String | oui | non |
| shipmentId | String | oui | non |
| legId | String | non | non |
| missionId | String | non | non |
| step | HandoverStep | oui | non |
| actorUserId | String | non | non |
| actorRole | String | oui | non |
| verificationMethod | VerificationMethod | oui | non |
| codeVerified | Boolean | oui | non |
| receiptReference | String | non | non |
| carrierCompany | String | non | non |
| driverPhone | String | non | non |
| photoUrl | String | non | non |
| signatureData | String | non | non |
| gpsLatitude | Float | non | non |
| gpsLongitude | Float | non | non |
| gpsAccuracyMeters | Float | non | non |
| notes | String | non | non |
| status | EvidenceStatus | oui | non |
| verifiedAt | DateTime | non | non |
| createdAt | DateTime | oui | non |
| shipment | Shipment | oui | non |
| leg | DeliveryLeg | non | non |
| mission | DeliveryMission | non | non |

### DeliveryEvent

| Champ | Type | Requis | Liste |
| --- | --- | --- | --- |
| id | String | oui | non |
| shipmentId | String | oui | non |
| legId | String | non | non |
| missionId | String | non | non |
| actorId | String | non | non |
| actorRole | String | oui | non |
| eventType | String | oui | non |
| oldStatus | String | non | non |
| newStatus | String | non | non |
| description | String | non | non |
| payload | Json | non | non |
| createdAt | DateTime | oui | non |
| shipment | Shipment | oui | non |
| leg | DeliveryLeg | non | non |
| mission | DeliveryMission | non | non |

### ShipmentConversationAccess

| Champ | Type | Requis | Liste |
| --- | --- | --- | --- |
| id | String | oui | non |
| conversationId | String | oui | non |
| shipmentId | String | oui | non |
| missionId | String | oui | non |
| customerUserId | String | non | non |
| courierUserId | String | oui | non |
| status | ConversationAccessStatus | oui | non |
| activatedAt | DateTime | oui | non |
| revokedAt | DateTime | non | non |
| revokedReason | String | non | non |
| conversation | Conversation | oui | non |
| shipment | Shipment | oui | non |
| mission | DeliveryMission | oui | non |

### SettlementAllocation

| Champ | Type | Requis | Liste |
| --- | --- | --- | --- |
| id | String | oui | non |
| orderId | String | oui | non |
| shipmentId | String | non | non |
| missionId | String | non | non |
| beneficiaryType | SettlementBeneficiaryType | oui | non |
| beneficiaryId | String | oui | non |
| grossAmountFcfa | Decimal | oui | non |
| commissionRate | Decimal | oui | non |
| commissionAmountFcfa | Decimal | oui | non |
| netAmountFcfa | Decimal | oui | non |
| status | SettlementStatus | oui | non |
| holdReason | String | non | non |
| eligibleForReleaseAt | DateTime | non | non |
| releasedAt | DateTime | non | non |
| createdAt | DateTime | oui | non |
| updatedAt | DateTime | oui | non |
| order | Order | oui | non |
| shipment | Shipment | non | non |
| mission | DeliveryMission | non | non |

### DeliveryDispute

| Champ | Type | Requis | Liste |
| --- | --- | --- | --- |
| id | String | oui | non |
| reference | String | oui | non |
| shipmentId | String | oui | non |
| orderId | String | oui | non |
| boutiqueId | String | oui | non |
| openedByUserId | String | non | non |
| disputeScope | DisputeScope | oui | non |
| reason | String | oui | non |
| description | String | oui | non |
| evidenceUrls | String | oui | oui |
| status | DeliveryDisputeStatus | oui | non |
| sellerAllocationFrozen | Boolean | oui | non |
| deliveryAllocationFrozen | Boolean | oui | non |
| adminNotes | String | non | non |
| resolutionSummary | String | non | non |
| resolvedByUserId | String | non | non |
| resolvedAt | DateTime | non | non |
| createdAt | DateTime | oui | non |
| updatedAt | DateTime | oui | non |
| shipment | Shipment | oui | non |
| order | Order | oui | non |
| boutique | Boutique | oui | non |
| openedBy | User | non | non |

### EmailOutbox

| Champ | Type | Requis | Liste |
| --- | --- | --- | --- |
| id | String | oui | non |
| eventType | String | oui | non |
| channel | EmailChannelType | oui | non |
| recipient | String | oui | non |
| replyTo | String | non | non |
| payload | Json | oui | non |
| idempotencyKey | String | oui | non |
| status | EmailOutboxStatus | oui | non |
| attempts | Int | oui | non |
| maxAttempts | Int | oui | non |
| nextRetryAt | DateTime | oui | non |
| lockedAt | DateTime | non | non |
| lockedUntil | DateTime | non | non |
| lockedBy | String | non | non |
| provider | String | non | non |
| providerMessageId | String | non | non |
| sentAt | DateTime | non | non |
| lastError | String | non | non |
| createdAt | DateTime | oui | non |
| updatedAt | DateTime | oui | non |

### StoredObject

| Champ | Type | Requis | Liste |
| --- | --- | --- | --- |
| id | String | oui | non |
| ownerId | String | oui | non |
| boutiqueId | String | non | non |
| purpose | StoragePurpose | oui | non |
| visibility | StorageVisibility | oui | non |
| bucket | String | oui | non |
| objectKey | String | oui | non |
| publicUrl | String | non | non |
| declaredMimeType | String | oui | non |
| detectedMimeType | String | non | non |
| declaredSizeBytes | Int | oui | non |
| actualSizeBytes | Int | non | non |
| width | Int | non | non |
| height | Int | non | non |
| sha256 | String | non | non |
| status | StoredObjectStatus | oui | non |
| rejectionReason | String | non | non |
| legalHold | Boolean | oui | non |
| legalHoldReason | String | non | non |
| retentionUntil | DateTime | non | non |
| deletionScheduledAt | DateTime | non | non |
| deletionStatus | String | oui | non |
| deletionAttempts | Int | oui | non |
| lastDeletionError | String | non | non |
| replacedAt | DateTime | non | non |
| expiresAt | DateTime | non | non |
| confirmedAt | DateTime | non | non |
| deletedAt | DateTime | non | non |
| createdAt | DateTime | oui | non |
| updatedAt | DateTime | oui | non |
| owner | User | oui | non |
| boutique | Boutique | non | non |
| verificationDocument | VerificationDocument | non | non |
| certificationDoc | ShopCertificationDocument | non | non |

### KycDossier

| Champ | Type | Requis | Liste |
| --- | --- | --- | --- |
| id | String | oui | non |
| boutiqueId | String | oui | non |
| ownerId | String | non | non |
| sellerType | KycSellerType | oui | non |
| status | KycDossierStatus | oui | non |
| firstName | String | non | non |
| lastName | String | non | non |
| birthDate | DateTime | non | non |
| country | String | non | non |
| city | String | non | non |
| phone | String | non | non |
| email | String | non | non |
| legalName | String | non | non |
| registrationNo | String | non | non |
| businessAddress | String | non | non |
| taxId | String | non | non |
| idDocumentType | String | non | non |
| privacyAcceptedAt | DateTime | non | non |
| submittedAt | DateTime | non | non |
| lastReviewedAt | DateTime | non | non |
| lastReviewerId | String | non | non |
| decisionReason | String | non | non |
| submissionCount | Int | oui | non |
| createdAt | DateTime | oui | non |
| updatedAt | DateTime | oui | non |
| boutique | Boutique | oui | non |
| owner | User | non | non |

### ShopCertificationDossier

| Champ | Type | Requis | Liste |
| --- | --- | --- | --- |
| id | String | oui | non |
| boutiqueId | String | oui | non |
| status | ShopCertificationStatus | oui | non |
| businessSummary | String | non | non |
| criteriaSnapshot | Json | non | non |
| submittedAt | DateTime | non | non |
| lastReviewedAt | DateTime | non | non |
| lastReviewerId | String | non | non |
| decisionReason | String | non | non |
| revokedAt | DateTime | non | non |
| revocationReason | String | non | non |
| submissionCount | Int | oui | non |
| createdAt | DateTime | oui | non |
| updatedAt | DateTime | oui | non |
| boutique | Boutique | oui | non |

### ShopCertificationDocument

| Champ | Type | Requis | Liste |
| --- | --- | --- | --- |
| id | String | oui | non |
| boutiqueId | String | oui | non |
| type | String | oui | non |
| label | String | oui | non |
| storedObjectId | String | non | non |
| storageKey | String | non | non |
| mimeType | String | non | non |
| sizeBytes | Int | non | non |
| status | String | oui | non |
| rejectionReason | String | non | non |
| legalHold | Boolean | oui | non |
| createdAt | DateTime | oui | non |
| updatedAt | DateTime | oui | non |
| boutique | Boutique | oui | non |
| storedObject | StoredObject | non | non |

### PlatformCategory

| Champ | Type | Requis | Liste |
| --- | --- | --- | --- |
| id | String | oui | non |
| name | String | oui | non |
| slug | String | oui | non |
| description | String | non | non |
| parentId | String | non | non |
| isActive | Boolean | oui | non |
| createdAt | DateTime | oui | non |
| updatedAt | DateTime | oui | non |
| parent | PlatformCategory | non | non |
| children | PlatformCategory | oui | oui |
| attributes | CategoryAttribute | oui | oui |
| products | Product | oui | oui |

### AttributeDefinition

| Champ | Type | Requis | Liste |
| --- | --- | --- | --- |
| id | String | oui | non |
| key | String | oui | non |
| label | String | oui | non |
| description | String | non | non |
| dataType | AttributeDataType | oui | non |
| unit | String | non | non |
| isRequired | Boolean | oui | non |
| isFilterable | Boolean | oui | non |
| isSearchable | Boolean | oui | non |
| isVariantAxis | Boolean | oui | non |
| isActive | Boolean | oui | non |
| displayOrder | Int | oui | non |
| createdAt | DateTime | oui | non |
| updatedAt | DateTime | oui | non |
| options | AttributeOption | oui | oui |
| categories | CategoryAttribute | oui | oui |
| values | ProductAttribute | oui | oui |
| changeLogs | ProductChangeLog | oui | oui |

### AttributeOption

| Champ | Type | Requis | Liste |
| --- | --- | --- | --- |
| id | String | oui | non |
| attributeDefinitionId | String | oui | non |
| value | String | oui | non |
| label | String | oui | non |
| displayOrder | Int | oui | non |
| attributeDefinition | AttributeDefinition | oui | non |
| productValues | ProductAttribute | oui | oui |

### CategoryAttribute

| Champ | Type | Requis | Liste |
| --- | --- | --- | --- |
| id | String | oui | non |
| platformCategoryId | String | oui | non |
| attributeDefinitionId | String | oui | non |
| isRequired | Boolean | oui | non |
| displayOrder | Int | oui | non |
| platformCategory | PlatformCategory | oui | non |
| attributeDefinition | AttributeDefinition | oui | non |

### ProductAttribute

| Champ | Type | Requis | Liste |
| --- | --- | --- | --- |
| id | String | oui | non |
| productId | String | oui | non |
| attributeDefinitionId | String | oui | non |
| optionId | String | non | non |
| textValue | String | non | non |
| numberValue | Decimal | non | non |
| booleanValue | Boolean | non | non |
| product | Product | oui | non |
| attributeDefinition | AttributeDefinition | oui | non |
| option | AttributeOption | non | non |

### ProductChangeLog

| Champ | Type | Requis | Liste |
| --- | --- | --- | --- |
| id | String | oui | non |
| productId | String | oui | non |
| actorId | String | non | non |
| actorRole | String | oui | non |
| action | ProductChangeAction | oui | non |
| field | String | oui | non |
| oldValue | String | non | non |
| newValue | String | non | non |
| attributeDefinitionId | String | non | non |
| source | String | oui | non |
| createdAt | DateTime | oui | non |
| product | Product | oui | non |
| actor | User | non | non |
| attributeDefinition | AttributeDefinition | non | non |

## 4. Énumérations

- **FinancialVoucherType** : WITHDRAWAL, REFUND
- **Role** : ADMIN, VENDEUR, CLIENT
- **BoutiqueStatus** : PENDING, ACTIVE, SUSPENDED, CLOSED
- **VerificationStatus** : NONE, PENDING, VERIFIED, REJECTED
- **OrderStatus** : PENDING, PAID, WHATSAPP_CONFIRMED, SHIPPING, DELIVERED, CANCELLED
- **PaymentMethod** : MOBILE_MONEY, CASH_ON_DELIVERY, CARD, WHATSAPP_DIRECT, PAYDUNYA
- **MessageSender** : CLIENT, VENDEUR, LIVREUR
- **UserStatus** : ACTIVE, BLOCKED
- **SubscriptionStatus** : TRIAL, ACTIVE, PAST_DUE, CANCELLED
- **ModerationStatus** : NEW, IN_PROGRESS, RESOLVED, REJECTED
- **ModerationTargetType** : BOUTIQUE, PRODUCT, USER, ORDER, REVIEW
- **VerificationDocumentType** : IDENTITY, REGISTRE, LICENCE, PHOTO_BOUTIQUE, ADDRESS
- **WithdrawalStatus** : PENDING, APPROVED, REJECTED
- **TeamMemberRole** : ADMIN, EDITOR, VIEWER
- **TeamMemberStatus** : PENDING, ACTIVE, REVOKED
- **RefundStatus** : PENDING, VENDOR_REPLIED, REVIEWING, APPROVED, REJECTED, COMPLETED
- **DeliveryZoneType** : URBAN, PERIURBAN, INTERURBAN
- **DeliveryMode** : HOME, STATION_PICKUP, INTERURBAN_STATION, INTERURBAN_HOME, SELLER_SELF
- **PackageSize** : SMALL, STANDARD, LARGE, FRAGILE
- **AddressLocationSource** : GPS_CONFIRMED, OSM_PIN, MANUAL_APPROXIMATE
- **AddressPrecisionLevel** : EXACT_GPS, PIN_CONFIRMED, LANDMARK_TEXT
- **AgencyStatus** : PENDING, ACTIVE, SUSPENDED, CLOSED
- **CourierType** : INDEPENDENT, AGENCY_MEMBER
- **CourierStatus** : PENDING, ACTIVE, SUSPENDED, BLOCKED
- **VehicleType** : MOTO, TRICYCLE, VAN, CAR, BICYCLE
- **AgencyMembershipStatus** : PENDING, ACTIVE, SUSPENDED, DETACHED
- **ShipmentStatus** : DRAFT, AWAITING_PREPARATION, READY_FOR_DISPATCH, AWAITING_ASSIGNMENT, ASSIGNED, PICKED_UP, IN_TRANSIT, HANDOVER_PENDING, ARRIVED_AT_STATION, PICKUP_CONFIRMATION_PENDING, DELIVERY_PENDING_VERIFICATION, DELIVERED_VERIFIED, BUYER_ACCEPTED, FAILED_ATTEMPT, RETURNING, RETURNED, LOST, CANCELLED, UNDER_REVIEW
- **DispatchMode** : SELLER_PERSONAL_COURIER, PARTNER_AGENCY, PUBLIC_POOL
- **DeliveryLegType** : COLLECTION, INTERURBAN_TRANSIT, LAST_MILE, STATION_PICKUP, DIRECT_LOCAL
- **DeliveryLegStatus** : PLANNED, AWAITING_ASSIGNMENT, ASSIGNED, IN_PROGRESS, HANDOVER_DECLARED, ARRIVED_AT_STATION, COMPLETED, FAILED, CANCELLED
- **DeliveryMissionStatus** : OFFERED, RESERVED, ASSIGNED, ACCEPTED, COLLECTING, CARRYING, HANDOVER_PENDING, COMPLETED, DECLINED, EXPIRED, FAILED, CANCELLED, REASSIGNED
- **HandoverStep** : PICKUP_FROM_SELLER, HANDOVER_TO_CARRIER, ARRIVAL_AT_STATION, PICKUP_FROM_STATION, DELIVERY_TO_BUYER, BUYER_CONFORMITY_CONFIRMATION
- **VerificationMethod** : BUYER_CODE, SIGNED_GUEST_LINK, CARRIER_RECEIPT, STATION_AGENT_CONFIRMATION, PHOTO_DECLARATION
- **EvidenceStatus** : DECLARED, VERIFIED, REJECTED
- **ConversationAccessStatus** : ACTIVE, REVOKED, CLOSED
- **SettlementBeneficiaryType** : SELLER_BOUTIQUE, DELIVERY_AGENCY, INDEPENDENT_COURIER, PLATFORM_COMMISSION
- **SettlementStatus** : PENDING_PAYMENT, HELD_BY_PSP_OR_LEDGER, AWAITING_DELIVERY_VERIFICATION, AWAITING_BUYER_CONFORMITY, ELIGIBLE_FOR_RELEASE, ON_HOLD_DISPUTE, RELEASED_TO_WALLET, EXTERNALLY_SETTLED, REFUNDED, CANCELLED
- **DisputeScope** : PRODUCT_ONLY, DELIVERY_ONLY, BOTH
- **DeliveryDisputeStatus** : OPEN, UNDER_REVIEW, RESOLVED_REFUND_BUYER, RESOLVED_RELEASE_SELLER, RESOLVED_RELEASE_COURIER, RESOLVED_SPLIT, REJECTED
- **EmailOutboxStatus** : PENDING, PROCESSING, SENT, FAILED, DEAD
- **EmailChannelType** : SYSTEM, ACTIVITY
- **StorageVisibility** : PUBLIC, PRIVATE
- **StoredObjectStatus** : PENDING_UPLOAD, QUARANTINE, ACTIVE, REJECTED, DELETED
- **StoragePurpose** : PRODUCT_IMAGE, BOUTIQUE_LOGO, BOUTIQUE_COVER, USER_AVATAR, KYC_DOCUMENT, SHOP_CERTIFICATION_DOC, DISPUTE_EVIDENCE
- **KycDossierStatus** : DRAFT, SUBMITTED, UNDER_REVIEW, APPROVED, REJECTED, NEEDS_MORE_INFO, RESUBMITTED
- **KycSellerType** : INDIVIDUAL, COMPANY
- **ShopCertificationStatus** : NOT_REQUESTED, SUBMITTED, UNDER_REVIEW, APPROVED, REJECTED, NEEDS_MORE_INFO, REVOKED
- **AttributeDataType** : TEXT, NUMBER, BOOLEAN, ENUM, DATE
- **ProductChangeAction** : CREATE, UPDATE, DELETE
