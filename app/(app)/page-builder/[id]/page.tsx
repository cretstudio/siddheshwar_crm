"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  ExternalLink,
  ImageIcon,
  Loader2,
  Pencil,
  Video as VideoIcon,
} from "lucide-react";
import { API_ROUTES } from "@/lib/api-routes";
import { useApi } from "@/hooks/use-api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type Collection = {
  id?: string;
  name?: string;
  collectionId?: string;
  collectionName?: string;
  slug?: string;
  status?: string;
};
type Product = {
  id?: string;
  productId?: string;
  name?: string;
  productName?: string;
  title?: string;
};
type CmsItem = {
  id?: string;
  title?: string;
  description?: string;
  heading?: string;
  subHeading?: string;
  buttonText?: string;
  imageUrl?: string | null;
  mobileImageUrl?: string | null;
  altText?: string;
  ctaLink?: string;
  imageMediaId?: string | null;
  displayOrder?: number;
  status?: boolean;
  collections?: Collection[];
  collectionIds?: string[];
  products?: Product[];
  productIds?: string[];
};
type CmsSection = {
  id?: string;
  type?: string;
  title?: string;
  status?: boolean;
  displayOrder?: number;
  items?: CmsItem[];
};
type CmsPage = {
  id?: string;
  name?: string;
  isPublished?: boolean;
  createdAt?: string;
  updatedAt?: string;
  sections?: CmsSection[];
};

const sectionTypes = [
  "HERO",
  "BESTSELLER",
  "CATEGORY",
  "BENTO",
  "COLLECTION",
  "COLLECTION_GRID",
  "INSTAGRAM",
  "CTA",
];
const sectionOrder = (type?: string) => {
  const index = sectionTypes.indexOf(type || "");
  return index === -1 ? Number.MAX_SAFE_INTEGER : index;
};
const productNames = (item: CmsItem) =>
  (item.products || [])
    .map(
      (product) =>
        product.name ||
        product.productName ||
        product.title ||
        product.productId ||
        product.id,
    )
    .filter(Boolean) as string[];

export default function CmsPageDetails() {
  const params = useParams<{ id: string }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const { data, loading, error, refetch } = useApi<
    CmsPage | { page?: CmsPage; data?: CmsPage }
  >(`${API_ROUTES.cms.base}/pages/${encodeURIComponent(id)}`);
  const response = data as { page?: CmsPage; data?: CmsPage } | null;
  const page = data
    ? response?.page || response?.data || (data as CmsPage)
    : null;

  if (loading)
    return (
      <div className="flex min-h-[420px] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  if (error || !page)
    return (
      <Card className="mx-auto mt-12 max-w-md">
        <CardContent className="p-8 text-center">
          <h2 className="text-lg font-semibold">Unable to load CMS page</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {error || "CMS page not found."}
          </p>
          <Button className="mt-4" onClick={refetch}>
            Retry
          </Button>
        </CardContent>
      </Card>
    );

  const sections = [...(page.sections || [])].sort(
    (a, b) =>
      sectionOrder(a.type) - sectionOrder(b.type) ||
      (a.displayOrder ?? 0) - (b.displayOrder ?? 0),
  );
  return (
    <div className="space-y-6 pb-12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button size="icon" variant="outline" asChild>
            <Link
              href="/page-builder"
              aria-label="Back to Homepage Builder"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-3xl font-bold tracking-tight">
                {page.name || "CMS Page"}
              </h1>
              <Badge variant={page.isPublished ? "default" : "secondary"}>
                {page.isPublished ? "Published" : "Draft"}
              </Badge>
            </div>
          </div>
        </div>
        <Button asChild>
          <Link href={`/page-builder?edit=${encodeURIComponent(id)}`}>
            <Pencil className="h-4 w-4" />
            Edit Page
          </Link>
        </Button>
      </div>

      <Card>
        <CardContent className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
          <Detail label="Page ID" value={page.id} />
          <Detail label="Sections" value={String(sections.length)} />
          <Detail label="Created" value={formatDate(page.createdAt)} />
          <Detail label="Updated" value={formatDate(page.updatedAt)} />
        </CardContent>
      </Card>

      {sections.length ? (
        sections.map((section, sectionIndex) => (
          <Card key={section.id || sectionIndex} className="overflow-hidden">
            <CardHeader className="border-b bg-muted/20">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle>
                    {section.title || `Section ${sectionIndex + 1}`}
                  </CardTitle>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {section.type?.replaceAll("_", " ") || "Section"} · Display
                    order {section.displayOrder ?? "-"}
                  </p>
                </div>
                <Badge
                  variant={section.status === false ? "secondary" : "default"}
                >
                  {section.status === false ? "Inactive" : "Active"}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-5 p-5">
              {section.items?.length ? (
                [...section.items]
                  .sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0))
                  .map((item, itemIndex) => (
                    <div
                      key={item.id || itemIndex}
                      className="rounded-xl border p-4"
                    >
                      <div className="mb-4 flex items-center justify-between">
                        <h3 className="font-semibold">
                          {item.title ||
                            item.heading ||
                            `Item ${itemIndex + 1}`}
                        </h3>
                        <Badge
                          variant={
                            item.status === false ? "secondary" : "outline"
                          }
                        >
                          {item.status === false ? "Inactive" : "Active"}
                        </Badge>
                      </div>
                      {section.type === "BESTSELLER" ||
                      section.type === "INSTAGRAM" ? (
                        <NameList
                          label="Products"
                          names={
                            productNames(item).length
                              ? productNames(item)
                              : item.productIds || []
                          }
                          empty="No products selected."
                        />
                      ) : (
                        <>
                          <div className="grid gap-5 lg:grid-cols-2">
                            <ImagePreview
                              label="Desktop image"
                              url={item.imageUrl}
                              alt={item.altText}
                            />
                            <ImagePreview
                              label="Mobile image"
                              url={item.mobileImageUrl}
                              alt={item.altText}
                            />
                          </div>
                          <div className="mt-5 grid gap-4 sm:grid-cols-2">
                            <Detail label="Heading" value={item.heading} />
                            <Detail
                              label="Subheading"
                              value={item.subHeading}
                            />
                            <Detail
                              label="Button text"
                              value={item.buttonText}
                            />
                            <Detail label="Alt text" value={item.altText} />
                            <Detail
                              label="Display order"
                              value={
                                item.displayOrder === undefined
                                  ? "-"
                                  : String(item.displayOrder)
                              }
                            />
                            <Detail
                              label="CTA link"
                              value={item.ctaLink}
                              link
                            />
                            <Detail
                              label="Description"
                              value={item.description}
                              wide
                            />
                          </div>
                        </>
                      )}
                      {item.collections?.length ||
                      item.collectionIds?.length ? (
                        <div className="mt-5">
                          <p className="mb-2 text-xs font-medium uppercase text-muted-foreground">
                            {section.type === "CATEGORY"
                              ? "Category collections"
                              : "Collections"}
                          </p>
                          <div className="flex flex-wrap gap-2">
                            {(item.collections?.length
                              ? item.collections.map(
                                  (collection) =>
                                    collection.collectionName ||
                                    collection.name ||
                                    collection.slug ||
                                    collection.collectionId ||
                                    collection.id,
                                )
                              : item.collectionIds || []
                            ).map((collection, collectionIndex) => (
                              <Badge
                                key={`${collection}-${collectionIndex}`}
                                variant="secondary"
                              >
                                {collection}
                              </Badge>
                            ))}
                          </div>
                        </div>
                      ) : null}
                      {section.type === "INSTAGRAM" && (
                        <div className="mt-4">
                          <p className="mb-2 text-xs font-medium uppercase text-muted-foreground">
                            Instagram video
                          </p>
                          <VideoPreview url={item.imageUrl} />
                          {item.ctaLink ? (
                            <p className="mt-2 break-all text-xs text-muted-foreground">
                              CTA link: {item.ctaLink}
                            </p>
                          ) : null}
                        </div>
                      )}
                    </div>
                  ))
              ) : (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  No items in this section.
                </p>
              )}
            </CardContent>
          </Card>
        ))
      ) : (
        <Card>
          <CardContent className="py-16 text-center text-muted-foreground">
            No sections have been added to this page.
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function VideoPreview({ url }: { url?: string | null }) {
  return (
    <div className="flex h-36 items-center justify-center overflow-hidden rounded-lg border bg-muted/30">
      {url ? (
        <video
          src={url}
          controls
          playsInline
          className="h-full max-w-full bg-black object-contain"
        />
      ) : (
        <div className="flex flex-col items-center gap-2 text-muted-foreground">
          <VideoIcon className="h-7 w-7" />
          <span className="text-sm">No video</span>
        </div>
      )}
    </div>
  );
}

function ImagePreview({
  label,
  url,
  alt,
}: {
  label: string;
  url?: string | null;
  alt?: string;
}) {
  return (
    <div>
      <p className="mb-2 text-xs font-medium uppercase text-muted-foreground">
        {label}
      </p>
      <div className="flex h-36 items-center justify-center overflow-hidden rounded-lg border bg-muted/30">
        {url ? (
          <img
            src={url}
            alt={alt || label}
            className="h-full max-w-full object-contain"
          />
        ) : (
          <div className="flex flex-col items-center gap-2 text-muted-foreground">
            <ImageIcon className="h-7 w-7" />
            <span className="text-sm">No image</span>
          </div>
        )}
      </div>
    </div>
  );
}

function NameList({
  label,
  names,
  empty,
}: {
  label: string;
  names: string[];
  empty: string;
}) {
  return (
    <div className="mt-4">
      <p className="mb-2 text-xs font-medium uppercase text-muted-foreground">
        {label}
      </p>
      {names.length ? (
        <div className="flex flex-wrap gap-2">
          {names.map((name, index) => (
            <Badge key={`${name}-${index}`} variant="secondary">
              {name}
            </Badge>
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">{empty}</p>
      )}
    </div>
  );
}

function Detail({
  label,
  value,
  wide = false,
  link = false,
}: {
  label: string;
  value?: string;
  wide?: boolean;
  link?: boolean;
}) {
  return (
    <div className={wide ? "sm:col-span-2" : ""}>
      <p className="text-xs font-medium uppercase text-muted-foreground">
        {label}
      </p>
      {link && value ? (
        <a
          href={value}
          target="_blank"
          rel="noreferrer"
          className="mt-1 inline-flex items-center gap-1 break-all text-sm font-medium text-primary hover:underline"
        >
          {value}
          <ExternalLink className="h-3.5 w-3.5 shrink-0" />
        </a>
      ) : (
        <p className="mt-1 whitespace-pre-wrap break-words text-sm font-medium">
          {value || "-"}
        </p>
      )}
    </div>
  );
}

function formatDate(value?: string) {
  return value ? new Date(value).toLocaleString("en-IN") : "-";
}
