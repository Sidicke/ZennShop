// Persiste uniquement un identifiant aléatoire, jamais les coordonnées de paiement.
export function getWithdrawalAttemptKey(boutiqueId: string): string {
  const storageKey = `zennshop:withdrawal-attempt:${boutiqueId}`;
  const existing = sessionStorage.getItem(storageKey);
  if (existing) return existing;
  const key = crypto.randomUUID();
  sessionStorage.setItem(storageKey, key);
  return key;
}

export function clearWithdrawalAttemptKey(boutiqueId: string): void {
  sessionStorage.removeItem(`zennshop:withdrawal-attempt:${boutiqueId}`);
}
