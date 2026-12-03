"use client";

import { useEffect } from "react";
import { installErrorReporter } from "@/lib/api/monitoring";

/**
 * Capture des erreurs du navigateur.
 *
 * Monte une seule fois, à la racine : toute erreur JavaScript ou promesse
 * rejetée remonte à l'API et devient visible dans l'écran « Santé » côté
 * administration. Sans ce composant, une erreur côté client n'existe que
 * dans la console du visiteur — donc personne ne la voit.
 */
export default function ErrorReporter() {
  useEffect(() => installErrorReporter(), []);
  return null;
}
