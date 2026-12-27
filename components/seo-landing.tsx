import { Heading } from "@astryxdesign/core/Heading";
import { Link } from "@astryxdesign/core/Link";
import { Stack } from "@astryxdesign/core/Stack";
import { ConverterHero } from "@/components/converter-hero";
import { FaqList } from "@/components/faq-list";
import { JsonLd } from "@/components/json-ld";
import { breadcrumbSchema, type FaqItem } from "@/lib/seo";
import { CONVERSION_PAIRS } from "@/lib/seo-pairs";
import { SEO_PAGES } from "@/lib/seo-pages";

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
  faq: FaqItem[];
  children: React.ReactNode;
}) {
  return (
    <Stack className="min-h-screen bg-body">
      <JsonLd data={breadcrumbSchema(h1, `/${slug}`)} />
      <ConverterHero title={h1} description={sub} />
      <Stack>
        <Stack className="mx-auto w-full px-4 pt-12">
          {children}

          <Stack as="section" className="mx-auto w-full max-w-2xl pb-10">
            <Heading level={2} className="text-xl font-semibold">
              Common questions
            </Heading>
            <FaqList items={faq} />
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
