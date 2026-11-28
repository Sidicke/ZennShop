import { SettingsSection } from "@/components/dashboard/settings/SettingsSection";
import { LegalAcceptancesPanel } from "@/components/legal/LegalAcceptancesPanel";

export default function ParametresProfilPage() {
  return (
    <div className="flex flex-col gap-6">
      <SettingsSection section="profil" />
      <LegalAcceptancesPanel
        title="Conditions vendeur & documents juridiques acceptés"
        subtitle="Historique horodaté et versionné de vos acceptations (CGU, Contrat vendeur, Charte produits, Politique KYC et Confidentialité)."
      />
    </div>
  );
}
