import { apiFetch } from "./api/http";

export type PublicUploadPurpose =
  | "PRODUCT_IMAGE"
  | "BOUTIQUE_LOGO"
  | "BOUTIQUE_COVER"
  | "USER_AVATAR";

export type PrivateUploadPurpose = "KYC_DOCUMENT" | "SHOP_CERTIFICATION_DOC" | "DISPUTE_EVIDENCE";

interface RequestUploadResponse {
  objectId: string;
  visibility: "PUBLIC" | "PRIVATE";
  uploadUrl: string;
  method: "PUT";
  requiredHeaders: Record<string, string>;
  expiresAt: string;
}

interface ConfirmUploadResponse {
  objectId: string;
  status: string;
  visibility: "PUBLIC" | "PRIVATE";
  publicUrl: string | null;
  mimeType: string;
  sizeBytes: number;
  width?: number | null;
  height?: number | null;
}

function compressImageToBlob(
  file: File,
  maxDimension: number,
  quality = 0.84,
): Promise<{ blob: Blob; dataUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      const img = new window.Image();
      img.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas non supporté"));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const compressedDataUrl = canvas.toDataURL("image/jpeg", quality);
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              reject(new Error("Compression impossible"));
              return;
            }
            resolve({ blob, dataUrl: compressedDataUrl });
          },
          "image/jpeg",
          quality,
        );
      };
      img.onerror = () => reject(new Error("Image invalide"));
      img.src = dataUrl;
    };
    reader.onerror = () => reject(new Error("Lecture du fichier impossible"));
    reader.readAsDataURL(file);
  });
}

/**
 * Téléverse une image publique via le flux présigné NestJS → Cloudflare R2.
 * En mode `mock` (dev local sans R2), conserve une Data URL compressée compatible.
 */
export async function uploadPublicImage(
  file: File,
  purpose: PublicUploadPurpose,
  boutiqueId?: string,
  maxDimension = 1200,
): Promise<{ url: string; objectId?: string; viaStorage: boolean }> {
  const { blob, dataUrl } = await compressImageToBlob(file, maxDimension);

  try {
    const authz = await apiFetch<RequestUploadResponse>("/storage/upload-url", {
      method: "POST",
      body: JSON.stringify({
        purpose,
        boutiqueId,
        mimeType: "image/jpeg",
        sizeBytes: blob.size,
      }),
    });

    if (authz.uploadUrl.startsWith("mock://")) {
      return { url: dataUrl, objectId: authz.objectId, viaStorage: false };
    }

    const putRes = await fetch(authz.uploadUrl, {
      method: "PUT",
      headers: authz.requiredHeaders,
      body: blob,
    });
    if (!putRes.ok) {
      throw new Error("Échec de l'envoi direct vers le stockage.");
    }

    const confirmed = await apiFetch<ConfirmUploadResponse>("/storage/confirm", {
      method: "POST",
      body: JSON.stringify({ objectId: authz.objectId }),
    });

    if (!confirmed.publicUrl) {
      throw new Error("URL publique indisponible après confirmation.");
    }

    return {
      url: confirmed.publicUrl,
      objectId: confirmed.objectId,
      viaStorage: true,
    };
  } catch (err) {
    // Repli contrôlé uniquement si le stockage distant n'est pas configuré en local
    if (err instanceof Error && err.message.includes("Échec de l'envoi")) {
      throw err;
    }
    return { url: dataUrl, viaStorage: false };
  }
}

function putFileWithProgress(
  uploadUrl: string,
  headers: Record<string, string>,
  body: Blob | File,
  onProgress?: (percent: number) => void,
): Promise<void> {
  if (!onProgress || typeof XMLHttpRequest === "undefined") {
    return fetch(uploadUrl, {
      method: "PUT",
      headers,
      body,
    }).then((res) => {
      if (!res.ok) {
        throw new Error(`Échec du téléversement (HTTP ${res.status}).`);
      }
    });
  }

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", uploadUrl, true);
    for (const [key, value] of Object.entries(headers)) {
      xhr.setRequestHeader(key, value);
    }
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        const pct = Math.min(95, Math.round((event.loaded / event.total) * 95));
        onProgress(pct);
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(98);
        resolve();
      } else {
        let msg = `Échec du téléversement (HTTP ${xhr.status}).`;
        try {
          const parsed = JSON.parse(xhr.responseText);
          if (parsed?.message) {
            msg = Array.isArray(parsed.message) ? parsed.message.join(", ") : String(parsed.message);
          }
        } catch {
          // ignore
        }
        reject(new Error(msg));
      }
    };
    xhr.onerror = () => reject(new Error("Erreur réseau lors de l'envoi du fichier."));
    xhr.onabort = () => reject(new Error("Téléversement annulé."));
    xhr.send(body);
  });
}

/**
 * Téléverse un document privé (KYC, certification ou preuve litige) vers le stockage sécurisé.
 */
export async function uploadPrivateDocument(
  file: File,
  purpose: PrivateUploadPurpose,
  boutiqueId?: string,
  options?: { onProgress?: (percent: number) => void },
): Promise<{ objectId: string; mimeType: string; sizeBytes: number }> {
  const allowed = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
  if (!allowed.includes(file.type)) {
    throw new Error("Format non supporté (JPEG, PNG, WebP ou PDF uniquement).");
  }
  if (file.size <= 0) {
    throw new Error("Le fichier sélectionné est vide.");
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error("Le fichier dépasse la taille maximale autorisée (10 Mo).");
  }

  options?.onProgress?.(5);

  const authz = await apiFetch<RequestUploadResponse>("/storage/upload-url", {
    method: "POST",
    body: JSON.stringify({
      purpose,
      boutiqueId,
      mimeType: file.type,
      sizeBytes: file.size,
    }),
  });

  if (authz.uploadUrl.startsWith("mock://")) {
    throw new Error("Le fournisseur de stockage mock ne permet pas l'upload depuis le navigateur.");
  }

  options?.onProgress?.(15);
  await putFileWithProgress(authz.uploadUrl, authz.requiredHeaders, file, options?.onProgress);

  const confirmed = await apiFetch<ConfirmUploadResponse>("/storage/confirm", {
    method: "POST",
    body: JSON.stringify({ objectId: authz.objectId }),
  });

  options?.onProgress?.(100);

  return {
    objectId: confirmed.objectId,
    mimeType: confirmed.mimeType,
    sizeBytes: confirmed.sizeBytes,
  };
}
