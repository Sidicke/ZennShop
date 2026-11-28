"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  BeninStationItem,
  DeliveryModeType,
  DeliveryQuoteResult,
  LOCAL_BENIN_GEOGRAPHY,
  StructuredBeninAddressInput,
  deliveryApi,
} from "@/lib/delivery-api";
import { formatPrice } from "@/constants/store";

interface BeninAddressFormProps {
  boutiqueId?: string | null;
  contactPhone: string;
  recipientName?: string;
  selectedPackPrice?: number;
  initialCommune?: string;
  onChange: (data: {
    structuredAddress: StructuredBeninAddressInput;
    deliveryMode: DeliveryModeType;
    destinationStationId?: string;
    formattedAddressSummary: string;
    quote: DeliveryQuoteResult | null;
  }) => void;
}

export function BeninAddressForm({
  boutiqueId,
  contactPhone,
  recipientName,
  selectedPackPrice,
  initialCommune,
  onChange,
}: BeninAddressFormProps) {
  const departments = useMemo(() => Object.keys(LOCAL_BENIN_GEOGRAPHY), []);
  const [department, setDepartment] = useState<string>("Littoral");
  const [commune, setCommune] = useState<string>(initialCommune || "Cotonou");

  useEffect(() => {
    if (!initialCommune) return;
    for (const [dept, data] of Object.entries(LOCAL_BENIN_GEOGRAPHY)) {
      if (Object.keys(data.communes).some((c) => c.toLowerCase() === initialCommune.toLowerCase())) {
        setDepartment(dept);
        setCommune(initialCommune);
        break;
      }
    }
  }, [initialCommune]);
  const [arrondissement, setArrondissement] = useState<string>("");
  const [quartier, setQuartier] = useState<string>("Haie Vive");
  const [streetOrLandmark, setStreetOrLandmark] = useState<string>("");
  const [deliveryMode, setDeliveryMode] = useState<DeliveryModeType>("HOME");
  const [destinationStationId, setDestinationStationId] = useState<string>("");

  const [gpsCoords, setGpsCoords] = useState<{
    latitude: number;
    longitude: number;
    accuracyMeters: number;
  } | null>(null);
  const [gpsLoading, setGpsLoading] = useState<boolean>(false);
  const [gpsError, setGpsError] = useState<string | null>(null);

  const [quote, setQuote] = useState<DeliveryQuoteResult | null>(null);
  const [stations, setStations] = useState<BeninStationItem[]>([]);

  const communesForDept = useMemo(() => {
    const deptObj = LOCAL_BENIN_GEOGRAPHY[department];
    return deptObj ? Object.keys(deptObj.communes) : ["Cotonou"];
  }, [department]);

  const currentCommuneMeta = useMemo(() => {
    return (
      LOCAL_BENIN_GEOGRAPHY[department]?.communes[commune] ?? {
        arrondissements: [],
        quartiers: [],
        isInterurban: false,
      }
    );
  }, [department, commune]);

  const handleDepartmentChange = (nextDept: string) => {
    setDepartment(nextDept);
    const nextCommunes = Object.keys(LOCAL_BENIN_GEOGRAPHY[nextDept]?.communes || {});
    const firstCommune = nextCommunes[0] || "Cotonou";
    setCommune(firstCommune);
    const meta = LOCAL_BENIN_GEOGRAPHY[nextDept]?.communes[firstCommune];
    setArrondissement(meta?.arrondissements?.[0] || "");
    setQuartier(meta?.quartiers?.[0] || "");
    if (meta?.isInterurban && deliveryMode === "HOME") {
      setDeliveryMode("INTERURBAN_STATION");
    } else if (!meta?.isInterurban && deliveryMode.startsWith("INTERURBAN")) {
      setDeliveryMode("HOME");
    }
  };

  const handleCommuneChange = (nextCommune: string) => {
    setCommune(nextCommune);
    const meta = LOCAL_BENIN_GEOGRAPHY[department]?.communes[nextCommune];
    setArrondissement(meta?.arrondissements?.[0] || "");
    setQuartier(meta?.quartiers?.[0] || "");
    if (meta?.isInterurban) {
      setDeliveryMode("INTERURBAN_STATION");
    } else {
      setDeliveryMode("HOME");
    }
  };

  const handleCaptureGps = () => {
    if (!navigator.geolocation) {
      setGpsError("Votre navigateur ne supporte pas la géolocalisation.");
      return;
    }
    setGpsLoading(true);
    setGpsError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsCoords({
          latitude: Number(pos.coords.latitude.toFixed(6)),
          longitude: Number(pos.coords.longitude.toFixed(6)),
          accuracyMeters: Math.round(pos.coords.accuracy || 25),
        });
        setGpsLoading(false);
      },
      () => {
        setGpsError("Position GPS indisponible. Votre repère écrit suffit.");
        setGpsLoading(false);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  useEffect(() => {
    let cancelled = false;
    deliveryApi
      .calculateQuote({
        boutiqueId: boutiqueId ?? undefined,
        destinationDepartment: department,
        destinationCommune: commune,
        destinationQuartier: quartier,
        deliveryMode,
        selectedPackPrice,
      })
      .then((res) => {
        if (cancelled) return;
        setQuote(res);
        if (res.recommendedStations?.length) {
          setStations(res.recommendedStations);
          if (!destinationStationId) {
            setDestinationStationId(res.recommendedStations[0].id);
          }
        } else {
          setStations([]);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [boutiqueId, department, commune, quartier, deliveryMode, selectedPackPrice]);

  useEffect(() => {
    const locationSource = gpsCoords ? "GPS_CONFIRMED" : "MANUAL_APPROXIMATE";
    const structuredAddress: StructuredBeninAddressInput = {
      department,
      commune,
      arrondissement: arrondissement || undefined,
      quartier: quartier || commune,
      streetOrLandmark: streetOrLandmark || `Quartier ${quartier}, ${commune}`,
      recipientName,
      contactPhone,
      latitude: gpsCoords?.latitude,
      longitude: gpsCoords?.longitude,
      accuracyMeters: gpsCoords?.accuracyMeters,
      locationSource,
      confirmedByCustomer: true,
    };

    const stationObj = stations.find((s) => s.id === destinationStationId);
    const formattedAddressSummary = [
      `${commune} (${department})`,
      quartier ? `Qtier ${quartier}` : "",
      streetOrLandmark ? `— ${streetOrLandmark}` : "",
      stationObj &&
      (deliveryMode === "INTERURBAN_STATION" || deliveryMode === "STATION_PICKUP")
        ? `— Retrait Gare : ${stationObj.name}`
        : "",
    ]
      .filter(Boolean)
      .join(" ");

    onChange({
      structuredAddress,
      deliveryMode,
      destinationStationId:
        deliveryMode === "INTERURBAN_STATION" || deliveryMode === "STATION_PICKUP"
          ? destinationStationId
          : undefined,
      formattedAddressSummary,
      quote,
    });
  }, [
    department,
    commune,
    arrondissement,
    quartier,
    streetOrLandmark,
    deliveryMode,
    destinationStationId,
    gpsCoords,
    quote,
    contactPhone,
    recipientName,
    stations,
  ]);

  const isStationMode =
    deliveryMode === "INTERURBAN_STATION" || deliveryMode === "STATION_PICKUP";

  return (
    <div className="rounded-2xl border border-midnight-950/15 bg-ivory-50/70 p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-bold text-midnight-950">
          Adresse de livraison
        </h3>
        {quote && (
          <span className="inline-flex items-center rounded-full bg-gold-400/20 px-3 py-1 text-xs font-semibold text-midnight-950">
            Délai estimé : {quote.estimatedMinHours}h–{quote.estimatedMaxHours}h
          </span>
        )}
      </div>

      {/* Mode de réception : 2 grands boutons clairs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() =>
            setDeliveryMode(currentCommuneMeta.isInterurban ? "INTERURBAN_HOME" : "HOME")
          }
          className={`rounded-xl border-2 px-4 py-3 text-left transition cursor-pointer ${
            !isStationMode
              ? "border-gold-500 bg-gold-400/15 text-midnight-950 shadow-sm"
              : "border-midnight-950/15 bg-white text-midnight-950/80 hover:border-gold-400"
          }`}
        >
          <span className="block text-sm font-bold text-midnight-950">
            Livraison à domicile
          </span>
          <span className="mt-0.5 block text-xs font-medium text-midnight-950/70">
            Remise directe à votre adresse
          </span>
        </button>

        <button
          type="button"
          onClick={() =>
            setDeliveryMode(
              currentCommuneMeta.isInterurban ? "INTERURBAN_STATION" : "STATION_PICKUP"
            )
          }
          className={`rounded-xl border-2 px-4 py-3 text-left transition cursor-pointer ${
            isStationMode
              ? "border-gold-500 bg-gold-400/15 text-midnight-950 shadow-sm"
              : "border-midnight-950/15 bg-white text-midnight-950/80 hover:border-gold-400"
          }`}
        >
          <span className="block text-sm font-bold text-midnight-950">
            Retrait en gare routière
          </span>
          <span className="mt-0.5 block text-xs font-medium text-midnight-950/70">
            Baobab Express, Confort Lines, Pax…
          </span>
        </button>
      </div>

      {/* Département & Ville */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div>
          <label
            htmlFor="benin-dept"
            className="mb-1.5 block text-sm font-semibold text-midnight-950"
          >
            Département
          </label>
          <select
            id="benin-dept"
            value={department}
            onChange={(e) => handleDepartmentChange(e.target.value)}
            className="w-full rounded-xl border border-midnight-950/20 bg-white px-3.5 py-3 text-base font-medium text-midnight-950 focus:border-gold-500 focus:outline-none focus:ring-2 focus:ring-gold-400/30"
          >
            {departments.map((dept) => (
              <option key={dept} value={dept}>
                {dept}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="benin-commune"
            className="mb-1.5 block text-sm font-semibold text-midnight-950"
          >
            Ville / Commune
          </label>
          <select
            id="benin-commune"
            value={commune}
            onChange={(e) => handleCommuneChange(e.target.value)}
            className="w-full rounded-xl border border-midnight-950/20 bg-white px-3.5 py-3 text-base font-medium text-midnight-950 focus:border-gold-500 focus:outline-none focus:ring-2 focus:ring-gold-400/30"
          >
            {communesForDept.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Si Retrait en gare : choix de la gare */}
      {isStationMode && stations.length > 0 && (
        <div>
          <label
            htmlFor="benin-station"
            className="mb-1.5 block text-sm font-semibold text-midnight-950"
          >
            Gare de retrait ({commune})
          </label>
          <select
            id="benin-station"
            value={destinationStationId}
            onChange={(e) => setDestinationStationId(e.target.value)}
            className="w-full rounded-xl border border-midnight-950/20 bg-white px-3.5 py-3 text-base font-medium text-midnight-950 focus:border-gold-500 focus:outline-none focus:ring-2 focus:ring-gold-400/30"
          >
            {stations.map((st) => (
              <option key={st.id} value={st.id}>
                {st.name} ({st.carrierCompany}) — {st.landmark}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Quartier & Repère précis */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div>
          <label
            htmlFor="benin-quartier"
            className="mb-1.5 block text-sm font-semibold text-midnight-950"
          >
            Quartier
          </label>
          <input
            id="benin-quartier"
            type="text"
            list="benin-quartiers-list"
            value={quartier}
            onChange={(e) => setQuartier(e.target.value)}
            placeholder="Ex: Haie Vive, Zogbadjè…"
            className="w-full rounded-xl border border-midnight-950/20 bg-white px-3.5 py-3 text-base text-midnight-950 placeholder:text-midnight-950/45 focus:border-gold-500 focus:outline-none focus:ring-2 focus:ring-gold-400/30"
          />
          <datalist id="benin-quartiers-list">
            {currentCommuneMeta.quartiers.map((q) => (
              <option key={q} value={q} />
            ))}
          </datalist>
        </div>

        <div>
          <label
            htmlFor="benin-landmark"
            className="mb-1.5 block text-sm font-semibold text-midnight-950"
          >
            Repère précis (Pharmacie, carrefour…)
          </label>
          <input
            id="benin-landmark"
            type="text"
            value={streetOrLandmark}
            onChange={(e) => setStreetOrLandmark(e.target.value)}
            placeholder="Ex: Près de la pharmacie, portail noir"
            className="w-full rounded-xl border border-midnight-950/20 bg-white px-3.5 py-3 text-base text-midnight-950 placeholder:text-midnight-950/45 focus:border-gold-500 focus:outline-none focus:ring-2 focus:ring-gold-400/30"
          />
        </div>
      </div>

      {/* Bouton GPS facultatif, simple et lisible */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <button
          type="button"
          onClick={handleCaptureGps}
          disabled={gpsLoading}
          className="inline-flex items-center gap-2 rounded-xl border border-midnight-950/20 bg-white px-3.5 py-2 text-sm font-semibold text-midnight-950 hover:border-gold-500 transition cursor-pointer"
        >
          {gpsLoading
            ? "Localisation en cours…"
            : gpsCoords
              ? `✓ Position GPS enregistrée (±${gpsCoords.accuracyMeters}m)`
              : "📍 Ajouter ma position GPS (facultatif)"}
        </button>
        {gpsError && (
          <p className="text-xs font-medium text-amber-700">{gpsError}</p>
        )}
      </div>
    </div>
  );
}

export default BeninAddressForm;
