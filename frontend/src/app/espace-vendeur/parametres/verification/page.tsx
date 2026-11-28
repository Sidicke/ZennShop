"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { apiFetch } from "@/lib/api/http";
import { getBoutiqueId, getSessionUser } from "@/lib/api/session";
import { uploadPrivateDocument } from "@/lib/storageUpload";
import { getAcceptancePayload } from "@/lib/legal/documents";
import { DashboardCard, CardHeader } from "@/components/dashboard/ui/DashboardCard";
import { Icon } from "@/components/dashboard/icons";
import { Toast } from "@/components/dashboard/ui/Toast";
import { cn } from "@/lib/utils";

type AcceptedIdDocCode = "CNI" | "PASSPORT" | "CIP";
type KycDocumentSide = "FRONT" | "BACK" | "PASSPORT_ID" | "SUPPORTING";

interface IdDocOption {
  code: AcceptedIdDocCode;
  label: string;
  description: string;
  sides: Array<{ side: KycDocumentSide; label: string }>;
}

interface KycDocumentRow {
  id: string;
  type: "IDENTITY" | "REGISTRE" | "LICENCE" | "PHOTO_BOUTIQUE" | "ADDRESS";
  documentSide?: KycDocumentSide | null;
  label: string;
  status: string;
  mimeType?: string | null;
  sizeBytes?: number | null;
  rejectionReason?: string | null;
  storedObjectId?: string | null;
  fileDeleted?: boolean;
  createdAt: string;
}

interface KycDossierResponse {
  boutiqueId: string;
  boutiqueName: string;
  ownerId: string;
  ownerBoutiquesCount: number;
  inheritedFromOwnerKyc: boolean;
  verificationStatus: string;
  step1Complete: boolean;
  step1MissingFields: string[];
  acceptedIdDocumentTypes: IdDocOption[];
  dossier: {
    id: string;
    sellerType: "INDIVIDUAL" | "COMPANY";
    status: "DRAFT" | "SUBMITTED" | "UNDER_REVIEW" | "APPROVED" | "REJECTED" | "NEEDS_MORE_INFO" | "RESUBMITTED";
    firstName: string | null;
    lastName: string | null;
    birthDate: string | null;
    country: string | null;
    city: string | null;
    phone: string | null;
    email: string | null;
    legalName: string | null;
    registrationNo: string | null;
    businessAddress: string | null;
    taxId: string | null;
    idDocumentType: AcceptedIdDocCode;
    privacyAcceptedAt: string | null;
    submittedAt: string | null;
    lastReviewedAt: string | null;
    decisionReason: string | null;
    submissionCount: number;
  };
  documents: KycDocumentRow[];
}

const DOSSIER_STATUS_META: Record<string, { label: string; cls: string }> = {
  DRAFT: { label: "Brouillon", cls: "border-line bg-ink-50 text-ink-700" },
  SUBMITTED: { label: "Soumis · En attente", cls: "border-amber-200 bg-amber-50 text-amber-800" },
  UNDER_REVIEW: { label: "En cours d'examen", cls: "border-blue-200 bg-blue-50 text-blue-800" },
  RESUBMITTED: { label: "Re-soumis · En attente", cls: "border-amber-200 bg-amber-50 text-amber-800" },
  NEEDS_MORE_INFO: { label: "Compléments demandés", cls: "border-amber-300 bg-amber-100 text-amber-900" },
  APPROVED: { label: "Identité vérifiée", cls: "border-emerald-200 bg-emerald-50 text-emerald-800" },
  REJECTED: { label: "Refusé", cls: "border-red-200 bg-red-50 text-red-700" },
};

const STEPS = [
  { id: 1, title: "Informations personnelles", subtitle: "Identité du propriétaire" },
  { id: 2, title: "Pièce d'identité", subtitle: "Document officiel" },
  { id: 3, title: "Récapitulatif", subtitle: "Confidentialité & envoi" },
] as const;

export default function SellerVerificationPage() {
  const boutiqueId = getBoutiqueId() || getSessionUser()?.boutiqueId || "";
  const draftStorageKey = boutiqueId ? `zennshop_kyc_draft_${boutiqueId}` : "";

  const [data, setData] = useState<KycDossierResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Step 1 fields
  const [sellerType, setSellerType] = useState<"INDIVIDUAL" | "COMPANY">("INDIVIDUAL");
  const [lastName, setLastName] = useState("");
  const [firstName, setFirstName] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [country, setCountry] = useState("Bénin");
  const [city, setCity] = useState("");
  const [businessAddress, setBusinessAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [legalName, setLegalName] = useState("");
  const [registrationNo, setRegistrationNo] = useState("");
  const [taxId, setTaxId] = useState("");
  const [savingStep1, setSavingStep1] = useState(false);

  // Step 2 fields
  const [idDocumentType, setIdDocumentType] = useState<AcceptedIdDocCode>("CNI");
  const [uploadingSlot, setUploadingSlot] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [previewUrls, setPreviewUrls] = useState<Record<string, string>>({});
  const [loadingPreviewId, setLoadingPreviewId] = useState<string | null>(null);

  // Step 3 fields
  const [privacyAccepted, setPrivacyAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    if (!boutiqueId) {
      setLoading(false);
      return;
    }
    setError(null);
    try {
      const res = await apiFetch<KycDossierResponse>(`/kyc/boutiques/${encodeURIComponent(boutiqueId)}`);
      setData(res);

      let localDraft: Record<string, string> | null = null;
      if (draftStorageKey && typeof window !== "undefined") {
        try {
          const raw = window.localStorage.getItem(draftStorageKey);
          if (raw) localDraft = JSON.parse(raw);
        } catch {
          localDraft = null;
        }
      }

      const d = res.dossier;
      const isEditableStatus = d.status === "DRAFT" || d.status === "NEEDS_MORE_INFO" || d.status === "REJECTED";

      setSellerType((isEditableStatus && localDraft?.sellerType as "INDIVIDUAL" | "COMPANY") || d.sellerType);
      setLastName((isEditableStatus && localDraft?.lastName) || d.lastName || "");
      setFirstName((isEditableStatus && localDraft?.firstName) || d.firstName || "");
      setBirthDate((isEditableStatus && localDraft?.birthDate) || d.birthDate || "");
      setCountry((isEditableStatus && localDraft?.country) || d.country || "Bénin");
      setCity((isEditableStatus && localDraft?.city) || d.city || "");
      setBusinessAddress((isEditableStatus && localDraft?.businessAddress) || d.businessAddress || "");
      setPhone((isEditableStatus && localDraft?.phone) || d.phone || "");
      setEmail((isEditableStatus && localDraft?.email) || d.email || "");
      setLegalName((isEditableStatus && localDraft?.legalName) || d.legalName || "");
      setRegistrationNo((isEditableStatus && localDraft?.registrationNo) || d.registrationNo || "");
      setTaxId((isEditableStatus && localDraft?.taxId) || d.taxId || "");
      setIdDocumentType((isEditableStatus && localDraft?.idDocumentType as AcceptedIdDocCode) || d.idDocumentType || "CNI");
      setPrivacyAccepted(Boolean(d.privacyAcceptedAt));

      if (!isEditableStatus) {
        setStep(3);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible de charger votre dossier KYC.");
    } finally {
      setLoading(false);
    }
  }, [boutiqueId, draftStorageKey]);

  useEffect(() => {
    void load();
  }, [load]);

  const editable =
    data?.dossier.status === "DRAFT" ||
    data?.dossier.status === "NEEDS_MORE_INFO" ||
    data?.dossier.status === "REJECTED";

  // Persist local draft across page refresh / navigation
  useEffect(() => {
    if (!draftStorageKey || !editable || typeof window === "undefined") return;
    try {
      window.localStorage.setItem(
        draftStorageKey,
        JSON.stringify({
          sellerType,
          lastName,
          firstName,
          birthDate,
          country,
          city,
          businessAddress,
          phone,
          email,
          legalName,
          registrationNo,
          taxId,
          idDocumentType,
        }),
      );
    } catch {
      // ignore storage quota errors
    }
  }, [
    draftStorageKey,
    editable,
    sellerType,
    lastName,
    firstName,
    birthDate,
    country,
    city,
    businessAddress,
    phone,
    email,
    legalName,
    registrationNo,
    taxId,
    idDocumentType,
  ]);

  const step1Validation = useMemo(() => {
    const missing: string[] = [];
    if (!lastName.trim()) missing.push("Nom légal");
    if (!firstName.trim()) missing.push("Prénoms");
    if (!birthDate) {
      missing.push("Date de naissance");
    } else {
      const dob = new Date(birthDate);
      const age = (Date.now() - dob.getTime()) / (365.25 * 24 * 60 * 60 * 1000);
      if (Number.isNaN(dob.getTime()) || age < 18) missing.push("Date de naissance (18 ans min.)");
    }
    if (!country.trim()) missing.push("Pays de résidence");
    if (!city.trim()) missing.push("Ville");
    if (!businessAddress.trim()) missing.push("Adresse de résidence");
    if (!phone.trim()) missing.push("Téléphone");
    if (!email.trim() || !email.includes("@")) missing.push("Email valide");
    if (sellerType === "COMPANY" && !legalName.trim()) missing.push("Raison sociale");
    return { valid: missing.length === 0, missing };
  }, [lastName, firstName, birthDate, country, city, businessAddress, phone, email, sellerType, legalName]);

  const selectedIdOption = useMemo(() => {
    const options = data?.acceptedIdDocumentTypes ?? [];
    return options.find((o) => o.code === idDocumentType) ?? options[0] ?? null;
  }, [data, idDocumentType]);

  const activeIdentityDocs = useMemo(
    () => (data?.documents ?? []).filter((d) => d.type === "IDENTITY" && d.status !== "rejected"),
    [data],
  );

  const activeRegistreDocs = useMemo(
    () => (data?.documents ?? []).filter((d) => d.type === "REGISTRE" && d.status !== "rejected"),
    [data],
  );

  const step2Validation = useMemo(() => {
    if (!selectedIdOption) return { valid: false, missing: ["Type de pièce"] };
    const missing: string[] = [];
    for (const s of selectedIdOption.sides) {
      if (!activeIdentityDocs.some((d) => (d.documentSide || "FRONT") === s.side)) {
        missing.push(s.label);
      }
    }
    if (sellerType === "COMPANY" && activeRegistreDocs.length === 0) {
      missing.push("Registre de commerce / RCCM");
    }
    return { valid: missing.length === 0, missing };
  }, [selectedIdOption, activeIdentityDocs, sellerType, activeRegistreDocs]);

  const saveStep1Profile = async (advanceToStep2: boolean) => {
    if (!boutiqueId || !editable) return;
    if (!step1Validation.valid) {
      setError(`Champs obligatoires incomplets : ${step1Validation.missing.join(", ")}.`);
      return;
    }
    setSavingStep1(true);
    setError(null);
    try {
      await apiFetch(`/kyc/boutiques/${encodeURIComponent(boutiqueId)}/profile`, {
        method: "PATCH",
        body: JSON.stringify({
          sellerType,
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          birthDate,
          country: country.trim(),
          city: city.trim(),
          businessAddress: businessAddress.trim(),
          phone: phone.trim(),
          email: email.trim(),
          legalName: legalName.trim() || undefined,
          registrationNo: registrationNo.trim() || undefined,
          taxId: taxId.trim() || undefined,
          idDocumentType,
        }),
      });
      await load();
      setToast("Informations personnelles enregistrées.");
      if (advanceToStep2) {
        setStep(2);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur lors de l'enregistrement.");
    } finally {
      setSavingStep1(false);
    }
  };

  const handleUploadSlot = async (
    slotKey: string,
    type: "IDENTITY" | "REGISTRE",
    side: KycDocumentSide,
    label: string,
    file: File,
  ) => {
    if (!boutiqueId || !editable) return;
    setUploadingSlot(slotKey);
    setUploadProgress(5);
    setError(null);
    try {
      const uploaded = await uploadPrivateDocument(file, "KYC_DOCUMENT", boutiqueId, {
        onProgress: (pct) => setUploadProgress(pct),
      });
      await apiFetch(`/kyc/boutiques/${encodeURIComponent(boutiqueId)}/documents`, {
        method: "POST",
        body: JSON.stringify({
          type,
          documentSide: side,
          idDocumentType,
          label,
          storedObjectId: uploaded.objectId,
        }),
      });
      setToast(`Document « ${label} » téléversé et vérifié.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Échec du téléversement du document.");
    } finally {
      setUploadingSlot(null);
      setUploadProgress(0);
    }
  };

  const handlePreviewDoc = async (docId: string) => {
    if (!boutiqueId) return;
    setLoadingPreviewId(docId);
    setError(null);
    try {
      const res = await apiFetch<{ url: string }>(
        `/kyc/boutiques/${encodeURIComponent(boutiqueId)}/documents/${encodeURIComponent(docId)}/read-url`,
      );
      setPreviewUrls((prev) => ({ ...prev, [docId]: res.url }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible d'afficher l'aperçu sécurisé.");
    } finally {
      setLoadingPreviewId(null);
    }
  };

  const handleDeleteDoc = async (docId: string) => {
    if (!boutiqueId || !editable) return;
    try {
      await apiFetch(`/kyc/boutiques/${encodeURIComponent(boutiqueId)}/documents/${encodeURIComponent(docId)}`, {
        method: "DELETE",
      });
      setPreviewUrls((prev) => {
        const next = { ...prev };
        delete next[docId];
        return next;
      });
      setToast("Document supprimé.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Suppression impossible.");
    }
  };

  const handleSubmitDossier = async () => {
    if (!boutiqueId || !editable || submitting) return;
    if (!step1Validation.valid) {
      setError(`Étape 1 incomplète : ${step1Validation.missing.join(", ")}.`);
      setStep(1);
      return;
    }
    if (!step2Validation.valid) {
      setError(`Étape 2 incomplète : ${step2Validation.missing.join(", ")}.`);
      setStep(2);
      return;
    }
    if (!privacyAccepted) {
      setError("Veuillez accepter la notice de confidentialité avant de soumettre votre dossier.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await apiFetch(`/kyc/boutiques/${encodeURIComponent(boutiqueId)}/submit`, {
        method: "POST",
        body: JSON.stringify({
          privacyAccepted: true,
          idDocumentType,
          acceptedLegalDocs: getAcceptancePayload(["kyc", "confidentialite", "contrat-vendeur"]),
        }),
      });
      if (draftStorageKey && typeof window !== "undefined") {
        window.localStorage.removeItem(draftStorageKey);
      }
      setToast("Dossier KYC soumis pour examen administratif.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible de soumettre le dossier.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-sm text-ink-500">Chargement du dossier KYC…</div>;
  }

  if (!data) {
    return (
      <DashboardCard className="p-6 text-center text-sm text-ink-600">
        {error || "Aucune boutique active sélectionnée."}
      </DashboardCard>
    );
  }

  const statusMeta = DOSSIER_STATUS_META[data.dossier.status] ?? DOSSIER_STATUS_META.DRAFT;

  return (
    <div className="flex flex-col gap-6">
      {/* En-tête & statut */}
      <DashboardCard className="p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-gold-strong">
              Identité Vendeur &amp; Conformité KYC
            </p>
            <h2 className="mt-1 font-display text-xl font-bold text-ink-950">
              Vérification d&apos;identité · {data.boutiqueName}
            </h2>
            <p className="mt-1 text-xs text-ink-500">
              Une seule vérification d&apos;identité couvre l&apos;ensemble des boutiques dont vous êtes le propriétaire légal.
              La certification commerciale reste une démarche séparée par boutique.
            </p>
          </div>
          <span className={cn("inline-flex rounded-full border px-3 py-1 font-mono text-xs font-semibold", statusMeta.cls)}>
            {statusMeta.label}
          </span>
        </div>

        {data.inheritedFromOwnerKyc && data.dossier.status === "APPROVED" && (
          <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-900">
            <strong>Identité déjà vérifiée :</strong> votre KYC propriétaire est validé et couvre automatiquement vos{" "}
            {data.ownerBoutiquesCount} boutique(s). Vous pouvez gérer la certification commerciale de chaque boutique séparément dans{" "}
            <Link href="/espace-vendeur/parametres/certification" className="font-semibold underline">
              Certification boutique
            </Link>.
          </div>
        )}

        {data.dossier.decisionReason && (
          <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
            <strong>Motif / demande de l&apos;équipe de vérification :</strong> {data.dossier.decisionReason}
          </div>
        )}

        {/* Indicateur de progression 3 étapes */}
        <nav aria-label="Étapes de vérification KYC" className="mt-6 grid gap-3 sm:grid-cols-3">
          {STEPS.map((s) => {
            const isCurrent = step === s.id;
            const isDone =
              (s.id === 1 && data.step1Complete && step > 1) ||
              (s.id === 2 && step2Validation.valid && step > 2) ||
              (!editable && data.dossier.status === "APPROVED");
            const canClick =
              !editable ||
              s.id === 1 ||
              (s.id === 2 && data.step1Complete) ||
              (s.id === 3 && data.step1Complete && step2Validation.valid);

            return (
              <button
                key={s.id}
                type="button"
                disabled={!canClick}
                onClick={() => canClick && setStep(s.id)}
                className={cn(
                  "flex items-center gap-3 rounded-xl border p-3 text-left transition-colors",
                  isCurrent
                    ? "border-midnight-950 bg-midnight-950 text-white"
                    : isDone
                      ? "border-emerald-200 bg-emerald-50/70 text-emerald-950 hover:border-emerald-300"
                      : "border-line bg-surface text-ink-700 hover:border-ink-300",
                  !canClick && "cursor-not-allowed opacity-50",
                )}
              >
                <span
                  className={cn(
                    "flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-mono text-xs font-bold",
                    isCurrent
                      ? "bg-gold-300 text-midnight-950"
                      : isDone
                        ? "bg-emerald-600 text-white"
                        : "bg-ink-100 text-ink-700",
                  )}
                >
                  {isDone ? "✓" : s.id}
                </span>
                <div>
                  <p className="text-xs font-semibold">{s.title}</p>
                  <p className={cn("text-[11px]", isCurrent ? "text-white/75" : "text-ink-500")}>
                    {s.subtitle}
                  </p>
                </div>
              </button>
            );
          })}
        </nav>
      </DashboardCard>

      {error && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs font-medium text-red-700">
          {error}
        </p>
      )}

      {/* ÉTAPE 1 : Informations personnelles */}
      {step === 1 && (
        <DashboardCard className="p-5 sm:p-6">
          <CardHeader
            title="Étape 1 — Informations personnelles du vendeur"
            subtitle="Les champs marqués * sont obligatoires pour identifier légalement le titulaire du compte. Les champs déjà présents dans votre profil sont pré-remplis."
          />

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void saveStep1Profile(true);
            }}
            className="mt-5 grid gap-4 sm:grid-cols-2"
          >
            <div>
              <label htmlFor="kyc-last-name" className="mb-1.5 block text-xs font-semibold text-ink-800">
                Nom légal <span className="text-red-600">*</span>
              </label>
              <input
                id="kyc-last-name"
                required
                disabled={!editable}
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                placeholder="Ex. Kouassi"
                className="zenn-focus-ring w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-xs text-ink-950 disabled:opacity-60"
              />
            </div>

            <div>
              <label htmlFor="kyc-first-name" className="mb-1.5 block text-xs font-semibold text-ink-800">
                Prénoms <span className="text-red-600">*</span>
              </label>
              <input
                id="kyc-first-name"
                required
                disabled={!editable}
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder="Ex. Jean-Marc"
                className="zenn-focus-ring w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-xs text-ink-950 disabled:opacity-60"
              />
            </div>

            <div>
              <label htmlFor="kyc-birth-date" className="mb-1.5 block text-xs font-semibold text-ink-800">
                Date de naissance <span className="text-red-600">*</span>
              </label>
              <input
                id="kyc-birth-date"
                type="date"
                required
                disabled={!editable}
                value={birthDate}
                onChange={(e) => setBirthDate(e.target.value)}
                className="zenn-focus-ring w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-xs text-ink-950 disabled:opacity-60"
              />
            </div>

            <div>
              <label htmlFor="kyc-seller-type" className="mb-1.5 block text-xs font-semibold text-ink-800">
                Type de vendeur <span className="text-red-600">*</span>
              </label>
              <select
                id="kyc-seller-type"
                disabled={!editable}
                value={sellerType}
                onChange={(e) => setSellerType(e.target.value as "INDIVIDUAL" | "COMPANY")}
                className="zenn-focus-ring w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-xs text-ink-950 disabled:opacity-60"
              >
                <option value="INDIVIDUAL">Vendeur individuel / Particulier</option>
                <option value="COMPANY">Société / Entreprise immatriculée</option>
              </select>
            </div>

            <div>
              <label htmlFor="kyc-country" className="mb-1.5 block text-xs font-semibold text-ink-800">
                Pays de résidence <span className="text-red-600">*</span>
              </label>
              <input
                id="kyc-country"
                required
                disabled={!editable}
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                placeholder="Ex. Bénin"
                className="zenn-focus-ring w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-xs text-ink-950 disabled:opacity-60"
              />
            </div>

            <div>
              <label htmlFor="kyc-city" className="mb-1.5 block text-xs font-semibold text-ink-800">
                Ville <span className="text-red-600">*</span>
              </label>
              <input
                id="kyc-city"
                required
                disabled={!editable}
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Ex. Cotonou"
                className="zenn-focus-ring w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-xs text-ink-950 disabled:opacity-60"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="kyc-address" className="mb-1.5 block text-xs font-semibold text-ink-800">
                Adresse de résidence <span className="text-red-600">*</span>
              </label>
              <input
                id="kyc-address"
                required
                disabled={!editable}
                value={businessAddress}
                onChange={(e) => setBusinessAddress(e.target.value)}
                placeholder="Ex. Quartier Haie Vive, Rue 123"
                className="zenn-focus-ring w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-xs text-ink-950 disabled:opacity-60"
              />
            </div>

            <div>
              <label htmlFor="kyc-phone" className="mb-1.5 block text-xs font-semibold text-ink-800">
                Numéro de téléphone <span className="text-red-600">*</span>
              </label>
              <input
                id="kyc-phone"
                type="tel"
                required
                disabled={!editable}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Ex. +229 01 97 00 00 00"
                className="zenn-focus-ring w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-xs text-ink-950 disabled:opacity-60"
              />
            </div>

            <div>
              <label htmlFor="kyc-email" className="mb-1.5 block text-xs font-semibold text-ink-800">
                Adresse email <span className="text-red-600">*</span>
              </label>
              <input
                id="kyc-email"
                type="email"
                required
                disabled={!editable}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="vous@exemple.com"
                className="zenn-focus-ring w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-xs text-ink-950 disabled:opacity-60"
              />
            </div>

            {sellerType === "COMPANY" && (
              <>
                <div>
                  <label htmlFor="kyc-legal-name" className="mb-1.5 block text-xs font-semibold text-ink-800">
                    Raison sociale <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="kyc-legal-name"
                    required
                    disabled={!editable}
                    value={legalName}
                    onChange={(e) => setLegalName(e.target.value)}
                    placeholder="Ex. Kouassi Distribution SARL"
                    className="zenn-focus-ring w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-xs text-ink-950 disabled:opacity-60"
                  />
                </div>
                <div>
                  <label htmlFor="kyc-reg-no" className="mb-1.5 block text-xs font-semibold text-ink-800">
                    Numéro RCCM / Registre <span className="font-normal text-ink-400">(facultatif)</span>
                  </label>
                  <input
                    id="kyc-reg-no"
                    disabled={!editable}
                    value={registrationNo}
                    onChange={(e) => setRegistrationNo(e.target.value)}
                    placeholder="Ex. RB/COT/2026 B 1234"
                    className="zenn-focus-ring w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-xs text-ink-950 disabled:opacity-60"
                  />
                </div>
              </>
            )}

            <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
              <p className="text-[11px] text-ink-500">
                Finalité : identification légale du vendeur et prévention de la fraude. Aucune donnée biométrique n&apos;est collectée.
              </p>
              {editable && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={savingStep1}
                    onClick={() => void saveStep1Profile(false)}
                    className="rounded-xl border border-line bg-surface px-4 py-2 text-xs font-semibold text-ink-950 hover:border-gold-mid cursor-pointer disabled:opacity-50"
                  >
                    Enregistrer le brouillon
                  </button>
                  <button
                    type="submit"
                    disabled={savingStep1}
                    className="rounded-xl bg-midnight-950 px-5 py-2.5 text-xs font-semibold text-gold-300 hover:bg-midnight-800 cursor-pointer disabled:opacity-50"
                  >
                    {savingStep1 ? "Enregistrement…" : "Continuer vers la pièce d'identité →"}
                  </button>
                </div>
              )}
            </div>
          </form>
        </DashboardCard>
      )}

      {/* ÉTAPE 2 : Pièce d'identité */}
      {step === 2 && (
        <DashboardCard className="p-5 sm:p-6">
          <CardHeader
            title="Étape 2 — Pièce d'identité officielle"
            subtitle="Sélectionnez le type de document puis téléversez les faces demandées (JPEG, PNG, WebP ou PDF, max 10 Mo)."
          />

          <div className="mt-4">
            <label className="mb-2 block text-xs font-semibold text-ink-800">
              Type de pièce d&apos;identité <span className="text-red-600">*</span>
            </label>
            <div className="grid gap-3 sm:grid-cols-3">
              {data.acceptedIdDocumentTypes.map((opt) => (
                <button
                  key={opt.code}
                  type="button"
                  disabled={!editable}
                  onClick={() => setIdDocumentType(opt.code)}
                  className={cn(
                    "rounded-xl border p-3.5 text-left transition-colors cursor-pointer",
                    idDocumentType === opt.code
                      ? "border-midnight-950 bg-midnight-950/5 ring-1 ring-midnight-950"
                      : "border-line bg-surface hover:border-ink-300",
                  )}
                >
                  <p className="text-xs font-semibold text-ink-950">{opt.label}</p>
                  <p className="mt-1 text-[11px] text-ink-500">{opt.description}</p>
                </button>
              ))}
            </div>
          </div>

          {/* Emplacements dynamiques selon le type sélectionné */}
          <div className="mt-6 space-y-4">
            {selectedIdOption?.sides.map((sideItem) => {
              const slotKey = `IDENTITY_${sideItem.side}`;
              const existingDoc = activeIdentityDocs.find(
                (d) => (d.documentSide || "FRONT") === sideItem.side,
              );
              const isUploading = uploadingSlot === slotKey;
              const previewUrl = existingDoc ? previewUrls[existingDoc.id] : undefined;

              return (
                <div key={slotKey} className="rounded-xl border border-line bg-ink-50/30 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-semibold text-ink-950">{sideItem.label}</p>
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-800">
                          Requis
                        </span>
                        {existingDoc && (
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-800">
                            Téléversé
                          </span>
                        )}
                      </div>
                      {existingDoc && (
                        <p className="mt-1 text-xs text-ink-600">
                          {existingDoc.mimeType || "Fichier"} ·{" "}
                          {existingDoc.sizeBytes ? `${Math.round(existingDoc.sizeBytes / 1024)} Ko` : ""}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {existingDoc && !existingDoc.fileDeleted && (
                        <button
                          type="button"
                          onClick={() => void handlePreviewDoc(existingDoc.id)}
                          disabled={loadingPreviewId === existingDoc.id}
                          className="rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-ink-800 hover:border-gold-mid cursor-pointer"
                        >
                          {loadingPreviewId === existingDoc.id ? "Chargement…" : "Aperçu sécurisé"}
                        </button>
                      )}
                      {editable && (
                        <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-midnight-950 px-3.5 py-2 text-xs font-semibold text-gold-300 hover:bg-midnight-800">
                          <Icon name="plus" size={14} />
                          <span>
                            {isUploading
                              ? `Envoi ${uploadProgress}%`
                              : existingDoc
                                ? "Remplacer"
                                : "Téléverser"}
                          </span>
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp,application/pdf"
                            className="hidden"
                            disabled={Boolean(uploadingSlot)}
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              e.target.value = "";
                              if (file) {
                                void handleUploadSlot(slotKey, "IDENTITY", sideItem.side, sideItem.label, file);
                              }
                            }}
                          />
                        </label>
                      )}
                      {editable && existingDoc && existingDoc.status !== "approved" && (
                        <button
                          type="button"
                          onClick={() => void handleDeleteDoc(existingDoc.id)}
                          className="text-xs font-medium text-red-600 hover:underline cursor-pointer"
                        >
                          Supprimer
                        </button>
                      )}
                    </div>
                  </div>

                  {isUploading && (
                    <div className="mt-3">
                      <div className="h-2 w-full overflow-hidden rounded-full bg-ink-100">
                        <div
                          className="h-full bg-gold-strong transition-all duration-200"
                          style={{ width: `${uploadProgress}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {previewUrl && existingDoc && (
                    <div className="mt-3 rounded-lg border border-line bg-surface p-3">
                      {existingDoc.mimeType === "application/pdf" ? (
                        <a
                          href={previewUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs font-semibold text-blue-700 underline"
                        >
                          Ouvrir le document PDF dans un nouvel onglet ↗
                        </a>
                      ) : (
                        <img
                          src={previewUrl}
                          alt={`Aperçu ${sideItem.label}`}
                          className="max-h-56 rounded-lg object-contain"
                        />
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {sellerType === "COMPANY" && (
              <div className="rounded-xl border border-line bg-ink-50/30 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-semibold text-ink-950">Registre de commerce / RCCM</p>
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-800">
                        Requis (Société)
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-ink-500">
                      Extrait RCCM ou attestation d&apos;immatriculation de la société.
                    </p>
                  </div>
                  {editable && (
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-midnight-950 px-3.5 py-2 text-xs font-semibold text-gold-300 hover:bg-midnight-800">
                      <Icon name="plus" size={14} />
                      <span>
                        {uploadingSlot === "REGISTRE"
                          ? `Envoi ${uploadProgress}%`
                          : activeRegistreDocs.length > 0
                            ? "Remplacer"
                            : "Téléverser"}
                      </span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,application/pdf"
                        className="hidden"
                        disabled={Boolean(uploadingSlot)}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = "";
                          if (file) {
                            void handleUploadSlot(
                              "REGISTRE",
                              "REGISTRE",
                              "SUPPORTING",
                              "Registre de commerce / RCCM",
                              file,
                            );
                          }
                        }}
                      />
                    </label>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="rounded-xl border border-line bg-surface px-4 py-2 text-xs font-semibold text-ink-950 hover:border-ink-300 cursor-pointer"
            >
              ← Retour aux informations
            </button>
            <button
              type="button"
              disabled={!step2Validation.valid}
              onClick={() => setStep(3)}
              className="rounded-xl bg-midnight-950 px-5 py-2.5 text-xs font-semibold text-gold-300 hover:bg-midnight-800 cursor-pointer disabled:opacity-50"
            >
              Continuer vers le récapitulatif →
            </button>
          </div>
        </DashboardCard>
      )}

      {/* ÉTAPE 3 : Récapitulatif & Notice de confidentialité */}
      {step === 3 && (
        <DashboardCard className="p-5 sm:p-6">
          <CardHeader
            title="Étape 3 — Récapitulatif et notice de confidentialité"
            subtitle="Vérifiez vos informations avant de transmettre votre dossier pour examen administratif."
          />

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-line bg-ink-50/30 p-4 text-xs">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-500">
                Identité déclarée
              </p>
              <dl className="mt-2 space-y-1.5 text-ink-800">
                <div><strong>Nom complet :</strong> {firstName} {lastName}</div>
                <div><strong>Date de naissance :</strong> {birthDate || "—"}</div>
                <div><strong>Type :</strong> {sellerType === "COMPANY" ? `Société (${legalName})` : "Vendeur individuel"}</div>
                <div><strong>Localisation :</strong> {businessAddress}, {city}, {country}</div>
                <div><strong>Contact :</strong> {phone} · {email}</div>
              </dl>
            </div>

            <div className="rounded-xl border border-line bg-ink-50/30 p-4 text-xs">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-500">
                Documents transmis ({selectedIdOption?.label ?? idDocumentType})
              </p>
              <ul className="mt-2 space-y-2">
                {data.documents
                  .filter((d) => d.status !== "rejected")
                  .map((d) => (
                    <li key={d.id} className="flex items-center justify-between gap-2">
                      <span className="font-medium text-ink-900">{d.label}</span>
                      <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                        {d.fileDeleted ? "Purgé (statut conservé)" : d.mimeType || "Prêt"}
                      </span>
                    </li>
                  ))}
              </ul>
            </div>
          </div>

          {/* Notice de confidentialité */}
          <div className="mt-5 rounded-xl border border-blue-200 bg-blue-50/70 p-4 text-xs text-ink-800">
            <h3 className="font-semibold text-ink-950">Notice de confidentialité et protection des données</h3>
            <ul className="mt-2 list-disc space-y-1 pl-4 text-ink-700">
              <li>
                <strong>Finalité de la collecte :</strong> vérifier l&apos;identité légale du vendeur, prévenir la fraude et sécuriser les transactions sur ZennShop.
              </li>
              <li>
                <strong>Accès autorisé :</strong> vos documents sont stockés dans un espace privé chiffré et consultés uniquement par les administrateurs habilités lors du contrôle de conformité (chaque consultation est journalisée).
              </li>
              <li>
                <strong>Règles de conservation :</strong> après décision administrative, les pièces justificatives sont soumises à une politique de rétention limitée et purgées automatiquement à expiration (tout en conservant uniquement les métadonnées d&apos;audit).
              </li>
              <li>
                <strong>Vos droits :</strong> vous disposez d&apos;un droit d&apos;accès, de rectification et de suppression de vos données personnelles auprès du support ZennShop, sous réserve des obligations légales applicables.
              </li>
            </ul>
            {editable && (
              <label className="mt-3 flex items-start gap-2.5 font-medium text-ink-950 cursor-pointer">
                <input
                  type="checkbox"
                  checked={privacyAccepted}
                  onChange={(e) => setPrivacyAccepted(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-line"
                />
                <span>
                  J&apos;atteste l&apos;exactitude des informations fournies et j&apos;accepte la{" "}
                  <Link
                    href="/legal/kyc"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-gold-strong underline underline-offset-2 hover:text-midnight-950"
                  >
                    politique de vérification d&apos;identité (KYC)
                  </Link>
                  , la{" "}
                  <Link
                    href="/legal/confidentialite"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-gold-strong underline underline-offset-2 hover:text-midnight-950"
                  >
                    politique de confidentialité
                  </Link>{" "}
                  et le{" "}
                  <Link
                    href="/legal/contrat-vendeur"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-gold-strong underline underline-offset-2 hover:text-midnight-950"
                  >
                    contrat d&apos;adhésion vendeur
                  </Link>
                  .
                </span>
              </label>
            )}
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
            {editable ? (
              <>
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="rounded-xl border border-line bg-surface px-4 py-2 text-xs font-semibold text-ink-950 hover:border-ink-300 cursor-pointer"
                >
                  ← Modifier les documents
                </button>
                <button
                  type="button"
                  disabled={submitting || !step1Validation.valid || !step2Validation.valid || !privacyAccepted}
                  onClick={() => void handleSubmitDossier()}
                  className="rounded-xl bg-midnight-950 px-5 py-2.5 text-sm font-semibold text-gold-300 transition-colors hover:bg-midnight-800 disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? "Soumission en cours…" : "Soumettre le dossier pour vérification"}
                </button>
              </>
            ) : (
              <p className="text-xs font-medium text-ink-600">
                Statut actuel : <strong>{statusMeta.label}</strong>
                {data.dossier.submittedAt && ` · Soumis le ${new Date(data.dossier.submittedAt).toLocaleDateString("fr-FR")}`}
              </p>
            )}
          </div>
        </DashboardCard>
      )}

      <Toast message={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
