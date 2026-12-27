import { Stack } from "@astryxdesign/core/Stack";
import { JsonLd } from "@/components/json-ld";
import { faqSchema, type FaqItem } from "@/lib/seo";

/** Questions and answers, with the matching FAQPage structured data. */
export function FaqList({ items }: { items: FaqItem[] }) {
  return (
    <>
      <JsonLd data={faqSchema(items)} />
      <dl className="mt-2 space-y-4">
        {items.map((item) => (
          <Stack key={item.question}>
            <dt className="text-sm font-semibold">{item.question}</dt>
            <dd className="mt-1 text-sm leading-relaxed text-secondary">{item.answer}</dd>
          </Stack>
        ))}
      </dl>
    </>
  );
}
