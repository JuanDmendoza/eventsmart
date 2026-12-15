import InfoPage, { InfoSections } from "@/components/layout/InfoPage";
import { getPageDictionary } from "@/lib/i18n/page";
import { metadataFor } from "@/lib/i18n/metadata";

export const generateMetadata = metadataFor("/terminos", (t) => t.meta.terms);

// Texto de ejemplo (en lib/i18n/dictionaries): debe ser revisado por un abogado antes de publicarse.
export default async function TerminosPage() {
  const { t } = await getPageDictionary();
  const page = t.info.terms;
  return (
    <InfoPage title={page.title} accent={page.accent} intro={page.intro} updated={t.info.updated(t.info.updatedOn)}>
      <InfoSections sections={page.sections} />
    </InfoPage>
  );
}
