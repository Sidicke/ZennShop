import { buildOrganizationJsonLd, buildWebSiteJsonLd } from "@/lib/seo/jsonld";
import { JsonLdScript } from "./JsonLdScript";

export default function StructuredData() {
  return (
    <JsonLdScript
      data={[buildOrganizationJsonLd(), buildWebSiteJsonLd()]}
    />
  );
}
