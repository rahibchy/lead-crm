import NextLink from "next/link";
import type { ComponentProps } from "react";

/**
 * Next.js <Link> without automatic prefetching. By default Next pre-loads every link in view;
 * on Cloudflare Workers each pre-load is a full server render (CPU + a request against the
 * free plan's limits), and a board with dozens of lead cards triggered hundreds of them.
 * Pages are fetched when clicked instead.
 */
export default function Link(props: ComponentProps<typeof NextLink>) {
  return <NextLink prefetch={false} {...props} />;
}
