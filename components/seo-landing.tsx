import { Heading } from "@astryxdesign/core/Heading";
import { Link } from "@astryxdesign/core/Link";
import { Stack } from "@astryxdesign/core/Stack";
import { ConverterHero } from "@/components/converter-hero";
import { CONVERSION_PAIRS } from "@/lib/seo-pairs";
import { SEO_PAGES } from "@/lib/seo-pages";

export interface SeoFaqItem {
  question: string;
  answer: string;
}

/**
 * Shared frame for the standalone SEO landing pages (/playlist-converter,
 * /songlink-alternative, ...). Same visual language as the pair pages.
 */
export function SeoLanding({
  slug,
  h1,
  sub,
  faq,
  children,
}: {
  slug: string;
  h1: string;
  sub: string;
  faq: SeoFaqItem[];
  children: React.ReactNode;
}) {
  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faq.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: { "@type": "Answer", text: item.answer },
    })),
  };

  return (
    <Stack className="min-h-screen bg-body">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />
      <ConverterHero title={h1} description={sub} />
      <Stack>
        <Stack className="mx-auto w-full px-4 pt-12">
          {children}

          <Stack as="section" className="mx-auto w-full max-w-2xl pb-10">
            <Heading level={2} className="text-xl font-semibold">
              Common questions
            </Heading>
            <dl className="mt-2 space-y-4">
              {faq.map((item) => (
                <Stack key={item.question}>
                  <dt className="text-sm font-semibold">{item.question}</dt>
                  <dd className="mt-1 text-sm leading-relaxed text-secondary">
                    {item.answer}
                  </dd>
                </Stack>
              ))}
            </dl>
          </Stack>

          <Stack as="section" className="mx-auto w-full max-w-2xl pb-16">
            <Heading level={2} className="text-xl font-semibold">
              Every direction
            </Heading>
            <Stack as="ul" direction="horizontal" wrap="wrap" className="mt-2 gap-x-4 gap-y-1.5">
              {CONVERSION_PAIRS.map((pair) => (
                <Stack as="li" key={pair.slug}>
                  <Link
                    href={`/${pair.slug}`}
                    className="text-xs text-secondary transition-colors hover:text-primary hover:underline"
                  >
                    {pair.from.name} to {pair.to.name}
                  </Link>
                </Stack>
              ))}
              {SEO_PAGES.filter((page) => page.slug !== slug).map((page) => (
                <Stack as="li" key={page.slug}>
                  <Link
                    href={`/${page.slug}`}
                    className="text-xs text-secondary transition-colors hover:text-primary hover:underline"
                  >
                    {page.label}
                  </Link>
                </Stack>
              ))}
            </Stack>
          </Stack>
        </Stack>
      </Stack>
    </Stack>
  );
}

export function SeoSection({
  heading,
  children,
}: {
  heading: string;
  children: React.ReactNode;
}) {
  return (
    <Stack as="section" className="mx-auto w-full max-w-2xl pb-10">
      <Heading level={2} className="text-xl font-semibold">
        {heading}
      </Heading>
      <Stack className="mt-2 space-y-3 text-sm leading-relaxed text-secondary">
        {children}
      </Stack>
    </Stack>
  );
}
