import { BadRequestException } from '@nestjs/common';

type SellerPlan = { plan: string; subscription: { status: string; currentPeriodEnd: Date | null; plan: { slug: string } } | null };

/** Applique les taux publiés Starter et Business. Les offres négociées restent bloquées. */
export function resolveCommission(plans: SellerPlan[], now = new Date()) {
  if (!plans.length || plans.some(p => !['starter', 'business', 'enterprise', 'pro'].includes(p.plan))) {
    throw new BadRequestException('Formule vendeur inconnue : vérification manuelle requise.');
  }
  if (plans.some(p => p.plan === 'enterprise' || p.plan === 'pro')) {
    throw new BadRequestException('Commission de formule non vérifiable : contrôle manuel requis.');
  }
  if (plans.some(p => p.plan === 'business')) {
    const valid = plans.some(p => p.plan === 'business' && p.subscription?.status === 'ACTIVE'
      && p.subscription.plan.slug === 'business' && p.subscription.currentPeriodEnd && p.subscription.currentPeriodEnd > now);
    if (!valid) throw new BadRequestException('Abonnement Business non vérifiable ou expiré.');
    return { plan: 'business', rate: 2 };
  }
  return { plan: 'starter', rate: 5 };
}
