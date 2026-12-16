"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Check,
  ImageIcon,
  Loader2,
  Search,
  Send,
  Upload,
  X,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { apiFetch, apiFetchDeduped } from "@/lib/api-client";
import { API_ROUTES } from "@/lib/api-routes";
import { formatAdminPhone } from "@/lib/admin-phone-display";
import { compressImageToWebP } from "@/lib/image-compression";
import { uploadMediaFile } from "@/lib/media-upload";

type TargetType = "BROADCAST" | "ALL_LOGGEDIN_USER" | "SELECTIVE_USER";
type SendMode = "CUSTOM" | "TEMPLATE";

/** A customer picked for a SELECTIVE_USER send. Only `id` goes to the API. */
interface CustomerOption {
  id: string;
  name: string;
  countryCode: string;
  mobileNumber: string;
}

interface TemplateOption {
  id: string;
  name: string;
  type: string;
}

interface TemplateDetail extends TemplateOption {
  titleTemplate: string;
  bodyTemplate: string;
  variableNames?: string[];
  isActive?: boolean;
}

interface TemplateMedia {
  mediaId: string;
  imageUrl: string;
}

const TEMPLATE_PAGE_SIZE = 20;
const CUSTOMER_PAGE_SIZE = 20;
const CUSTOMER_SEARCH_DEBOUNCE_MS = 300;
const DEFAULT_SCHEDULE_OFFSET_MS = 5000;

const targetLabels: Record<TargetType, string> = {
  BROADCAST: "Broadcast",
  ALL_LOGGEDIN_USER: "All Logged In Users",
  SELECTIVE_USER: "Selective User",
};

const messageOf = (data: any, fallback: string) =>
  data?.message || data?.error || data?.details?.message || fallback;

const unwrapTemplate = (data: any) => data?.template || data?.data || data;

// The media endpoint mirrors the array it accepts, so the list is read defensively.
const unwrapTemplateMedia = (data: any): TemplateMedia[] => {
  const source =
    data?.media ??
    data?.medias ??
    data?.mediaList ??
    data?.templateMedia ??
    data?.data?.media ??
    data?.data?.medias ??
    data?.data?.mediaList ??
    (Array.isArray(data?.data) ? data.data : data);
  if (!Array.isArray(source)) return [];
  return source
    .map((item: any) => ({
      mediaId: item?.mediaId || item?.id || "",
      imageUrl:
        item?.imageUrl || item?.publicUrl || item?.mediaUrl || item?.url || "",
    }))
    .filter((item: TemplateMedia) => item.mediaId && item.imageUrl);
};

// When no schedule is picked the notification is queued five seconds ahead.
const resolveSchedule = (value: string) => {
  if (value) {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return new Date(Date.now() + DEFAULT_SCHEDULE_OFFSET_MS);
};

const toDatetimeLocalValue = (date: Date) => {
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
};

// Mirrors the API placeholder syntax so the preview matches what gets pushed.
const PLACEHOLDER_PATTERN = /{{\s*([A-Za-z][A-Za-z0-9_.-]*)\s*}}/g;

// Static copy stays in the muted colour of the panel while filled variables are
// dark, so the values stand out without the surrounding text being emphasised.
// Unfilled placeholders keep a chip to show which values are still missing.
function TemplatePreviewText({
  text,
  variables,
}: {
  text: string;
  variables: Record<string, string>;
}) {
  const parts: ReactNode[] = [];
  let cursor = 0;
  PLACEHOLDER_PATTERN.lastIndex = 0;
  for (const match of text.matchAll(PLACEHOLDER_PATTERN)) {
    const index = match.index ?? 0;
    if (index > cursor) parts.push(text.slice(cursor, index));
    const name = match[1];
    const value = (variables[name] ?? "").trim();
    parts.push(
      value ? (
        <span key={`${name}-${index}`} className="text-foreground">
          {value}
        </span>
      ) : (
        <span
          key={`${name}-${index}`}
          className="rounded bg-muted px-1 font-mono text-xs text-muted-foreground"
        >
          {`{{${name}}}`}
        </span>
      ),
    );
    cursor = index + match[0].length;
  }
  if (cursor < text.length) parts.push(text.slice(cursor));
  return <>{parts}</>;
}

export function SendNotificationForm({
  lockedTemplateId,
}: {
  lockedTemplateId: string;
}) {
  const router = useRouter();
  const { toast } = useToast();
  // A template id in the URL locks the page to that template.
  const isLocked = Boolean(lockedTemplateId);

  const [sendMode, setSendMode] = useState<SendMode>(
    isLocked ? "TEMPLATE" : "CUSTOM",
  );
  const [targetType, setTargetType] = useState<TargetType>("BROADCAST");
  const [targetCustomers, setTargetCustomers] = useState<CustomerOption[]>([]);
  const [scheduledAt, setScheduledAt] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const [customTitle, setCustomTitle] = useState("");
  const [customBody, setCustomBody] = useState("");
  const [customMediaId, setCustomMediaId] = useState("");
  const [customMediaUrl, setCustomMediaUrl] = useState("");
  const [isUploadingCustomMedia, setIsUploadingCustomMedia] = useState(false);

  const [templateOptions, setTemplateOptions] = useState<TemplateOption[]>([]);
  const [templatePage, setTemplatePage] = useState(1);
  const [templatePages, setTemplatePages] = useState(1);
  const [isLoadingTemplates, setIsLoadingTemplates] = useState(false);

  const [selectedTemplateId, setSelectedTemplateId] = useState(lockedTemplateId);
  const [template, setTemplate] = useState<TemplateDetail | null>(null);
  const [isLoadingTemplate, setIsLoadingTemplate] = useState(false);
  const [templateError, setTemplateError] = useState("");
  const [variableValues, setVariableValues] = useState<Record<string, string>>(
    {},
  );

  const [templateMedia, setTemplateMedia] = useState<TemplateMedia[]>([]);
  const [selectedMediaId, setSelectedMediaId] = useState("");
  const [isLoadingMedia, setIsLoadingMedia] = useState(false);
  const [isUploadingMedia, setIsUploadingMedia] = useState(false);

  const variableNames = template?.variableNames ?? [];
  const isTemplateMode = sendMode === "TEMPLATE";

  const loadTemplates = useCallback(
    async (page: number, append: boolean) => {
      setIsLoadingTemplates(true);
      try {
        const params = new URLSearchParams({
          page: String(page),
          itemPerPage: String(TEMPLATE_PAGE_SIZE),
          isActive: "true",
        });
        const response = await apiFetchDeduped(
          `${API_ROUTES.notifications.base}/templates?${params.toString()}`,
        );
        const data = await response.json().catch(() => ({}));
        if (!response.ok)
          throw new Error(
            messageOf(data, "Unable to load notification templates"),
          );
        const result = data?.data || data;
        const list: TemplateOption[] = Array.isArray(result?.templates)
          ? result.templates
              .map((item: any) => ({
                id: item?.id,
                name: item?.name || "Unnamed template",
                type: item?.type || "",
              }))
              .filter((item: TemplateOption) => Boolean(item.id))
          : [];
        setTemplateOptions((current) =>
          append
            ? [
                ...current,
                ...list.filter(
                  (item) =>
                    !current.some((option) => option.id === item.id),
                ),
              ]
            : list,
        );
        setTemplatePage(page);
        setTemplatePages(Math.max(1, Number(result?.pages) || 1));
      } catch (error) {
        if (!append) setTemplateOptions([]);
        toast({
          title: "Unable to load templates",
          description:
            error instanceof Error ? error.message : "Please try again.",
          variant: "destructive",
        });
      } finally {
        setIsLoadingTemplates(false);
      }
    },
    [toast],
  );

  const loadTemplateMedia = useCallback(
    async (templateId: string) => {
      if (!templateId) {
        setTemplateMedia([]);
        return;
      }
      setIsLoadingMedia(true);
      try {
        const response = await apiFetchDeduped(
          `${API_ROUTES.notifications.base}/templates/${encodeURIComponent(templateId)}/media`,
        );
        const data = await response.json().catch(() => ({}));
        if (!response.ok)
          throw new Error(messageOf(data, "Unable to load template images"));
        setTemplateMedia(unwrapTemplateMedia(data));
      } catch (error) {
        setTemplateMedia([]);
        toast({
          title: "Unable to load template images",
          description:
            error instanceof Error ? error.message : "Please try again.",
          variant: "destructive",
        });
      } finally {
        setIsLoadingMedia(false);
      }
    },
    [toast],
  );

  const selectTemplate = useCallback(
    async (templateId: string) => {
      setSelectedMediaId("");
      setTemplateError("");
      if (!templateId) {
        setTemplate(null);
        setVariableValues({});
        setTemplateMedia([]);
        return;
      }
      setIsLoadingTemplate(true);
      try {
        const response = await apiFetchDeduped(
          `${API_ROUTES.notifications.base}/templates/${encodeURIComponent(templateId)}`,
        );
        const data = await response.json().catch(() => ({}));
        if (!response.ok)
          throw new Error(messageOf(data, "Unable to load template"));
        const detail = unwrapTemplate(data);
        const names: string[] = Array.isArray(detail?.variableNames)
          ? detail.variableNames
          : [];
        setTemplate({
          id: detail?.id || templateId,
          name: detail?.name || "Unnamed template",
          type: detail?.type || "",
          titleTemplate: detail?.titleTemplate || "",
          bodyTemplate: detail?.bodyTemplate || "",
          variableNames: names,
          isActive: detail?.isActive !== false,
        });
        setVariableValues(
          names.reduce<Record<string, string>>((values, name) => {
            values[name] = "";
            return values;
          }, {}),
        );
        await loadTemplateMedia(templateId);
      } catch (error) {
        setTemplate(null);
        setVariableValues({});
        setTemplateError(
          error instanceof Error ? error.message : "Please try again.",
        );
      } finally {
        setIsLoadingTemplate(false);
      }
    },
    [loadTemplateMedia],
  );

  // Locked pages load their template once on mount.
  useEffect(() => {
    if (!isLocked) return;
    setSendMode("TEMPLATE");
    setSelectedTemplateId(lockedTemplateId);
    void selectTemplate(lockedTemplateId);
  }, [isLocked, lockedTemplateId, selectTemplate]);

  // The template tab pulls the template list the first time it is opened.
  useEffect(() => {
    if (isLocked || !isTemplateMode || templateOptions.length) return;
    void loadTemplates(1, false);
  }, [
    isLocked,
    isTemplateMode,
    loadTemplates,
    templateOptions.length,
  ]);

  const uploadCustomMedia = async (file: File) => {
    setIsUploadingCustomMedia(true);
    try {
      const uploaded = await uploadMediaFile(await compressImageToWebP(file));
      if (customMediaUrl.startsWith("blob:")) {
        URL.revokeObjectURL(customMediaUrl);
      }
      setCustomMediaId(uploaded.mediaId);
      setCustomMediaUrl(uploaded.publicUrl || URL.createObjectURL(uploaded.file));
    } catch (error) {
      toast({
        title: "Unable to upload image",
        description:
          error instanceof Error ? error.message : "Please choose again.",
        variant: "destructive",
      });
    } finally {
      setIsUploadingCustomMedia(false);
    }
  };

  // New uploads are only stored as media here. The API attaches the selected
  // image to the template while sending, which is what GET /templates/{id}/media
  // then reports, so there is no separate attach call to make.
  const uploadTemplateMedia = async (file: File) => {
    if (!template) return;
    setIsUploadingMedia(true);
    try {
      const uploaded = await uploadMediaFile(await compressImageToWebP(file));
      if (!uploaded.publicUrl)
        throw new Error("The uploaded image URL is not available yet.");
      setTemplateMedia((current) =>
        current.some((item) => item.mediaId === uploaded.mediaId)
          ? current
          : [
              ...current,
              { mediaId: uploaded.mediaId, imageUrl: uploaded.publicUrl },
            ],
      );
      setSelectedMediaId(uploaded.mediaId);
      toast({
        title: "Image uploaded",
        description:
          "It will be saved to this template when the notification is sent.",
      });
    } catch (error) {
      toast({
        title: "Unable to upload image",
        description:
          error instanceof Error ? error.message : "Please choose again.",
        variant: "destructive",
      });
    } finally {
      setIsUploadingMedia(false);
    }
  };

  const buildVariables = () =>
    variableNames.reduce<Record<string, string>>((variables, name) => {
      variables[name] = (variableValues[name] ?? "").trim();
      return variables;
    }, {});

  const validate = () => {
    const nextErrors: Record<string, string> = {};
    if (isTemplateMode) {
      if (!isLocked && !selectedTemplateId)
        nextErrors.template = "Choose an active template.";
      if (!template) nextErrors.template = "Choose an active template.";
      const missing = variableNames.filter(
        (name) => !(variableValues[name] ?? "").trim(),
      );
      if (missing.length)
        nextErrors.variables = `Fill in ${missing.join(", ")} before sending.`;
    } else {
      if (!customTitle.trim()) nextErrors.title = "Title is required.";
      else if (customTitle.trim().length > 190)
        nextErrors.title = "Title may not exceed 190 characters.";
      if (!customBody.trim()) nextErrors.body = "Body is required.";
      else if (customBody.trim().length > 4000)
        nextErrors.body = "Body may not exceed 4000 characters.";
    }
    if (targetType === "SELECTIVE_USER" && !targetCustomers.length)
      nextErrors.targetIds = "Pick at least one customer to send to.";
    if (scheduledAt && Number.isNaN(new Date(scheduledAt).getTime()))
      nextErrors.scheduledAt = "Choose a valid scheduled date and time.";
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const sendNotification = async (event: FormEvent) => {
    event.preventDefault();
    if (!validate()) return;
    setIsSending(true);
    try {
      const scheduleAt = resolveSchedule(scheduledAt);
      const media = isTemplateMode
        ? selectedMediaId
          ? { mediaId: selectedMediaId }
          : {}
        : customMediaId
          ? { mediaId: customMediaId }
          : {};
      // A selective send carries the picked customer ids; the other two
      // audiences are server wide, so no ids are attached.
      const target =
        targetType === "SELECTIVE_USER"
          ? { targetType, targetIds: targetCustomers.map((item) => item.id) }
          : { targetType };
      const payload = isTemplateMode
        ? {
            isCustom: false,
            templateId: selectedTemplateId,
            ...target,
            ...media,
            variables: buildVariables(),
            scheduledAt: scheduleAt.toISOString(),
          }
        : {
            isCustom: true,
            ...target,
            title: customTitle.trim(),
            body: customBody.trim(),
            ...media,
            schedule: scheduleAt.toISOString(),
          };
      const response = await apiFetch(`${API_ROUTES.notifications.base}/send`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(messageOf(data, "Unable to send notification"));
      toast({
        title: scheduledAt ? "Notification scheduled" : "Notification sent",
        description: scheduledAt
          ? "Delivery will run at the time you picked."
          : "The notification has been queued for delivery.",
      });
      router.push("/notifications");
    } catch (error) {
      toast({
        title: "Unable to send notification",
        description:
          error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsSending(false);
    }
  };

  const busy =
    isSending ||
    isLoadingTemplate ||
    isUploadingMedia ||
    isUploadingCustomMedia;
  const isUploadingImage = isUploadingMedia || isUploadingCustomMedia;

  return (
    <form onSubmit={sendNotification} className="container mx-auto space-y-6 py-6">
      <div className="flex flex-col gap-4 border-b pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Button
            asChild
            variant="ghost"
            size="sm"
            className="-ml-3 mb-2"
          >
            <Link href="/notifications">
              <ArrowLeft className="h-4 w-4" />
              Back to Notifications
            </Link>
          </Button>
          <h1 className="text-2xl font-bold">
            {isLocked && template ? `Send “${template.name}”` : "Send notification"}
          </h1>
          <p className="text-sm text-muted-foreground">
            {isLocked && template
              ? `Send the ${template.type} template to your audience.`
              : "Write a one-off notification or send an active template with its variables."}
          </p>
        </div>
        <div className="flex gap-2">
          <Button asChild type="button" variant="outline">
            <Link href="/notifications">Cancel</Link>
          </Button>
          <Button type="submit" disabled={busy}>
            {isSending || isUploadingImage ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
            {isUploadingImage
              ? "Uploading image…"
              : scheduledAt
                ? "Schedule notification"
                : "Send notification"}
          </Button>
        </div>
      </div>

      {!isLocked && (
        <Tabs
          value={sendMode}
          onValueChange={(value) => {
            setSendMode(value as SendMode);
            setErrors({});
          }}
        >
          <TabsList className="grid w-full grid-cols-2 sm:w-80">
            <TabsTrigger value="CUSTOM">Custom</TabsTrigger>
            <TabsTrigger value="TEMPLATE">Template</TabsTrigger>
          </TabsList>
        </Tabs>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(340px,.85fr)]">
        <div className="space-y-6">
          {!isTemplateMode ? (
            <Card>
              <CardHeader>
                <CardTitle>Notification</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-5">
                <FormField label="Title" error={errors.title} required>
                  <Input
                    value={customTitle}
                    maxLength={190}
                    placeholder="Flash sale"
                    onChange={(event) => setCustomTitle(event.target.value)}
                  />
                </FormField>
                <FormField label="Body" error={errors.body} required>
                  <Textarea
                    value={customBody}
                    maxLength={4000}
                    rows={4}
                    placeholder="New arrivals are live."
                    onChange={(event) => setCustomBody(event.target.value)}
                  />
                </FormField>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardHeader>
                <CardTitle>
                  {isLocked && template
                    ? `Template · ${template.name} (${template.type})`
                    : "Template"}
                </CardTitle>
              </CardHeader>
              <CardContent className="grid gap-5">
                {!isLocked && (
                  <FormField label="Choose a template" error={errors.template}>
                    <Select
                      value={selectedTemplateId}
                      disabled={isLoadingTemplate}
                      onValueChange={(value) => {
                        setSelectedTemplateId(value);
                        setErrors({});
                        void selectTemplate(value);
                      }}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Choose a template" />
                      </SelectTrigger>
                      <SelectContent>
                        {templateOptions.map((option) => (
                          <SelectItem key={option.id} value={option.id}>
                            {option.name} ({option.type})
                          </SelectItem>
                        ))}
                        {templatePage < templatePages ? (
                          <div
                            className="px-1 py-1"
                            onPointerDown={(event) => event.stopPropagation()}
                          >
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="w-full"
                              disabled={isLoadingTemplates}
                              onClick={() =>
                                void loadTemplates(templatePage + 1, true)
                              }
                            >
                              {isLoadingTemplates && (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              )}
                              Load more
                            </Button>
                          </div>
                        ) : null}
                      </SelectContent>
                    </Select>
                  </FormField>
                )}

                {templateError ? (
                  <p className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">
                    {templateError}
                  </p>
                ) : null}

                {isLoadingTemplate && !template ? (
                  <div className="flex items-center justify-center rounded-lg border p-8">
                    <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                  </div>
                ) : template ? (
                  <div className="space-y-3 rounded-lg border bg-muted/30 p-4">
                    <div>
                      <p className="text-xs font-medium uppercase text-muted-foreground">
                        Title template
                      </p>
                      <p className="text-muted-foreground">
                        <TemplatePreviewText
                          text={template.titleTemplate}
                          variables={variableValues}
                        />
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-medium uppercase text-muted-foreground">
                        Body template
                      </p>
                      <p className="whitespace-pre-wrap text-sm text-muted-foreground">
                        <TemplatePreviewText
                          text={template.bodyTemplate}
                          variables={variableValues}
                        />
                      </p>
                    </div>
                  </div>
                ) : null}

                {variableNames.length ? (
                  <div className="space-y-3">
                    <Label>Variables</Label>
                    <div className="grid gap-4 sm:grid-cols-2">
                      {variableNames.map((variable) => (
                        <FormField
                          key={variable}
                          label={variable}
                          className="[&_label]:font-mono [&_label]:text-xs"
                        >
                          <Input
                            value={variableValues[variable] ?? ""}
                            placeholder={`Value for ${variable}`}
                            onChange={(event) => {
                              const { value } = event.target;
                              setVariableValues((current) => ({
                                ...current,
                                [variable]: value,
                              }));
                            }}
                          />
                        </FormField>
                      ))}
                    </div>
                    {errors.variables ? (
                      <p className="text-xs font-medium text-destructive">
                        {errors.variables}
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle>Delivery</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-5 sm:grid-cols-2">
              <FormField label="Audience">
                <Select
                  value={targetType}
                  onValueChange={(value) => {
                    setTargetType(value as TargetType);
                    setErrors((current) => {
                      const { targetIds, ...rest } = current;
                      return rest;
                    });
                  }}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(targetLabels).map(([value, label]) => (
                      <SelectItem key={value} value={value}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
              <FormField
                label="Schedule for (optional)"
                error={errors.scheduledAt}
              >
                <Input
                  type="datetime-local"
                  value={scheduledAt}
                  min={toDatetimeLocalValue(new Date())}
                  onChange={(event) => setScheduledAt(event.target.value)}
                />
                <p className="text-xs text-muted-foreground">
                  Leave it empty to send 5 seconds from now.
                </p>
              </FormField>
              {targetType === "SELECTIVE_USER" ? (
                <FormField
                  label="Customers"
                  error={errors.targetIds}
                  required
                  className="sm:col-span-2"
                >
                  <CustomerPicker
                    selected={targetCustomers}
                    onChange={(customers) => {
                      setTargetCustomers(customers);
                      setErrors((current) => {
                        const { targetIds, ...rest } = current;
                        return customers.length ? rest : current;
                      });
                    }}
                  />
                </FormField>
              ) : null}
            </CardContent>
          </Card>
        </div>

        <Card className="self-start">
          <CardHeader>
            <CardTitle>Image</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {isTemplateMode ? (
              template ? (
                <>
                  <p className="text-xs text-muted-foreground">
                    Pick an image already saved to this template, or upload a new
                    one. A new upload is saved to this template once the
                    notification is sent.
                  </p>
                  {isLoadingMedia ? (
                    <div className="flex items-center justify-center rounded-lg border border-dashed p-6">
                      <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                    </div>
                  ) : templateMedia.length ? (
                    <div className="flex flex-wrap gap-2">
                      {templateMedia.map((item) => {
                        const active = item.mediaId === selectedMediaId;
                        return (
                          <button
                            key={item.mediaId}
                            type="button"
                            onClick={() => setSelectedMediaId(item.mediaId)}
                            aria-pressed={active}
                            title={active ? "Selected" : "Use this image"}
                            className={`relative h-12 w-12 overflow-hidden rounded-md border-2 transition-colors ${
                              active
                                ? "border-primary"
                                : "border-transparent hover:border-primary/40"
                            }`}
                          >
                            <img
                              src={item.imageUrl}
                              alt="Template image"
                              className="h-full w-full object-cover"
                            />
                            {active ? (
                              <span className="absolute right-0.5 top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-primary text-primary-foreground shadow">
                                <Check className="h-2.5 w-2.5" />
                              </span>
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="rounded-lg border border-dashed p-3 text-xs text-muted-foreground">
                      This template has no images yet. Upload one to use it for
                      this notification; it stays available for the next send.
                    </p>
                  )}
                  <MediaUploadTile
                    uploading={isUploadingMedia}
                    onSelect={(file) => void uploadTemplateMedia(file)}
                  />
                  {selectedMediaId ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setSelectedMediaId("")}
                    >
                      Clear selection
                    </Button>
                  ) : null}
                </>
              ) : (
                <p className="rounded-lg border border-dashed p-3 text-xs text-muted-foreground">
                  Choose a template to see its images.
                </p>
              )
            ) : (
              <div className="space-y-2">
                <div className="flex items-center gap-3 rounded-lg border border-dashed p-3">
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted">
                    {customMediaUrl ? (
                      <img
                        src={customMediaUrl}
                        alt="Notification image preview"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <ImageIcon className="h-5 w-5 text-muted-foreground" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      asChild
                      disabled={isUploadingCustomMedia}
                    >
                      <label htmlFor="custom-media" className="cursor-pointer gap-1.5">
                        {isUploadingCustomMedia ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Upload className="h-3.5 w-3.5" />
                        )}
                        {isUploadingCustomMedia
                          ? "Uploading..."
                          : customMediaId
                            ? "Replace image"
                            : "Choose image"}
                      </label>
                    </Button>
                    <input
                      id="custom-media"
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      disabled={isUploadingCustomMedia}
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (file) void uploadCustomMedia(file);
                        event.target.value = "";
                      }}
                    />
                    <p className="mt-1 text-xs text-muted-foreground">
                      JPG, PNG or WebP. Large images are compressed automatically.
                    </p>
                  </div>
                </div>
                {customMediaId ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      if (customMediaUrl.startsWith("blob:")) {
                        URL.revokeObjectURL(customMediaUrl);
                      }
                      setCustomMediaId("");
                      setCustomMediaUrl("");
                    }}
                  >
                    Remove image
                  </Button>
                ) : null}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </form>
  );
}

/**
 * Searchable customer multi-select for a SELECTIVE_USER send. Queries
 * v1/users/customers as the operator types, and a picked customer is held as a
 * chip so the search box can be cleared and reused for the next one.
 */
function CustomerPicker({
  selected,
  onChange,
}: {
  selected: CustomerOption[];
  onChange: (customers: CustomerOption[]) => void;
}) {
  const { toast } = useToast();
  const [search, setSearch] = useState("");
  const [options, setOptions] = useState<CustomerOption[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const loadCustomers = useCallback(
    async (searchQuery: string) => {
      setIsLoading(true);
      try {
        const params = new URLSearchParams({
          page: "1",
          itemPerPage: String(CUSTOMER_PAGE_SIZE),
          sortBy: "createdAt",
          order: "desc",
        });
        const trimmed = searchQuery.trim();
        if (trimmed) params.set("search", trimmed);
        const response = await apiFetchDeduped(
          `${API_ROUTES.users.base}/customers?${params.toString()}`,
        );
        const data = await response.json().catch(() => ({}));
        if (!response.ok)
          throw new Error(messageOf(data, "Unable to search customers"));
        const result = data?.data || data;
        const list: CustomerOption[] = Array.isArray(result?.customers)
          ? result.customers
              .map((item: any) => ({
                id: item?.id || item?._id || "",
                name: item?.name || item?.fullName || "Unnamed customer",
                countryCode: item?.countryCode || "",
                mobileNumber: item?.mobileNumber || item?.phone || "",
              }))
              .filter((item: CustomerOption) => Boolean(item.id))
          : [];
        setOptions(list);
      } catch (error) {
        setOptions([]);
        toast({
          title: "Unable to search customers",
          description:
            error instanceof Error ? error.message : "Please try again.",
          variant: "destructive",
        });
      } finally {
        setIsLoading(false);
      }
    },
    [toast],
  );

  // The list is only fetched while the dropdown is open, so switching to a
  // selective audience does not fire a request before the field is used.
  useEffect(() => {
    if (!isOpen) return;
    const timer = window.setTimeout(
      () => void loadCustomers(search),
      CUSTOMER_SEARCH_DEBOUNCE_MS,
    );
    return () => window.clearTimeout(timer);
  }, [isOpen, search, loadCustomers]);

  // A click outside the field closes the list and keeps whatever was typed, so
  // the search can be picked back up where it left off.
  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node))
        setIsOpen(false);
    };
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [isOpen]);

  // Choosing a customer clears the field and closes the list, matching a
  // single step search and pick.
  const addCustomer = (customer: CustomerOption) => {
    if (!selected.some((item) => item.id === customer.id))
      onChange([...selected, customer]);
    setSearch("");
    setIsOpen(false);
  };

  const removeCustomer = (customerId: string) =>
    onChange(selected.filter((item) => item.id !== customerId));

  const alreadyPicked = (customerId: string) =>
    selected.some((item) => item.id === customerId);

  return (
    <div className="space-y-3">
      <div ref={containerRef} className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={search}
          onFocus={() => setIsOpen(true)}
          onChange={(event) => {
            setSearch(event.target.value);
            setIsOpen(true);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") setIsOpen(false);
          }}
          placeholder="Search customers by name or mobile number"
          className="pl-9"
          role="combobox"
          aria-expanded={isOpen}
          aria-controls="customer-picker-list"
          autoComplete="off"
        />
        {isOpen ? (
          <div
            id="customer-picker-list"
            role="listbox"
            className="absolute z-50 mt-1 max-h-60 w-full overflow-y-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-md"
          >
            {isLoading ? (
              <div className="flex items-center gap-2 px-3 py-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                Searching customers…
              </div>
            ) : options.length ? (
              options.map((customer) => {
                const picked = alreadyPicked(customer.id);
                return (
                  <button
                    key={customer.id}
                    type="button"
                    role="option"
                    aria-selected={picked}
                    onClick={() => addCustomer(customer)}
                    className="flex w-full items-center justify-between gap-3 rounded-sm px-3 py-2 text-left text-sm hover:bg-accent hover:text-accent-foreground"
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-medium">
                        {customer.name}
                      </span>
                      {customer.mobileNumber ? (
                        <span className="block truncate text-xs text-muted-foreground">
                          {customer.countryCode}
                          {formatAdminPhone(customer.mobileNumber, "-")}
                        </span>
                      ) : null}
                    </span>
                    {picked ? (
                      <Check className="h-4 w-4 shrink-0 text-primary" />
                    ) : null}
                  </button>
                );
              })
            ) : (
              <div className="px-3 py-2 text-sm text-muted-foreground">
                No customers found.
              </div>
            )}
          </div>
        ) : null}
      </div>

      {selected.length ? (
        <div className="flex flex-wrap gap-2">
          {selected.map((customer) => (
            <Badge
              key={customer.id}
              variant="outline"
              className="h-auto gap-1.5 py-1 pl-2.5"
            >
              <span className="font-medium">{customer.name}</span>
              {customer.mobileNumber ? (
                <span className="text-muted-foreground">
                  {customer.countryCode}
                  {formatAdminPhone(customer.mobileNumber, "-")}
                </span>
              ) : null}
              <button
                type="button"
                onClick={() => removeCustomer(customer.id)}
                aria-label={`Remove ${customer.name}`}
                className="rounded-full p-0.5 hover:bg-accent hover:text-accent-foreground"
              >
                <X className="h-3 w-3" />
              </button>
            </Badge>
          ))}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">
          No customers picked yet. Search above to add one.
        </p>
      )}
    </div>
  );
}

function MediaUploadTile({
  uploading,
  onSelect,
}: {
  uploading: boolean;
  onSelect: (file: File) => void;
}) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className="w-full border-dashed"
      asChild
      disabled={uploading}
    >
      <label htmlFor="template-media" className="cursor-pointer gap-1.5">
        {uploading ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <Upload className="h-3.5 w-3.5" />
        )}
        {uploading ? "Uploading…" : "Upload new image"}
        <input
          id="template-media"
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          disabled={uploading}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) onSelect(file);
            event.target.value = "";
          }}
        />
      </label>
    </Button>
  );
}

function FormField({
  label,
  error,
  required,
  className = "",
  children,
}: {
  label: string;
  error?: string;
  required?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={`space-y-2 ${className}`}>
      <Label>
        {label}
        {required ? <span className="text-destructive"> *</span> : null}
      </Label>
      {children}
      {error ? (
        <p className="text-xs font-medium text-destructive">{error}</p>
      ) : null}
    </div>
  );
}
