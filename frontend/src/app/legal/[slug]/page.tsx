import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Navbar from "@/components/sections/Navbar";
import Footer from "@/components/sections/Footer";
import { LegalDocumentView } from "@/components/legal/LegalDocumentView";
import { getLegalDocument, LEGAL_DOCUMENTS } from "@/lib/legal/documents";

export function generateStaticParams() {
  return LEGAL_DOCUMENTS.map((doc) => ({ slug: doc.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const doc = getLegalDocument(slug);
  if (!doc) {
    return { title: "Document juridique introuvable | ZennShop" };
  }
  return {
    title: `${doc.title} | ZennShop`,
    description: doc.summary,
  };
}

export default async function LegalDocumentPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const doc = getLegalDocument(slug);
  if (!doc) {
    notFound();
  }

  return (
    <>
      <Navbar />
      <LegalDocumentView doc={doc} />
      <Footer />
    </>
  );
}
