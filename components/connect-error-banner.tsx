"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Banner } from "@astryxdesign/core/Banner";
import { Stack } from "@astryxdesign/core/Stack";
import { describeConnectError } from "@/lib/connect-errors";

/** Explains a failed service sign-in after its callback redirects back here. */
export function ConnectErrorBanner() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const code = searchParams.get("error");
  const error = describeConnectError(code);
  if (!error) return null;

  const dismiss = () => {
    const remaining = new URLSearchParams(searchParams);
    remaining.delete("error");
    const query = remaining.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };

  return (
    <Stack className="bg-body py-4">
      <Stack className="mx-auto w-full max-w-6xl px-4 sm:px-6">
        <Banner
          key={code}
          status="error"
          title={error.title}
          description={error.description}
          isDismissable
          onDismiss={dismiss}
        />
      </Stack>
    </Stack>
  );
}
