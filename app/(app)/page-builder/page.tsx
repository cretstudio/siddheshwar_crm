"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  GripVertical,
  ImagePlus,
  Loader2,
  MoreHorizontal,
  PanelsTopLeft,
  Pencil,
  Plus,
  Search,
  Settings,
  Trash2,
  Video as VideoIcon,
  X,
} from "lucide-react";
import { apiFetch, apiFetchDeduped } from "@/lib/api-client";
import { API_ROUTES } from "@/lib/api-routes";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/use-toast";
import { uploadMediaFile } from "@/lib/media-upload";
import { fetchAllPages } from "@/lib/fetch-all-pages";
import { formatDisplayDate } from "@/lib/date";

type SectionType =
  | "HERO"
  | "BENTO"
  | "CTA"
  | "COLLECTION"
  | "COLLECTION_GRID"
  | "BESTSELLER"
  | "CATEGORY"
  | "INSTAGRAM";

type CmsItem = {
  id?: string;
  title: string;
  description: string;
  heading: string;
  subHeading: string;
  buttonText: string;
  imageUrl: string;
  mobileImageUrl: string;
  imageMediaId: string | null;
  mobileImageMediaId: string | null;
  altText: string;
  ctaLink: string;
  collectionIds: string[];
  productIds: string[];
  displayOrder: number | "";
  status: boolean;
};

type CmsSection = {
  id?: string;
  type: SectionType;
  title: string;
  status: boolean;
  displayOrder: number | "";
  items: CmsItem[];
  expanded?: boolean;
};

type CmsPage = {
  id: string;
  name: string;
  metaTitle?: string;
  metaDescription?: string;
  isPublished: boolean;
  createdAt?: string;
  updatedAt?: string;
  sections?: CmsSection[];
};

type CmsForm = {
  name: string;
  metaTitle: string;
  metaDescription: string;
  isPublished: boolean;
  sections: CmsSection[];
};
type CollectionOption = { id: string; name: string };
type ProductOption = {
  id: string;
  name: string;
  sku?: string;
  barcode?: string;
  variantName?: string | null;
};

const emptyItem = (): CmsItem => ({
  title: "",
  description: "",
  heading: "",
  subHeading: "",
  buttonText: "",
  imageUrl: "",
  mobileImageUrl: "",
  imageMediaId: "",
  mobileImageMediaId: "",
  altText: "",
  ctaLink: "",
  collectionIds: [],
  productIds: [],
  displayOrder: "",
  status: true,
});
const emptySection = (): CmsSection => ({
  type: "HERO",
  title: "",
  status: true,
  displayOrder: "",
  items: [emptyItem()],
  expanded: true,
});
// Homepage sections have a deliberate storefront sequence. Keep this shared
// list as the source of truth for add, edit, and saved display order.
const sectionTypes: SectionType[] = [
  "HERO",
  "BESTSELLER",
  "CATEGORY",
  "BENTO",
  "COLLECTION",
  "COLLECTION_GRID",
  "INSTAGRAM",
  "CTA",
];
const sectionOrder = (type: SectionType) => sectionTypes.indexOf(type);
const orderSections = (sections: CmsSection[]) =>
  [...sections].sort((left, right) => {
    const orderDifference = sectionOrder(left.type) - sectionOrder(right.type);
    return (
      orderDifference ||
      Number(left.displayOrder || 0) - Number(right.displayOrder || 0)
    );
  });
const emptyForm = (): CmsForm => ({
  name: "",
  metaTitle: "",
  metaDescription: "",
  isPublished: false,
  sections: [],
});
const messageOf = (data: any, fallback: string) =>
  data?.message || data?.error || fallback;
const optionalString = (key: string, value?: string | null) =>
  value?.trim() ? { [key]: value } : {};
const optionalIds = (key: string, ids: string[]) =>
  ids.length ? { [key]: ids } : {};
const cap = (value: string) =>
  value.replace(/[A-Za-z]/, (letter) => letter.toUpperCase());
const sectionTypeLabel = (type: SectionType) =>
  `${type
    .toLowerCase()
    .split("_")
    .map((word) => cap(word))
    .join(" ")} Section`;
const isSingleItemSection = (type: SectionType) =>
  type === "CTA" ||
  type === "COLLECTION" ||
  type === "COLLECTION_GRID" ||
  type === "BESTSELLER" ||
  type === "CATEGORY";
const createSection = (type: SectionType): CmsSection => ({
  ...emptySection(),
  type,
  title: sectionTypeLabel(type),
});

export default function CmsPagesPage() {
  const pathname = usePathname();
  const [pages, setPages] = useState<CmsPage[]>([]);
  const [search, setSearch] = useState("");
  const [published, setPublished] = useState("all");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [hasSavedEditorChange, setHasSavedEditorChange] = useState(false);
  const [pageSettingsOpen, setPageSettingsOpen] = useState(false);
  const [sectionEditorOpen, setSectionEditorOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [editing, setEditing] = useState<CmsPage | null>(null);
  const [selected, setSelected] = useState<CmsPage | null>(null);
  const [form, setForm] = useState<CmsForm>(emptyForm());
  const [selectedSectionIndex, setSelectedSectionIndex] = useState<
    number | null
  >(null);
  const [selectedBlockIndex, setSelectedBlockIndex] = useState<number | null>(
    null,
  );
  const [draggedSectionIndex, setDraggedSectionIndex] = useState<number | null>(
    null,
  );
  const [draggedBlock, setDraggedBlock] = useState<{
    sectionIndex: number;
    itemIndex: number;
  } | null>(null);
  // Tracks every in-flight media upload (section:item:slot) so save actions can
  // stay disabled until the resulting media id is known.
  const [uploadingMediaKeys, setUploadingMediaKeys] = useState<string[]>([]);
  const uploadingMedia = uploadingMediaKeys.length;
  const [collectionOptions, setCollectionOptions] = useState<
    CollectionOption[]
  >([]);
  const [collectionsLoading, setCollectionsLoading] = useState(true);
  const [productOptions, setProductOptions] = useState<ProductOption[]>([]);
  const [productsLoading, setProductsLoading] = useState(true);
  const [productsError, setProductsError] = useState<string | null>(null);
  const [productSearch, setProductSearch] = useState("");
  const editQueryHandledRef = useRef(false);
  const { toast } = useToast();

  const loadPages = useCallback(async () => {
    setLoading(true);
    try {
      const query = new URLSearchParams();
      if (search.trim()) query.set("search", search.trim());
      if (published !== "all")
        query.set("isPublished", String(published === "published"));
      const response = await apiFetchDeduped(
        `${API_ROUTES.cms.base}/pages${query.size ? `?${query}` : ""}`,
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(messageOf(data, "Failed to load CMS pages"));
      setPages(Array.isArray(data.pages) ? data.pages : []);
    } catch (error) {
      toast({
        title: "Unable to load CMS pages",
        description:
          error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  }, [published, search, toast]);

  useEffect(() => {
    // The edit route loads its complete page using GET /v1/cms/pages/{pageId}.
    // Do not also request the page list behind the editor.
    if (pathname !== "/page-builder" || window.location.search)
      return;
    const timer = window.setTimeout(() => void loadPages(), 300);
    return () => window.clearTimeout(timer);
  }, [loadPages, pathname]);

  useEffect(() => {
    if (pathname !== "/page-builder" || window.location.search)
      return;
    setEditorOpen(false);
    setEditing(null);
    setSelectedSectionIndex(null);
    setSelectedBlockIndex(null);
    setSectionEditorOpen(false);
    setPageSettingsOpen(false);
  }, [pathname]);

  useEffect(() => {
    let active = true;
    const loadCollections = async () => {
      setCollectionsLoading(true);
      try {
        const allCollections = await fetchAllPages<CollectionOption>(async (page) => {
          const query = new URLSearchParams({
            page: String(page),
            limit: "100",
            sortBy: "a_to_z",
            status: "active",
          });
          const response = await apiFetchDeduped(
            `${API_ROUTES.collections.base}/list?${query}`,
          );
          const data = await response.json().catch(() => ({}));
          if (!response.ok)
            throw new Error(messageOf(data, "Failed to load collections"));

          return {
            items: (Array.isArray(data.collections) ? data.collections : [])
              .filter((collection: { id?: string }) => Boolean(collection.id))
              .map((collection: { id: string; name?: string }) => ({
                id: collection.id,
                name: collection.name || "Unnamed collection",
              })),
            pages: Math.max(1, Number(data.pagination?.totalPages ?? data.pages) || 1),
          };
        });
        if (active)
          setCollectionOptions(
            Array.from(new Map(allCollections.map((collection) => [collection.id, collection])).values()),
          );
      } catch (error) {
        if (active)
          toast({
            title: "Unable to load collections",
            description:
              error instanceof Error ? error.message : "Please try again.",
            variant: "destructive",
          });
      } finally {
        if (active) setCollectionsLoading(false);
      }
    };
    void loadCollections();
    return () => {
      active = false;
    };
  }, [toast]);

  useEffect(() => {
    let active = true;
    const loadProducts = async () => {
      setProductsLoading(true);
      setProductsError(null);
      try {
        const response = await apiFetchDeduped(
          `${API_ROUTES.products.base}/list`,
        );
        const data = await response.json().catch(() => ({}));
        if (!response.ok)
          throw new Error(messageOf(data, "Failed to load products"));
        if (active)
          setProductOptions(
            (Array.isArray(data)
              ? data
              : Array.isArray(data.products)
                ? data.products
                : Array.isArray(data.data)
                  ? data.data
                  : []
            )
              .map((product: any) => ({
                id: product.id || product.productId || product._id,
                name:
                  product.name ||
                  product.productName ||
                  product.title ||
                  "Unnamed product",
                sku: product.sku || "",
                barcode: product.barcode || "",
                variantName:
                  product.variantName ??
                  (Array.isArray(product.variants)
                    ? product.variants
                        .map((variant: { name?: string; value?: string }) =>
                          variant.value
                            ? `${variant.name || "Variant"}: ${variant.value}`
                            : variant.name,
                        )
                        .filter(Boolean)
                        .join(", ") || null
                    : null),
              }))
              .filter((product: ProductOption) => Boolean(product.id)),
          );
      } catch (error) {
        if (active)
          setProductsError(
            error instanceof Error ? error.message : "Failed to load products",
          );
        if (active)
          toast({
            title: "Unable to load products",
            description:
              error instanceof Error ? error.message : "Please try again.",
            variant: "destructive",
          });
      } finally {
        if (active) setProductsLoading(false);
      }
    };
    void loadProducts();
    return () => {
      active = false;
    };
  }, [toast]);

  const openCreate = () => {
    window.history.pushState({}, "", "/page-builder/add");
    setEditing(null);
    setForm(emptyForm());
    setSelectedSectionIndex(null);
    setSelectedBlockIndex(null);
    setSectionEditorOpen(false);
    setPageSettingsOpen(false);
    setHasSavedEditorChange(false);
    setEditorOpen(true);
  };

  const openEdit = async (page: CmsPage) => {
    if (window.location.pathname !== `/page-builder/${page.id}/edit`)
      window.history.pushState(
        {},
        "",
        `/page-builder/${page.id}/edit`,
      );
    setSaving(true);
    try {
      const response = await apiFetchDeduped(
        `${API_ROUTES.cms.base}/pages/${encodeURIComponent(page.id)}`,
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(messageOf(data, "Failed to load CMS page"));
      const detail: CmsPage = data.page || page;
      setEditing(detail);
      const loadedSections = orderSections(detail.sections || []).map(
        (section: any) => ({
          ...section,
          expanded: false,
          items: [...(section.items || [])]
            .sort(
              (a: CmsItem, b: CmsItem) =>
                Number(a.displayOrder || 0) - Number(b.displayOrder || 0),
            )
            .map((item: any) => ({
              ...emptyItem(),
              ...item,
              collectionIds: (Array.isArray(item.collectionIds)
                ? item.collectionIds
                : Array.isArray(item.collections)
                  ? item.collections
                      .map(
                        (collection: { collectionId?: string; id?: string }) =>
                          collection.collectionId || collection.id || "",
                      )
                      .filter(Boolean)
                  : []
              ).slice(
                0,
                section.type === "COLLECTION" || section.type === "BENTO"
                  ? 1
                  : undefined,
              ),
              productIds: Array.isArray(item.productIds)
                ? item.productIds
                : Array.isArray(item.products)
                  ? item.products.map(
                      (product: { id: string; _id?: string }) =>
                        product.id || product._id,
                    )
                  : [],
            })),
        }),
      );
      setForm({
        name: detail.name || "",
        metaTitle: detail.metaTitle || "",
        metaDescription: detail.metaDescription || "",
        isPublished: Boolean(detail.isPublished),
        sections: loadedSections,
      });
      setSelectedSectionIndex(loadedSections.length ? 0 : null);
      setSelectedBlockIndex(null);
      setSectionEditorOpen(false);
      setPageSettingsOpen(false);
      setHasSavedEditorChange(false);
      setEditorOpen(true);
    } catch (error) {
      toast({
        title: "Unable to open page",
        description:
          error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const updateSection = (index: number, patch: Partial<CmsSection>) =>
    setForm((current) => ({
      ...current,
      sections: current.sections.map((section, sectionIndex) =>
        sectionIndex === index ? { ...section, ...patch } : section,
      ),
    }));
  const removeSectionLocally = (index: number) => {
    setForm((current) => ({
      ...current,
      sections: current.sections.filter(
        (_, sectionIndex) => sectionIndex !== index,
      ),
    }));
    setSelectedSectionIndex((current) => {
      if (current === null) return null;
      if (current === index) {
        setSectionEditorOpen(false);
        setSelectedBlockIndex(null);
        return null;
      }
      if (current > index) return current - 1;
      return current;
    });
  };
  const moveSection = (fromIndex: number, toIndex: number) => {
    if (fromIndex === toIndex) return;
    setForm((current) => {
      const sections = [...current.sections];
      const [movedSection] = sections.splice(fromIndex, 1);
      sections.splice(toIndex, 0, movedSection);
      return {
        ...current,
        sections: sections.map((section, index) => ({
          ...section,
          displayOrder: index,
        })),
      };
    });
    setSelectedSectionIndex((current) => {
      if (current === null) return null;
      if (current === fromIndex) return toIndex;
      if (fromIndex < current && current <= toIndex) return current - 1;
      if (toIndex <= current && current < fromIndex) return current + 1;
      return current;
    });
  };
  const updateItem = (
    sectionIndex: number,
    itemIndex: number,
    patch: Partial<CmsItem>,
  ) =>
    setForm((current) => ({
      ...current,
      sections: current.sections.map((section, currentSection) =>
        currentSection === sectionIndex
          ? {
              ...section,
              items: section.items.map((item, currentItem) =>
                currentItem === itemIndex ? { ...item, ...patch } : item,
              ),
            }
          : section,
      ),
    }));
  const removeItem = (sectionIndex: number, itemIndex: number) => {
    setForm((current) => ({
      ...current,
      sections: current.sections.map((section, currentSection) =>
        currentSection === sectionIndex
          ? {
              ...section,
              items: section.items.filter(
                (_, currentItem) => currentItem !== itemIndex,
              ),
            }
          : section,
      ),
    }));
    if (selectedSectionIndex === sectionIndex) {
      setSelectedBlockIndex((current) => {
        if (current === null) return null;
        if (current === itemIndex) return null;
        if (current > itemIndex) return current - 1;
        return current;
      });
    }
  };
  const addSection = async (type: SectionType) => {
    const sectionIndex = sectionOrder(type);
    const section = {
      ...createSection(type),
      displayOrder: sectionIndex,
    };
    if (!editing) {
      setForm((current) => ({
        ...current,
        sections: orderSections([...current.sections, section]),
      }));
      setSelectedSectionIndex(
        orderSections([...form.sections, section]).findIndex(
          (item) => item === section,
        ),
      );
      setSelectedBlockIndex(null);
      return;
    }
    setSaving(true);
    try {
      await sendCms(
        `${API_ROUTES.cms.base}/pages/${encodeURIComponent(editing.id)}/sections`,
        "POST",
        sectionPayload(section, sectionIndex, true),
      );
      toast({ title: "Section created" });
      await openEdit(editing);
      setHasSavedEditorChange(true);
    } catch (error) {
      toast({
        title: "Unable to add section",
        description:
          error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };
  const deleteItem = async (sectionIndex: number, itemIndex: number) => {
    const section = form.sections[sectionIndex];
    const item = section?.items[itemIndex];
    if (!section || !item) return;

    // Items that have not been saved yet exist only in the editor form.
    if (!editing || !item.id) {
      removeItem(sectionIndex, itemIndex);
      return;
    }

    setSaving(true);
    try {
      const response = await apiFetch(
        `${API_ROUTES.cms.base}/pages/section-items/${encodeURIComponent(item.id)}`,
        { method: "DELETE" },
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(messageOf(data, "Failed to delete block"));
      removeItem(sectionIndex, itemIndex);
      toast({ title: "Block deleted" });
      setHasSavedEditorChange(true);
    } catch (error) {
      toast({
        title: "Unable to delete block",
        description:
          error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };
  const deleteSection = async (index: number) => {
    const section = form.sections[index];
    if (!section) return;
    if (!editing || !section.id) {
      removeSectionLocally(index);
      return;
    }
    setSaving(true);
    try {
      const response = await apiFetch(
        `${API_ROUTES.cms.base}/pages/sections/${encodeURIComponent(section.id)}`,
        { method: "DELETE" },
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(messageOf(data, "Failed to delete section"));
      removeSectionLocally(index);
      toast({ title: "Section deleted" });
      setHasSavedEditorChange(true);
    } catch (error) {
      toast({
        title: "Unable to delete section",
        description:
          error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };
  const moveBlock = (
    sectionIndex: number,
    fromIndex: number,
    toIndex: number,
  ) => {
    if (fromIndex === toIndex) return;
    setForm((current) => ({
      ...current,
      sections: current.sections.map((section, currentSectionIndex) => {
        if (currentSectionIndex !== sectionIndex) return section;
        const items = [...section.items];
        const [movedItem] = items.splice(fromIndex, 1);
        items.splice(toIndex, 0, movedItem);
        return {
          ...section,
          items: items.map((item, index) => ({
            ...item,
            displayOrder: index,
          })),
        };
      }),
    }));
    setSelectedBlockIndex((current) => {
      if (selectedSectionIndex !== sectionIndex || current === null)
        return current;
      if (current === fromIndex) return toIndex;
      if (fromIndex < current && current <= toIndex) return current - 1;
      if (toIndex <= current && current < fromIndex) return current + 1;
      return current;
    });
  };

  const uploadItemImage = async (
    sectionIndex: number,
    itemIndex: number,
    target: "desktop" | "mobile",
    file?: File,
  ) => {
    if (!file) return;
    const uploadKey = `${sectionIndex}:${itemIndex}:${target}`;
    setUploadingMediaKeys((current) =>
      current.includes(uploadKey) ? current : [...current, uploadKey],
    );
    try {
      const uploaded = await uploadMediaFile(file);
      updateItem(
        sectionIndex,
        itemIndex,
        target === "desktop"
          ? {
              imageMediaId: uploaded.mediaId,
              imageUrl:
                uploaded.publicUrl || URL.createObjectURL(uploaded.file),
            }
          : {
              mobileImageMediaId: uploaded.mediaId,
              mobileImageUrl:
                uploaded.publicUrl || URL.createObjectURL(uploaded.file),
            },
      );
    } catch (error) {
      toast({
        title: "Image upload failed",
        description:
          error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setUploadingMediaKeys((current) =>
        current.filter((key) => key !== uploadKey),
      );
    }
  };

  const uploadItemVideo = async (
    sectionIndex: number,
    itemIndex: number,
    file?: File,
  ) => {
    if (!file) return;
    const uploadKey = `${sectionIndex}:${itemIndex}:video`;
    setUploadingMediaKeys((current) =>
      current.includes(uploadKey) ? current : [...current, uploadKey],
    );
    try {
      const uploaded = await uploadMediaFile(file);
      // Instagram reuses the image media slot: the MP4 is stored as the
      // section item's imageMediaId and imageUrl is the preview source.
      updateItem(sectionIndex, itemIndex, {
        imageMediaId: uploaded.mediaId,
        imageUrl: uploaded.publicUrl || URL.createObjectURL(uploaded.file),
      });
    } catch (error) {
      toast({
        title: "Video upload failed",
        description:
          error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setUploadingMediaKeys((current) =>
        current.filter((key) => key !== uploadKey),
      );
    }
  };

  useEffect(() => {
    if (editQueryHandledRef.current) return;
    const queryEditId = new URLSearchParams(window.location.search).get("edit");
    const routeMatch = window.location.pathname.match(
      /^\/dashboard\/page-builder\/([^/]+)\/edit$/,
    );
    const editId = queryEditId || routeMatch?.[1];
    if (window.location.pathname === "/page-builder/add") {
      editQueryHandledRef.current = true;
      setEditing(null);
      setForm(emptyForm());
      setSelectedSectionIndex(null);
      setSelectedBlockIndex(null);
      setSectionEditorOpen(false);
      setEditorOpen(true);
      return;
    }
    if (!editId) return;
    editQueryHandledRef.current = true;
    if (queryEditId)
      window.history.replaceState(
        {},
        "",
        `/page-builder/${encodeURIComponent(editId)}/edit`,
      );
    void openEdit({ id: editId, name: "", isPublished: false });
  }, []);

  const itemPayload = (
    item: CmsItem,
    sectionType: SectionType,
    itemIndex: number,
  ) => {
    const usesCollections =
      sectionType === "BENTO" ||
      sectionType === "COLLECTION" ||
      sectionType === "COLLECTION_GRID" ||
      sectionType === "CATEGORY";
    const usesSingleCollection =
      sectionType === "COLLECTION" || sectionType === "BENTO";
    const usesBestseller = sectionType === "BESTSELLER";
    const usesInstagram = sectionType === "INSTAGRAM";
    const usesProducts = usesBestseller || usesInstagram;
    const usesHeroCopy = sectionType === "HERO";
    const usesCollectionCopy = sectionType === "COLLECTION";
    const usesCollectionGridCopy = sectionType === "COLLECTION_GRID";
    const usesButtonText = sectionType === "CTA";
    const usesButtonLink =
      sectionType === "HERO" || sectionType === "CTA" || usesInstagram;
    const usesTitle = sectionType === "BENTO" || sectionType === "CATEGORY";
    const usesDescription = sectionType === "CTA";
    const usesImages =
      sectionType === "BENTO" ||
      usesCollectionCopy ||
      usesCollectionGridCopy ||
      (!usesCollections && !usesProducts);

    return {
      ...(usesTitle ? optionalString("title", item.title) : {}),
      ...(usesDescription
        ? optionalString("description", item.description)
        : {}),
      ...(usesHeroCopy ||
      usesCollectionCopy ||
      usesCollectionGridCopy ||
      sectionType === "CTA"
        ? optionalString("heading", item.heading)
        : {}),
      ...(usesHeroCopy || usesCollectionCopy || usesCollectionGridCopy
        ? optionalString("subHeading", item.subHeading)
        : {}),
      ...(usesButtonText ? optionalString("buttonText", item.buttonText) : {}),
      // The Instagram section stores its MP4 in the same imageMediaId slot, so
      // it needs the media id even though it has no separate image/alt fields.
      ...((usesImages || usesInstagram) && item.imageMediaId
        ? { imageMediaId: item.imageMediaId }
        : {}),
      ...(usesImages && item.mobileImageMediaId
        ? { mobileImageMediaId: item.mobileImageMediaId }
        : {}),
      ...(usesImages ? optionalString("altText", item.altText) : {}),
      ...(usesButtonLink ? optionalString("ctaLink", item.ctaLink) : {}),
      ...(usesCollections
        ? optionalIds(
            "collectionIds",
            usesSingleCollection
              ? item.collectionIds.slice(0, 1)
              : item.collectionIds,
          )
        : {}),
      ...(usesProducts
        ? optionalIds(
            "productIds",
            usesBestseller
              ? item.productIds.slice(0, 5)
              : usesInstagram
                ? item.productIds.slice(0, 1)
                : item.productIds,
          )
        : {}),
      displayOrder: itemIndex,
      status: item.status,
    };
  };

  const sectionPayload = (
    section: CmsSection,
    sectionIndex: number,
    includeItems = false,
  ) => {
    const sectionItems = isSingleItemSection(section.type)
      ? [section.items[0] || emptyItem()]
      : section.items;

    return {
      type: section.type,
      title: sectionTypeLabel(section.type),
      status: section.status,
      displayOrder: sectionOrder(section.type),
      ...(includeItems
        ? {
            items: sectionItems.map((item, itemIndex) =>
              itemPayload(item, section.type, itemIndex),
            ),
          }
        : {}),
    };
  };

  const sendCms = async (
    url: string,
    method: "POST" | "PATCH",
    payload: unknown,
  ) => {
    const response = await apiFetch(url, {
      method,
      body: JSON.stringify(payload),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok)
      throw new Error(messageOf(data, "Failed to save CMS content"));
    return data;
  };

  const savePageSettings = async () => {
    if (!editing || !form.name.trim()) return;
    setSaving(true);
    try {
      await sendCms(
        `${API_ROUTES.cms.base}/pages/${encodeURIComponent(editing.id)}`,
        "PATCH",
        {
          name: form.name.trim(),
          ...optionalString("metaTitle", form.metaTitle),
          ...optionalString("metaDescription", form.metaDescription),
        },
      );
      toast({ title: "Page settings updated" });
      setHasSavedEditorChange(true);
      await loadPages();
    } catch (error) {
      toast({
        title: "Unable to update page settings",
        description:
          error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const saveSection = async (sectionIndex: number) => {
    if (!editing) return;
    const section = form.sections[sectionIndex];
    if (!section) return;
    if (uploadingMedia > 0)
      return toast({ title: "Wait for media uploads to finish" });
    setSaving(true);
    try {
      if (section.id)
        await sendCms(
          `${API_ROUTES.cms.base}/pages/sections/${encodeURIComponent(section.id)}`,
          "PATCH",
          sectionPayload(section, sectionIndex),
        );
      else
        await sendCms(
          `${API_ROUTES.cms.base}/pages/${encodeURIComponent(editing.id)}/sections`,
          "POST",
          sectionPayload(section, sectionIndex, true),
        );
      toast({ title: section.id ? "Section updated" : "Section created" });
      await openEdit(editing);
      setHasSavedEditorChange(true);
    } catch (error) {
      toast({
        title: "Unable to save section",
        description:
          error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const saveItem = async (sectionIndex: number, itemIndex: number) => {
    if (!editing) return;
    const section = form.sections[sectionIndex];
    const item = section?.items[itemIndex];
    if (!section || !item) return;
    if (!section.id)
      return toast({
        title: "Save the section first",
        description:
          "A section must exist before its individual blocks can be saved.",
      });
    if (uploadingMedia > 0)
      return toast({ title: "Wait for media uploads to finish" });
    setSaving(true);
    try {
      const payload = itemPayload(item, section.type, itemIndex);
      if (item.id)
        await sendCms(
          `${API_ROUTES.cms.base}/pages/section-items/${encodeURIComponent(item.id)}`,
          "PATCH",
          payload,
        );
      else
        await sendCms(
          `${API_ROUTES.cms.base}/pages/sections/${encodeURIComponent(section.id)}/items`,
          "POST",
          payload,
        );
      toast({ title: item.id ? "Block updated" : "Block created" });
      await openEdit(editing);
      setHasSavedEditorChange(true);
    } catch (error) {
      toast({
        title: "Unable to save block",
        description:
          error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const savePage = async (event: React.FormEvent) => {
    event.preventDefault();
    if (editing) return savePageSettings();
    if (!form.name.trim()) return;
    if (uploadingMedia > 0)
      return toast({ title: "Wait for media uploads to finish" });
    setSaving(true);
    try {
      await sendCms(`${API_ROUTES.cms.base}/pages`, "POST", {
        name: form.name.trim(),
        ...optionalString("metaTitle", form.metaTitle),
        ...optionalString("metaDescription", form.metaDescription),
        isPublished: form.isPublished,
        sections: form.sections.map((section, sectionIndex) =>
          sectionPayload(section, sectionIndex, true),
        ),
      });
      toast({
        title: "CMS page created",
        description: "Changes saved successfully.",
      });
      setEditorOpen(false);
      window.history.pushState({}, "", "/page-builder");
      await loadPages();
    } catch (error) {
      toast({
        title: "Unable to create CMS page",
        description:
          error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const togglePublished = async (page: CmsPage) => {
    try {
      const response = await apiFetch(
        `${API_ROUTES.cms.base}/pages/${encodeURIComponent(page.id)}`,
        {
          method: "PATCH",
          body: JSON.stringify({ isPublished: !page.isPublished }),
        },
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(messageOf(data, "Failed to update publish status"));
      setPages((current) =>
        current.map((item) =>
          item.id === page.id
            ? { ...item, isPublished: !item.isPublished }
            : item,
        ),
      );
      toast({
        title: page.isPublished ? "Page unpublished" : "Page published",
      });
    } catch (error) {
      toast({
        title: "Unable to update page",
        description:
          error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    }
  };

  const deletePage = async () => {
    if (!selected) return;
    setSaving(true);
    try {
      const response = await apiFetch(
        `${API_ROUTES.cms.base}/pages/${encodeURIComponent(selected.id)}`,
        { method: "DELETE" },
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(messageOf(data, "Failed to delete CMS page"));
      toast({ title: "CMS page deleted", description: data.message });
      setDeleteOpen(false);
      await loadPages();
    } catch (error) {
      toast({
        title: "Unable to delete page",
        description:
          error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const closeEditor = () => {
    setEditorOpen(false);
    setHasSavedEditorChange(false);
    window.history.pushState({}, "", "/page-builder");
  };

  const selectedSection =
    selectedSectionIndex === null
      ? null
      : form.sections[selectedSectionIndex] || null;
  const selectedBlock =
    selectedSection && selectedBlockIndex !== null
      ? selectedSection.items[selectedBlockIndex] || null
      : null;

  return (
    <div className="w-full py-4 sm:py-6">
      {!editorOpen && (
        <>
          <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h1 className="text-2xl font-bold">Homepage Builder</h1>
              <p className="text-muted-foreground">
                Build and publish Website pages with reusable content sections.
              </p>
            </div>
            <Button onClick={openCreate}>
              <Plus className="mr-2 h-4 w-4" />
              Add Page
            </Button>
          </div>
          <Card>
            <CardHeader>
              <div className="flex flex-col gap-3 sm:flex-row">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    className="pl-9"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                  />
                </div>
                <Select value={published} onValueChange={setPublished}>
                  <SelectTrigger className="sm:w-44">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All pages</SelectItem>
                    <SelectItem value="published">Published</SelectItem>
                    <SelectItem value="draft">Draft</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Page</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Updated</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableRow>
                      <TableCell colSpan={4} className="h-36 text-center">
                        <Loader2 className="mx-auto h-7 w-7 animate-spin" />
                      </TableCell>
                    </TableRow>
                  ) : pages.length ? (
                    pages.map((page) => (
                      <TableRow key={page.id}>
                        <TableCell className="font-medium">
                          {page.name}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={page.isPublished ? "default" : "secondary"}
                          >
                            {page.isPublished ? "Published" : "Draft"}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          {formatDisplayDate(page.updatedAt, "-")}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1">
                            <Button size="icon" variant="ghost" asChild>
                              <Link
                                href={`/page-builder/${encodeURIComponent(page.id)}`}
                                aria-label={`View ${page.name}`}
                              >
                                <Eye className="h-4 w-4" />
                              </Link>
                            </Button>
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button size="icon" variant="ghost">
                                  <MoreHorizontal className="h-4 w-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem
                                  onClick={() => void openEdit(page)}
                                >
                                  <Pencil className="h-4 w-4" />
                                  Edit page
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onClick={() => void togglePublished(page)}
                                >
                                  {page.isPublished ? (
                                    <EyeOff className="h-4 w-4" />
                                  ) : (
                                    <Eye className="h-4 w-4" />
                                  )}
                                  {page.isPublished ? "Unpublish" : "Publish"}
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  className="text-destructive focus:text-destructive"
                                  onClick={() => {
                                    setSelected(page);
                                    setDeleteOpen(true);
                                  }}
                                >
                                  <Trash2 className="h-4 w-4" />
                                  Delete
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell
                        colSpan={4}
                        className="h-36 text-center text-muted-foreground"
                      >
                        <PanelsTopLeft className="mx-auto mb-2 h-8 w-8" />
                        No CMS pages found.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </>
      )}

      {editorOpen && (
        <div className="w-full">
          <form onSubmit={savePage}>
            <div className="sticky top-0 z-30 mb-5 flex flex-wrap items-center justify-between gap-3 border-b bg-background/95 py-4 backdrop-blur">
              <div>
                <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
                  {editing ? "Edit Template" : "Create CMS Page"}
                </h1>
                <p className="text-sm text-muted-foreground">
                  Page settings, sections and content items.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {!editing && (
                  <div className="flex items-center gap-2 rounded-lg border bg-card px-3 py-2">
                    <Label htmlFor="cms-publish-toggle" className="text-sm">
                      Publish
                    </Label>
                    <Switch
                      id="cms-publish-toggle"
                      checked={form.isPublished}
                      onCheckedChange={(value) =>
                        setForm((current) => ({
                          ...current,
                          isPublished: value,
                        }))
                      }
                    />
                  </div>
                )}
                <Button
                  type="button"
                  variant={pageSettingsOpen ? "secondary" : "outline"}
                  onClick={() => setPageSettingsOpen((current) => !current)}
                  aria-expanded={pageSettingsOpen}
                >
                  <Settings className="h-4 w-4" />
                  Page Settings
                </Button>
                <Button type="button" variant="outline" onClick={closeEditor}>
                  {editing && hasSavedEditorChange ? "Go Back" : "Cancel"}
                </Button>
                {!editing && (
                  <Button
                    type="submit"
                    disabled={saving || uploadingMedia > 0}
                  >
                    {(saving || uploadingMedia > 0) && (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    )}
                    {uploadingMedia > 0 ? "Uploading" : "Create Page"}
                  </Button>
                )}
              </div>
            </div>
            <div className="space-y-4">
              {pageSettingsOpen && (
                <Card className="border-blue-100 bg-blue-50/45">
                  <CardHeader className="pb-3">
                    <div>
                      <h2 className="font-semibold">Page Settings</h2>
                      <p className="text-sm text-muted-foreground">
                        Basic information and search metadata.
                      </p>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="rounded-lg border bg-white p-4 shadow-sm">
                      <div className="grid gap-4">
                        <div className="grid gap-2">
                          <Label htmlFor="cms-name">Page Title *</Label>
                          <Input
                            id="cms-name"
                            required
                            value={form.name}
                            onChange={(event) =>
                              setForm((current) => ({
                                ...current,
                                name: cap(event.target.value),
                              }))
                            }
                          />
                        </div>
                      </div>
                      <div className="mt-4 border-t pt-4">
                        <div>
                          <h3 className="text-sm font-semibold">
                            Meta Details
                          </h3>
                          <p className="text-xs text-muted-foreground">
                            Search engine title and description for this page.
                          </p>
                        </div>
                        <div className="mt-4 grid gap-4">
                          <div className="grid gap-2">
                            <Label htmlFor="cms-meta-title">Meta Title</Label>
                            <Input
                              id="cms-meta-title"
                              value={form.metaTitle}
                              onChange={(event) =>
                                setForm((current) => ({
                                  ...current,
                                  metaTitle: event.target.value,
                                }))
                              }
                            />
                          </div>
                          <div className="grid gap-2">
                            <Label htmlFor="cms-meta-description">
                              Meta Description
                            </Label>
                            <Textarea
                              id="cms-meta-description"
                              value={form.metaDescription}
                              onChange={(event) =>
                                setForm((current) => ({
                                  ...current,
                                  metaDescription: event.target.value,
                                }))
                              }
                              rows={2}
                              className="min-h-20"
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                    {editing && (
                      <div className="mt-4 flex justify-end border-t pt-4">
                        <Button
                          type="button"
                          disabled={saving || uploadingMedia > 0}
                          onClick={() => void savePageSettings()}
                        >
                          {saving && (
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          )}
                          Update Page Settings
                        </Button>
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}
              <div className="min-h-[340px] w-full">
                <Card className="overflow-hidden">
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 border-b bg-muted/20 p-4">
                    <div>
                      <h3 className="font-semibold">Page Sections</h3>
                      <p className="text-sm text-muted-foreground">
                        Sections follow the homepage display order. Select one
                        to edit.
                      </p>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3 p-4">
                    {form.sections.length ? (
                      form.sections.map((section, sectionIndex) => {
                        const selected = selectedSectionIndex === sectionIndex;
                        const singleItemSection = isSingleItemSection(
                          section.type,
                        );

                        return (
                          <div
                            key={`${section.id || "new"}-${sectionIndex}`}
                            className="space-y-2"
                          >
                            <div
                              className={`flex items-center gap-2 rounded-lg border px-3 py-3 transition ${
                                selected
                                  ? "border-primary/20 bg-muted"
                                  : draggedSectionIndex === sectionIndex
                                    ? "border-primary/30 bg-primary/5"
                                    : "border-transparent bg-background hover:border-border hover:bg-muted/40"
                              }`}
                            >
                              <div
                                className="rounded p-1 text-muted-foreground"
                                title="Fixed homepage order"
                              >
                                <GripVertical className="h-4 w-4 opacity-40" />
                              </div>
                              {singleItemSection ? (
                                <span className="h-6 w-6 shrink-0" />
                              ) : (
                                <button
                                  type="button"
                                  className="rounded p-1 text-muted-foreground hover:text-foreground"
                                  onClick={() => {
                                    setSelectedSectionIndex(
                                      selected ? null : sectionIndex,
                                    );
                                    setSelectedBlockIndex(null);
                                  }}
                                >
                                  {selected ? (
                                    <ChevronDown className="h-4 w-4" />
                                  ) : (
                                    <ChevronRight className="h-4 w-4" />
                                  )}
                                </button>
                              )}
                              <button
                                type="button"
                                className="flex min-w-0 flex-1 items-center gap-2 text-left"
                                onClick={() => {
                                  if (
                                    singleItemSection &&
                                    !section.items.length
                                  ) {
                                    updateSection(sectionIndex, {
                                      items: [emptyItem()],
                                    });
                                  }
                                  setSelectedSectionIndex(sectionIndex);
                                  setSelectedBlockIndex(
                                    singleItemSection ? 0 : null,
                                  );
                                  setSectionEditorOpen(true);
                                }}
                              >
                                <span className="truncate text-sm font-semibold">
                                  {sectionTypeLabel(section.type)}
                                </span>
                              </button>
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7"
                                onClick={() => void deleteSection(sectionIndex)}
                              >
                                <Trash2 className="h-4 w-4 text-destructive" />
                              </Button>
                            </div>
                            {selected && !singleItemSection && (
                              <div className="ml-10 rounded-lg border bg-muted/20 p-3">
                                <div className="space-y-2">
                                  {section.items.map((item, itemIndex) => (
                                    <div
                                      key={`${item.id || "new"}-${itemIndex}`}
                                      className="flex items-center gap-2 rounded-md border bg-background px-2 py-1.5 text-sm text-muted-foreground shadow-sm hover:bg-muted/60 hover:text-foreground"
                                      onDragOver={(event) =>
                                        event.preventDefault()
                                      }
                                      onDrop={(event) => {
                                        event.preventDefault();
                                        if (
                                          !draggedBlock ||
                                          draggedBlock.sectionIndex !==
                                            sectionIndex
                                        )
                                          return;
                                        moveBlock(
                                          sectionIndex,
                                          draggedBlock.itemIndex,
                                          itemIndex,
                                        );
                                        setDraggedBlock(null);
                                      }}
                                    >
                                      <div
                                        draggable
                                        role="button"
                                        tabIndex={0}
                                        title="Drag to reorder block"
                                        className="cursor-grab rounded p-1 text-muted-foreground active:cursor-grabbing"
                                        onDragStart={(event) => {
                                          setDraggedBlock({
                                            sectionIndex,
                                            itemIndex,
                                          });
                                          event.dataTransfer.effectAllowed =
                                            "move";
                                        }}
                                        onDragEnd={() => setDraggedBlock(null)}
                                      >
                                        <GripVertical className="h-4 w-4" />
                                      </div>
                                      <button
                                        type="button"
                                        className="flex min-w-0 flex-1 items-center gap-2 text-left"
                                        onClick={() => {
                                          setSelectedSectionIndex(sectionIndex);
                                          setSelectedBlockIndex(itemIndex);
                                          setSectionEditorOpen(true);
                                        }}
                                      >
                                        <ImagePlus className="h-4 w-4 shrink-0 text-fuchsia-400" />
                                        <span className="truncate">
                                          {item.title ||
                                            item.heading ||
                                            `Block ${itemIndex + 1}`}
                                        </span>
                                      </button>
                                      <Button
                                        type="button"
                                        size="icon"
                                        variant="ghost"
                                        className="h-7 w-7 shrink-0"
                                        onClick={() => {
                                          void deleteItem(
                                            sectionIndex,
                                            itemIndex,
                                          );
                                          if (
                                            selectedSectionIndex ===
                                              sectionIndex &&
                                            selectedBlockIndex === itemIndex
                                          ) {
                                            setSectionEditorOpen(false);
                                          }
                                        }}
                                      >
                                        <Trash2 className="h-4 w-4 text-destructive" />
                                      </Button>
                                    </div>
                                  ))}
                                </div>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  className="mt-2 h-8 justify-start gap-2 px-2 font-medium text-foreground"
                                  onClick={() => {
                                    updateSection(sectionIndex, {
                                      items: [...section.items, emptyItem()],
                                    });
                                    setSelectedSectionIndex(sectionIndex);
                                    setSelectedBlockIndex(section.items.length);
                                    setSectionEditorOpen(true);
                                  }}
                                >
                                  <Plus className="h-4 w-4" />
                                  Add block
                                </Button>
                              </div>
                            )}
                          </div>
                        );
                      })
                    ) : (
                      <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                        Add a predefined section to start building this page.
                      </div>
                    )}
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          type="button"
                          variant="outline"
                          className="mt-3 w-full justify-center gap-2"
                        >
                          <Plus className="h-4 w-4" />
                          Add section
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="start" className="w-56">
                        {sectionTypes.map((type) => (
                          <DropdownMenuItem
                            key={type}
                            onClick={() => void addSection(type)}
                          >
                            {sectionTypeLabel(type)}
                          </DropdownMenuItem>
                        ))}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </CardContent>
                </Card>

                <Dialog
                  open={sectionEditorOpen && Boolean(selectedSection)}
                  onOpenChange={setSectionEditorOpen}
                >
                  <DialogContent className="max-h-[90vh] max-w-4xl overflow-hidden p-0">
                    {selectedSection && selectedSectionIndex !== null ? (
                      <>
                        <DialogHeader className="border-b bg-muted/20 p-4">
                          <div>
                            <DialogTitle>
                              {selectedBlockIndex === null
                                ? `${selectedSectionIndex + 1}. ${sectionTypeLabel(selectedSection.type)}`
                                : selectedBlock?.title ||
                                  selectedBlock?.heading ||
                                  `Block ${selectedBlockIndex + 1}`}
                            </DialogTitle>
                            <DialogDescription>
                              {selectedBlockIndex === null
                                ? "Edit this section's content blocks."
                                : `Edit ${sectionTypeLabel(selectedSection.type)} content.`}
                            </DialogDescription>
                          </div>
                        </DialogHeader>
                        <div className="max-h-[calc(90vh-96px)] space-y-4 overflow-y-auto p-4">
                          {(() => {
                            const sectionIndex = selectedSectionIndex;
                            const section = selectedSection;
                            const usesCollections =
                              section.type === "BENTO" ||
                              section.type === "COLLECTION" ||
                              section.type === "COLLECTION_GRID" ||
                              section.type === "CATEGORY";
                            const usesSingleCollection =
                              section.type === "COLLECTION" ||
                              section.type === "BENTO";
                            const usesBestseller =
                              section.type === "BESTSELLER";
                            const usesInstagram = section.type === "INSTAGRAM";
                            const usesProducts =
                              usesBestseller || usesInstagram;
                            const usesHeroCopy = section.type === "HERO";
                            const usesCollectionCopy =
                              section.type === "COLLECTION";
                            const usesCollectionGridCopy =
                              section.type === "COLLECTION_GRID";
                            const usesButtonText = section.type === "CTA";
                            const usesButtonLink =
                              section.type === "HERO" ||
                              section.type === "CTA" ||
                              usesInstagram;
                            const usesTitle =
                              section.type === "BENTO" ||
                              section.type === "CATEGORY";
                            const usesDescription = section.type === "CTA";
                            const usesImages =
                              section.type === "BENTO" ||
                              usesCollectionCopy ||
                              usesCollectionGridCopy ||
                              (!usesCollections && !usesProducts);

                            const visibleItems =
                              selectedBlockIndex === null
                                ? section.items.map((item, itemIndex) => ({
                                    item,
                                    itemIndex,
                                  }))
                                : section.items[selectedBlockIndex]
                                  ? [
                                      {
                                        item: section.items[selectedBlockIndex],
                                        itemIndex: selectedBlockIndex,
                                      },
                                    ]
                                  : [];

                            return visibleItems.length ? (
                              visibleItems.map(({ item, itemIndex }) => (
                                <div
                                  key={`${item.id || "new"}-${itemIndex}`}
                                  className={
                                    selectedBlockIndex === null
                                      ? "relative space-y-4 rounded-xl border bg-background p-4 shadow-sm"
                                      : "space-y-4"
                                  }
                                >
                                  {selectedBlockIndex === null && (
                                    <>
                                      <Button
                                        type="button"
                                        size="icon"
                                        variant="ghost"
                                        className="absolute right-2 top-2"
                                        onClick={() =>
                                          void deleteItem(
                                            sectionIndex,
                                            itemIndex,
                                          )
                                        }
                                      >
                                        <X className="h-4 w-4" />
                                      </Button>
                                      <p className="text-sm font-semibold">
                                        {item.title ||
                                          item.heading ||
                                          `Block ${itemIndex + 1}`}
                                      </p>
                                    </>
                                  )}
                                  <div className="grid gap-4 md:grid-cols-2">
                                    {usesTitle && (
                                      <TextField
                                        label="Title"
                                        value={item.title}
                                        onChange={(value) =>
                                          updateItem(sectionIndex, itemIndex, {
                                            title: cap(value),
                                          })
                                        }
                                      />
                                    )}
                                    {(usesHeroCopy ||
                                      usesCollectionCopy ||
                                      usesCollectionGridCopy ||
                                      section.type === "CTA") && (
                                      <TextField
                                        label="Heading"
                                        value={item.heading}
                                        onChange={(value) =>
                                          updateItem(sectionIndex, itemIndex, {
                                            heading: cap(value),
                                          })
                                        }
                                      />
                                    )}
                                    {(usesHeroCopy ||
                                      usesCollectionCopy ||
                                      usesCollectionGridCopy) && (
                                      <TextField
                                        label="Subheading"
                                        value={item.subHeading}
                                        onChange={(value) =>
                                          updateItem(sectionIndex, itemIndex, {
                                            subHeading: cap(value),
                                          })
                                        }
                                      />
                                    )}
                                    {usesButtonText && (
                                      <TextField
                                        label="Button text"
                                        value={item.buttonText}
                                        onChange={(value) =>
                                          updateItem(sectionIndex, itemIndex, {
                                            buttonText: cap(value),
                                          })
                                        }
                                      />
                                    )}
                                    {usesButtonLink && (
                                      <TextField
                                        label="Button link"
                                        type="url"
                                        value={item.ctaLink}
                                        onChange={(value) =>
                                          updateItem(sectionIndex, itemIndex, {
                                            ctaLink: value,
                                          })
                                        }
                                      />
                                    )}
                                    {usesCollections && (
                                      <div className="md:col-span-2">
                                        <CollectionPicker
                                          options={collectionOptions}
                                          selectedIds={item.collectionIds}
                                          loading={collectionsLoading}
                                          maxSelected={
                                            usesSingleCollection ? 1 : undefined
                                          }
                                          onChange={(collectionIds) =>
                                            updateItem(
                                              sectionIndex,
                                              itemIndex,
                                              {
                                                collectionIds,
                                              },
                                            )
                                          }
                                        />
                                      </div>
                                    )}
                                    {usesProducts && (
                                      <div className="md:col-span-2">
                                        <ProductPicker
                                          options={productOptions}
                                          selectedIds={item.productIds}
                                          loading={productsLoading}
                                          error={productsError}
                                          search={productSearch}
                                          onSearch={setProductSearch}
                                          maxSelected={
                                            usesBestseller
                                              ? 5
                                              : usesInstagram
                                                ? 1
                                                : undefined
                                          }
                                          onChange={(productIds) =>
                                            updateItem(
                                              sectionIndex,
                                              itemIndex,
                                              {
                                                productIds,
                                              },
                                            )
                                          }
                                        />
                                      </div>
                                    )}
                                    {usesInstagram && (
                                      <div className="md:col-span-2">
                                        <CmsVideoUpload
                                          videoUrl={item.imageUrl}
                                          mediaId={item.imageMediaId}
                                          uploading={uploadingMediaKeys.includes(
                                            `${sectionIndex}:${itemIndex}:video`,
                                          )}
                                          onSelect={(file) =>
                                            void uploadItemVideo(
                                              sectionIndex,
                                              itemIndex,
                                              file,
                                            )
                                          }
                                          onRemove={() =>
                                            updateItem(
                                              sectionIndex,
                                              itemIndex,
                                              {
                                                imageUrl: "",
                                                imageMediaId: null,
                                              },
                                            )
                                          }
                                        />
                                      </div>
                                    )}
                                    {usesDescription && (
                                      <div className="grid gap-2 md:col-span-2">
                                        <Label>Description</Label>
                                        <Textarea
                                          value={item.description}
                                          onChange={(event) =>
                                            updateItem(
                                              sectionIndex,
                                              itemIndex,
                                              {
                                                description: cap(
                                                  event.target.value,
                                                ),
                                              },
                                            )
                                          }
                                        />
                                      </div>
                                    )}
                                    {usesImages && (
                                      <div className="col-span-full grid grid-cols-2 gap-4">
                                        <CmsImageUpload
                                          label="Desktop image"
                                          imageUrl={item.imageUrl}
                                          uploading={uploadingMediaKeys.includes(
                                            `${sectionIndex}:${itemIndex}:desktop`,
                                          )}
                                          onSelect={(file) =>
                                            void uploadItemImage(
                                              sectionIndex,
                                              itemIndex,
                                              "desktop",
                                              file,
                                            )
                                          }
                                          onRemove={() =>
                                            updateItem(
                                              sectionIndex,
                                              itemIndex,
                                              {
                                                imageUrl: "",
                                                imageMediaId: null,
                                              },
                                            )
                                          }
                                        />
                                        <CmsImageUpload
                                          label="Mobile image"
                                          imageUrl={item.mobileImageUrl}
                                          uploading={uploadingMediaKeys.includes(
                                            `${sectionIndex}:${itemIndex}:mobile`,
                                          )}
                                          onSelect={(file) =>
                                            void uploadItemImage(
                                              sectionIndex,
                                              itemIndex,
                                              "mobile",
                                              file,
                                            )
                                          }
                                          onRemove={() =>
                                            updateItem(
                                              sectionIndex,
                                              itemIndex,
                                              {
                                                mobileImageUrl: "",
                                                mobileImageMediaId: null,
                                              },
                                            )
                                          }
                                        />
                                      </div>
                                    )}
                                    {usesImages && (
                                      <div className="md:col-span-2">
                                        <TextField
                                          label="Image alt text"
                                          value={item.altText}
                                          onChange={(value) =>
                                            updateItem(
                                              sectionIndex,
                                              itemIndex,
                                              { altText: cap(value) },
                                            )
                                          }
                                        />
                                      </div>
                                    )}
                                  </div>
                                  {editing && selectedBlockIndex === null ? (
                                    <div className="flex justify-end border-t pt-4">
                                      <Button
                                        type="button"
                                        disabled={saving || uploadingMedia > 0}
                                        onClick={() =>
                                          void saveItem(sectionIndex, itemIndex)
                                        }
                                      >
                                        {saving && (
                                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                        )}
                                        Update Block
                                      </Button>
                                    </div>
                                  ) : null}
                                </div>
                              ))
                            ) : (
                              <div className="rounded-lg border border-dashed p-8 text-center">
                                <p className="text-sm font-medium">
                                  No content blocks yet
                                </p>
                                <p className="mt-1 text-sm text-muted-foreground">
                                  Add a block to edit this section.
                                </p>
                              </div>
                            );
                          })()}
                        </div>
                        {editing && selectedBlockIndex !== null ? (
                          <DialogFooter className="border-t bg-background p-4">
                            <Button
                              type="button"
                              disabled={saving || uploadingMedia > 0}
                              onClick={() =>
                                void saveItem(
                                  selectedSectionIndex,
                                  selectedBlockIndex,
                                )
                              }
                            >
                              {saving && (
                                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                              )}
                              Update Block
                            </Button>
                          </DialogFooter>
                        ) : null}
                      </>
                    ) : null}
                  </DialogContent>
                </Dialog>
              </div>
            </div>
          </form>
        </div>
      )}
      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete CMS Page</DialogTitle>
            <DialogDescription>
              Delete “{selected?.name}”? This removes the page and its nested
              content.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={saving}
              onClick={() => void deletePage()}
            >
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Delete Page
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function TextField({
  label,
  value,
  onChange,
  type = "text",
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
}) {
  return (
    <div className="grid gap-2">
      <Label>{label}</Label>
      <Input
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}

function CmsImageUpload({
  label,
  imageUrl,
  uploading,
  onSelect,
  onRemove,
}: {
  label: string;
  imageUrl: string;
  uploading: boolean;
  onSelect: (file?: File) => void;
  onRemove: () => void;
}) {
  return (
    <div className="grid gap-2">
      <Label>{label}</Label>
      <div className="relative flex min-h-32 items-center justify-center overflow-hidden rounded-md border border-dashed bg-muted/30">
        {uploading && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-background/80">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
            <span className="text-sm font-medium">Uploading...</span>
          </div>
        )}
        {imageUrl ? (
          <>
            <img
              src={imageUrl}
              alt={`${label} preview`}
              className="h-32 w-full object-cover"
            />
            <Button
              type="button"
              size="icon"
              variant="secondary"
              className="absolute right-2 top-2 h-7 w-7"
              onClick={onRemove}
              disabled={uploading}
            >
              <X className="h-4 w-4" />
            </Button>
          </>
        ) : (
          <label className="flex h-32 w-full cursor-pointer flex-col items-center justify-center gap-2 text-sm text-muted-foreground">
            <ImagePlus className="h-7 w-7" />
            <span>
              {uploading ? "Uploading..." : `Select ${label.toLowerCase()}`}
            </span>
            <span className="text-xs">PNG, JPEG or WebP</span>
            <input
              type="file"
              className="hidden"
              accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
              disabled={uploading}
              onChange={(event) => {
                onSelect(event.target.files?.[0]);
                event.target.value = "";
              }}
            />
          </label>
        )}
      </div>
    </div>
  );
}

function CmsVideoUpload({
  videoUrl,
  mediaId,
  uploading,
  onSelect,
  onRemove,
}: {
  videoUrl: string;
  mediaId: string | null;
  uploading: boolean;
  onSelect: (file?: File) => void;
  onRemove: () => void;
}) {
  return (
    <div className="grid gap-2">
      <Label>Instagram video</Label>
      <div className="relative flex min-h-44 items-center justify-center overflow-hidden rounded-md border border-dashed bg-muted/30">
        {uploading && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-background/80">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
            <span className="text-sm font-medium">Uploading...</span>
          </div>
        )}
        {videoUrl ? (
          <>
            <video
              src={videoUrl}
              controls
              playsInline
              preload="metadata"
              className="h-44 w-full bg-black object-contain"
            />
            <Button
              type="button"
              size="icon"
              variant="secondary"
              className="absolute right-2 top-2 h-7 w-7"
              onClick={onRemove}
              disabled={uploading}
            >
              <X className="h-4 w-4" />
            </Button>
          </>
        ) : (
          <label className="flex h-44 w-full cursor-pointer flex-col items-center justify-center gap-2 text-sm text-muted-foreground">
            <VideoIcon className="h-7 w-7" />
            <span>{uploading ? "Uploading..." : "Select video"}</span>
            <span className="text-xs">MP4</span>
            <input
              type="file"
              className="hidden"
              // The media endpoint only accepts MP4 for video, so the picker
              // does not offer the other formats it lists for images.
              accept="video/mp4,.mp4"
              disabled={uploading}
              onChange={(event) => {
                onSelect(event.target.files?.[0]);
                event.target.value = "";
              }}
            />
          </label>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        {mediaId
          ? `Media ID: ${mediaId}`
          : "No video uploaded yet. The media ID is saved as the section image."}
      </p>
    </div>
  );
}

function CollectionPicker({
  options,
  selectedIds,
  loading,
  maxSelected,
  onChange,
}: {
  options: CollectionOption[];
  selectedIds: string[];
  loading: boolean;
  maxSelected?: number;
  onChange: (ids: string[]) => void;
}) {
  const selected = selectedIds.map(
    (id) => options.find((option) => option.id === id) || { id, name: id },
  );

  return (
    <div className="grid gap-2">
      <Label>{maxSelected === 1 ? "Collection" : "Collections"}</Label>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="outline"
            className="w-full justify-between font-normal"
            disabled={loading}
          >
            {loading
              ? "Loading collections..."
              : selectedIds.length
                ? `${selectedIds.length} selected`
                : maxSelected === 1
                  ? "Select collection"
                  : "Select collections"}
            <ChevronDown className="h-4 w-4 opacity-60" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent className="max-h-64 w-[var(--radix-dropdown-menu-trigger-width)] overflow-y-auto">
          {options.length ? (
            options.map((option) => (
              <DropdownMenuCheckboxItem
                key={option.id}
                checked={selectedIds.includes(option.id)}
                onSelect={(event) => event.preventDefault()}
                onCheckedChange={(checked) =>
                  onChange(
                    checked
                      ? maxSelected === 1
                        ? [option.id]
                        : [...selectedIds, option.id]
                      : selectedIds.filter((id) => id !== option.id),
                  )
                }
              >
                {option.name}
              </DropdownMenuCheckboxItem>
            ))
          ) : (
            <DropdownMenuItem disabled>
              No active collections found
            </DropdownMenuItem>
          )}
          <div className="sticky bottom-0 border-t bg-popover p-1">
            <DropdownMenuItem className="justify-center bg-primary font-medium text-primary-foreground focus:bg-primary/90 focus:text-primary-foreground">
              {maxSelected === 1 ? "Select Collection" : "Select Collections"}
            </DropdownMenuItem>
          </div>
        </DropdownMenuContent>
      </DropdownMenu>
      {selected.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {selected.map((option) => (
            <Badge key={option.id} variant="secondary" className="gap-1">
              {option.name}
              <button
                type="button"
                aria-label={`Remove ${option.name}`}
                onClick={() =>
                  onChange(selectedIds.filter((id) => id !== option.id))
                }
              >
                <X className="h-3 w-3" />
              </button>
            </Badge>
          ))}
        </div>
      )}
    </div>
  );
}

function ProductPicker({
  options,
  selectedIds,
  loading,
  error,
  search,
  onSearch,
  maxSelected,
  onChange,
}: {
  options: ProductOption[];
  selectedIds: string[];
  loading: boolean;
  error: string | null;
  search: string;
  onSearch: (value: string) => void;
  maxSelected?: number;
  onChange: (ids: string[]) => void;
}) {
  const [pendingSelectedIds, setPendingSelectedIds] = useState(selectedIds);
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const query = search.trim().toLowerCase();
  const filteredOptions = options.filter(
    (option) =>
      !query ||
      [option.name, option.sku, option.barcode, option.variantName]
        .filter(Boolean)
        .some((value) => value!.toLowerCase().includes(query)),
  );
  const selected = selectedIds.map(
    (id) => options.find((option) => option.id === id) || { id, name: id },
  );

  useEffect(() => {
    setPendingSelectedIds(selectedIds);
  }, [selectedIds]);

  const applySelectedProducts = () => {
    onChange(
      typeof maxSelected === "number"
        ? pendingSelectedIds.slice(0, maxSelected)
        : pendingSelectedIds,
    );
  };

  return (
    <div className="grid gap-2">
      <Label>Products</Label>
      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={search}
          onChange={(event) => onSearch(event.target.value)}
          className="pl-9"
          placeholder="Search by product, SKU, or barcode"
        />
      </div>
      <DropdownMenu open={isPickerOpen} onOpenChange={setIsPickerOpen}>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="outline"
            className="w-full justify-between font-normal"
            disabled={loading}
          >
            {loading
              ? "Loading products..."
              : selectedIds.length
                ? `${selectedIds.length} selected`
                : "Select products"}
            <ChevronDown className="h-4 w-4 opacity-60" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent className="max-h-64 w-[var(--radix-dropdown-menu-trigger-width)] overflow-y-auto">
          {filteredOptions.length ? (
            filteredOptions.map((option) => {
              const checked = pendingSelectedIds.includes(option.id);
              const maxReached =
                maxSelected !== 1 &&
                typeof maxSelected === "number" &&
                pendingSelectedIds.length >= maxSelected &&
                !checked;

              return (
                <DropdownMenuCheckboxItem
                  key={option.id}
                  checked={checked}
                  disabled={maxReached}
                  onSelect={(event) => event.preventDefault()}
                  onCheckedChange={(nextChecked) => {
                    if (nextChecked) {
                      const nextIds =
                        maxSelected === 1
                          ? [option.id]
                          : [...pendingSelectedIds, option.id].slice(
                              0,
                              maxSelected,
                            );
                      setPendingSelectedIds(nextIds);
                    } else {
                      setPendingSelectedIds(
                        pendingSelectedIds.filter((id) => id !== option.id),
                      );
                    }
                  }}
                >
                  <span className="min-w-0">
                    <span className="block truncate">{option.name}</span>
                    <span className="block truncate font-mono text-xs text-muted-foreground">
                      {option.sku ||
                        option.barcode ||
                        option.variantName ||
                        option.id}
                    </span>
                  </span>
                </DropdownMenuCheckboxItem>
              );
            })
          ) : (
            <DropdownMenuItem disabled>
              {error || "No products found"}
            </DropdownMenuItem>
          )}
          <div className="sticky bottom-0 border-t bg-popover p-1">
            <DropdownMenuItem
              className="justify-center bg-primary font-medium text-primary-foreground focus:bg-primary/90 focus:text-primary-foreground"
              disabled={!pendingSelectedIds.length}
              onSelect={(event) => {
                event.preventDefault();
                applySelectedProducts();
                setIsPickerOpen(false);
              }}
            >
              <Plus className="h-4 w-4" />
              Add selected products
            </DropdownMenuItem>
          </div>
        </DropdownMenuContent>
      </DropdownMenu>
      {selected.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {selected.map((option) => (
            <Badge key={option.id} variant="secondary" className="gap-1">
              {option.name}
              <button
                type="button"
                aria-label={`Remove ${option.name}`}
                onClick={() =>
                  onChange(selectedIds.filter((id) => id !== option.id))
                }
              >
                <X className="h-3 w-3" />
              </button>
            </Badge>
          ))}
        </div>
      )}
      {typeof maxSelected === "number" && (
        <p className="text-xs text-muted-foreground">
          Select up to {maxSelected}{" "}
          {maxSelected === 1 ? "product" : "products"}.
        </p>
      )}
    </div>
  );
}
