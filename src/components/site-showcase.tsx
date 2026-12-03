import Image from "next/image";
import { ArrowIcon } from "@/components/brand-button";
import { Breadcrumb } from "@/components/breadcrumb";
import type { Site, Study } from "@/lib/content";
import { cn } from "cn";

function host(url: string) {
  return new URL(url).host;
}

/** A screenshot in a minimal browser window, so a website reads as a website. */
function BrowserFrame({
  src,
  alt,
  url,
  tone = "light",
  size = "large",
  priority = false,
  sizes,
}: {
  src: string;
  alt: string;
  url: string;
  tone?: "light" | "dark";
  size?: "large" | "small";
  priority?: boolean;
  sizes: string;
}) {
  const dark = tone === "dark";
  return (
    <div
      className={cn(
        "overflow-hidden border shadow-[0_30px_60px_-30px_rgba(16,16,18,0.45)]",
        size === "large" ? "rounded-[14px]" : "rounded-[10px]",
        dark ? "border-paper/15 bg-[#1b1b1f]" : "border-ink/10 bg-[#e9e7e0]"
      )}
    >
      <div className={cn("flex items-center gap-3 px-3", size === "large" ? "h-9" : "h-6")}>
        <span className="flex shrink-0 gap-1.5" aria-hidden>
          {["bg-[#ff5f57]", "bg-[#febc2e]", "bg-[#28c840]"].map((color) => (
            <span key={color} className={cn("rounded-full", color, size === "large" ? "size-2.5" : "size-1.5")} />
          ))}
        </span>
        {size === "large" ? (
          <span
            className={cn(
              "mx-auto max-w-[70%] truncate rounded-full px-4 py-1 font-mono text-[0.7rem] tracking-[0.02em]",
              dark ? "bg-paper/10 text-paper/70" : "bg-paper text-ink/60"
            )}
          >
            {host(url)}
          </span>
        ) : null}
      </div>
      <div className="relative aspect-[16/10] bg-ink">
        <Image src={src} alt={alt} fill sizes={sizes} priority={priority} className="object-cover object-top" />
      </div>
    </div>
  );
}

function SiteSection({ site, index }: { site: Site; index: number }) {
  const [lead, ...rest] = site.shots;
  const id = site.name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  return (
    <section id={id} className={cn("scroll-mt-24 text-ink", index % 2 === 0 ? "bg-paper" : "bg-mist/60")}>
      <div className="shell grid gap-x-[var(--grid-gutter)] gap-y-10 py-20 md:py-28 lg:grid-cols-12">
        <div className="self-start lg:sticky lg:top-28 lg:col-span-4">
          <p className="eyebrow text-stone">
            0{index + 1} — {site.kind}
          </p>
          <h2 className="mt-4 text-[clamp(2.2rem,3.8vw,3.6rem)] leading-[0.95] font-bold tracking-[-0.035em]">{site.name}</h2>
          <p className="mt-5 max-w-md text-lg leading-relaxed text-ink/75">{site.line}</p>
          <ul className="mt-6 flex flex-wrap gap-2">
            {site.highlights.map((highlight) => (
              <li key={highlight} className="rounded-full border border-ink/15 px-3.5 py-1.5 text-sm font-medium">
                {highlight}
              </li>
            ))}
          </ul>
          <a
            href={site.url}
            target="_blank"
            rel="noopener noreferrer"
            data-cursor="Visit"
            className="mt-8 inline-flex h-12 items-center gap-2 rounded-full bg-ink px-6 text-sm font-semibold text-paper transition-colors hover:bg-cobalt"
          >
            <span className="size-2 rounded-full bg-lime" aria-hidden />
            Visit live site
            <ArrowIcon className="size-4 -rotate-45" />
          </a>
        </div>

        <div className="lg:col-span-8">
          {lead ? (
            <BrowserFrame src={lead.src} alt={lead.alt} url={site.url} sizes="(min-width: 1024px) 62vw, 100vw" />
          ) : null}
          <ul className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
            {rest.map((shot) => (
              <li key={shot.src}>
                <BrowserFrame
                  src={shot.src}
                  alt={shot.alt}
                  url={site.url}
                  size="small"
                  sizes="(min-width: 1024px) 20vw, (min-width: 640px) 33vw, 100vw"
                />
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

/**
 * The page for a study made of live websites: a short intro with every site
 * side by side, then one calm section per site. Little text, big frames.
 */
export function SiteShowcase({ study }: { study: Study }) {
  const sites = study.sites ?? [];
  return (
    <>
      <section data-form="3" className="bg-ink text-paper">
        <div className="shell pt-32 pb-16 md:pt-40 md:pb-24">
          <Breadcrumb
            items={[
              { href: "/", label: "Home" },
              { href: "/work", label: "Work" },
              { label: study.genre },
            ]}
          />
          <div className="mt-10 grid gap-x-[var(--grid-gutter)] gap-y-6 lg:grid-cols-12 lg:items-end">
            <div className="lg:col-span-7">
              <p className="eyebrow text-lime">
                {study.genre} · {study.year}
              </p>
              <h1 className="mt-4 text-[clamp(2.8rem,6vw,6.2rem)] leading-[0.92] font-bold tracking-[-0.04em]">
                {study.headline}
              </h1>
            </div>
            <p className="max-w-md text-lg leading-relaxed text-paper/75 lg:col-span-5">{study.summary}</p>
          </div>

          <ul className="mt-14 grid gap-6 md:grid-cols-2">
            {sites.map((site, index) => (
              <li key={site.name}>
                <a href={`#${site.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`} className="group/site block">
                  <div className="transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover/site:-translate-y-1.5">
                    <BrowserFrame
                      src={site.shots[0].src}
                      alt={site.shots[0].alt}
                      url={site.url}
                      tone="dark"
                      priority={index < 2}
                      sizes="(min-width: 768px) 45vw, 100vw"
                    />
                  </div>
                  <div className="mt-5 flex items-baseline justify-between gap-4">
                    <span className="text-xl font-semibold tracking-[-0.02em]">{site.name}</span>
                    <span className="eyebrow text-paper/60">{site.kind}</span>
                  </div>
                </a>
              </li>
            ))}
          </ul>
        </div>
      </section>
      {sites.map((site, index) => (
        <SiteSection key={site.name} site={site} index={index} />
      ))}
    </>
  );
}
