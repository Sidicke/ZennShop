import { apiFetch } from "./http";

export interface LegalAcceptanceRecord {
  id: string;
  documentSlug: string;
  documentTitle: string;
  acceptedVersion: string;
  currentVersion: string;
  isLatestVersion: boolean;
  context: string;
  acceptedAt: string;
  orderReference: string | null;
  boutiqueId: string | null;
  route: string;
}

export interface MyLegalAcceptancesResponse {
  acceptances: LegalAcceptanceRecord[];
  catalogCount: number;
}

export const legalApi = {
  myAcceptances() {
    return apiFetch<MyLegalAcceptancesResponse>("/legal/my-acceptances");
  },

  accept(input: {
    context: "REGISTRATION" | "CHECKOUT" | "KYC" | "SELLER_ONBOARDING" | "MANUAL";
    documents: Array<{ slug: string; version?: string }>;
    orderId?: string;
    boutiqueId?: string;
  }) {
    return apiFetch<LegalAcceptanceRecord[]>("/legal/accept", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },
};
