"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import {
  FileText,
  Loader2,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Send,
  Trash2,
} from "lucide-react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { apiFetch, apiFetchDeduped } from "@/lib/api-client";
import { API_ROUTES } from "@/lib/api-routes";
import { formatDisplayDateTime } from "@/lib/date";
import { TablePagination } from "@/components/table-pagination";
import { NotificationDeviceCard } from "@/components/notification-device-card";
import { useFilterPrefs } from "@/hooks/use-filter-prefs";

type TargetType = "BROADCAST" | "ALL_LOGGEDIN_USER" | "SELECTIVE_USER";
type NotificationStatus =
  | "PENDING"
  | "PROCESSING"
  | "SENT"
  | "PARTIAL"
  | "FAILED";

interface NotificationTemplate {
  id: string;
  name: string;
  type: string;
  titleTemplate: string;
  bodyTemplate: string;
  imageUrlTemplate?: string | null;
  dataTemplate?: Record<string, unknown> | null;
  variableNames?: string[];
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

interface NotificationHistoryItem {
  id: string;
  title: string;
  body: string;
  type: string;
  targetType: TargetType;
  targetId?: string | null;
  status: NotificationStatus;
  scheduledAt?: string | null;
  sentAt?: string | null;
  createdAt?: string;
  templateId?: string | null;
  template?: { id?: string; name?: string } | null;
  _count?: { deliveries?: number };
}

const defaultTemplateForm = {
  name: "",
  type: "",
  titleTemplate: "",
  bodyTemplate: "",
  isActive: true,
};

const statusClass: Record<NotificationStatus, string> = {
  PENDING: "border-amber-200 bg-amber-50 text-amber-700",
  PROCESSING: "border-blue-200 bg-blue-50 text-blue-700",
  SENT: "border-emerald-200 bg-emerald-50 text-emerald-700",
  PARTIAL: "border-orange-200 bg-orange-50 text-orange-700",
  FAILED: "border-red-200 bg-red-50 text-red-700",
};

const targetLabels: Record<TargetType, string> = {
  BROADCAST: "Broadcast",
  ALL_LOGGEDIN_USER: "All Logged In Users",
  SELECTIVE_USER: "Selective User",
};

const formatDate = (value?: string | null) => formatDisplayDateTime(value);

const unwrapTemplate = (data: any): NotificationTemplate =>
  data?.template || data?.data || data;

const TEMPLATE_VARIABLE_PATTERN = /\{\{\s*([A-Za-z0-9_.-]+)\s*\}\}/g;

// Variables are collected in order of first appearance: title first, then body.
const extractTemplateVariables = (...templates: string[]) => {
  const names: string[] = [];
  templates.forEach((template) => {
    for (const match of template.matchAll(TEMPLATE_VARIABLE_PATTERN)) {
      const name = match[1];
      if (name && !names.includes(name)) names.push(name);
    }
  });
  return names;
};

// The custom data payload is generated from the template text, so every
// variable used in the title or body is sent as a key holding its placeholder.
const buildDataTemplate = (
  titleTemplate: string,
  bodyTemplate: string,
): Record<string, string> =>
  extractTemplateVariables(titleTemplate, bodyTemplate).reduce<Record<string, string>>(
    (data, name) => {
      data[name] = `{{${name}}}`;
      return data;
    },
    {},
  );

export default function NotificationsPage() {
  const { toast } = useToast();
  const route = "/notifications";
  const [templates, setTemplates] = useState<NotificationTemplate[]>([]);
  const [templatesLoading, setTemplatesLoading] = useState(true);
  const [templateSearch, setTemplateSearch] = useFilterPrefs(route, "templateSearch", "");
  const [templateTypeFilter, setTemplateTypeFilter] = useFilterPrefs(route, "templateTypeFilter", "");
  const [templateActiveFilter, setTemplateActiveFilter] = useFilterPrefs<
    "all" | "true" | "false"
  >(route, "templateActiveFilter", "all");
  const [templatePage, setTemplatePage] = useFilterPrefs(route, "templatePage", 1);
  const [templatePageSize, setTemplatePageSize] = useFilterPrefs(route, "templatePageSize", 10);
  const [templatePages, setTemplatePages] = useState(1);
  const [templateTotal, setTemplateTotal] = useState(0);
  const [isTemplateDialogOpen, setIsTemplateDialogOpen] = useState(false);
  const [templateToEdit, setTemplateToEdit] =
    useState<NotificationTemplate | null>(null);
  const [templateForm, setTemplateForm] = useState(defaultTemplateForm);
  const [templateErrors, setTemplateErrors] = useState<Record<string, string>>(
    {},
  );
  const [isSavingTemplate, setIsSavingTemplate] = useState(false);
  const [templateToDelete, setTemplateToDelete] =
    useState<NotificationTemplate | null>(null);

  const [history, setHistory] = useState<NotificationHistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyPage, setHistoryPage] = useFilterPrefs(route, "historyPage", 1);
  const [historyPageSize, setHistoryPageSize] = useFilterPrefs(route, "historyPageSize", 10);
  const [historyPages, setHistoryPages] = useState(1);
  const [historyTotal, setHistoryTotal] = useState(0);
  const [historyStatus, setHistoryStatus] = useFilterPrefs<
    "all" | NotificationStatus
  >(route, "historyStatus", "all");
  const [historyTarget, setHistoryTarget] = useFilterPrefs(route, "historyTarget", "all" as "all" | TargetType);
  const [historyType, setHistoryType] = useFilterPrefs(route, "historyType", "");

  const loadTemplates = useCallback(async () => {
    setTemplatesLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(templatePage),
        itemPerPage: String(templatePageSize),
      });
      if (templateSearch.trim()) params.set("search", templateSearch.trim());
      if (templateTypeFilter.trim())
        params.set("type", templateTypeFilter.trim().toUpperCase());
      if (templateActiveFilter !== "all")
        params.set("isActive", templateActiveFilter);
      const response = await apiFetchDeduped(
        `${API_ROUTES.notifications.base}/templates?${params.toString()}`,
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(
          data?.message ||
            data?.error ||
            "Unable to load notification templates",
        );
      const result = data?.data || data;
      setTemplates(Array.isArray(result?.templates) ? result.templates : []);
      setTemplatePages(Math.max(1, Number(result?.pages) || 1));
      setTemplateTotal(
        Number(result?.total || result?.pagination?.totalItems) || 0,
      );
    } catch (error) {
      setTemplates([]);
      setTemplatePages(1);
      setTemplateTotal(0);
      toast({
        title: "Unable to load templates",
        description:
          error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setTemplatesLoading(false);
    }
  }, [
    templateActiveFilter,
    templatePage,
    templatePageSize,
    templateSearch,
    templateTypeFilter,
    toast,
  ]);

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(historyPage),
        itemPerPage: String(historyPageSize),
      });
      if (historyStatus !== "all") params.set("status", historyStatus);
      if (historyTarget !== "all") params.set("targetType", historyTarget);
      if (historyType.trim())
        params.set("type", historyType.trim().toUpperCase());
      const response = await apiFetchDeduped(
        `${API_ROUTES.notifications.base}/history?${params.toString()}`,
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(
          data?.message || data?.error || "Unable to load notification history",
        );
      const result = data?.data || data;
      setHistory(
        Array.isArray(result?.notifications) ? result.notifications : [],
      );
      setHistoryPages(Math.max(1, Number(result?.pages) || 1));
      setHistoryTotal(
        Number(result?.total || result?.pagination?.totalItems) || 0,
      );
    } catch (error) {
      setHistory([]);
      setHistoryPages(1);
      setHistoryTotal(0);
      toast({
        title: "Unable to load history",
        description:
          error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setHistoryLoading(false);
    }
  }, [
    historyPage,
    historyPageSize,
    historyStatus,
    historyTarget,
    historyType,
    toast,
  ]);

  useEffect(() => {
    void loadTemplates();
  }, [loadTemplates]);
  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);
  useEffect(() => {
    setTemplatePage(1);
  }, [templateActiveFilter, templateSearch, templateTypeFilter]);
  useEffect(() => {
    setHistoryPage(1);
  }, [historyStatus, historyTarget, historyType]);

  // Mirrors the custom data payload that will be generated on save.
  const templateVariableNames = useMemo(
    () =>
      extractTemplateVariables(
        templateForm.titleTemplate,
        templateForm.bodyTemplate,
      ),
    [templateForm.titleTemplate, templateForm.bodyTemplate],
  );

  const openCreateTemplate = () => {
    setTemplateToEdit(null);
    setTemplateForm(defaultTemplateForm);
    setTemplateErrors({});
    setIsTemplateDialogOpen(true);
  };

  const openEditTemplate = async (template: NotificationTemplate) => {
    setTemplateErrors({});
    setTemplateToEdit(template);
    setIsTemplateDialogOpen(true);
    try {
      const response = await apiFetchDeduped(
        `${API_ROUTES.notifications.base}/templates/${encodeURIComponent(template.id)}`,
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(
          data?.message || data?.error || "Unable to load template",
        );
      const detail = unwrapTemplate(data);
      setTemplateToEdit(detail);
      setTemplateForm({
        name: detail.name || "",
        type: detail.type || "",
        titleTemplate: detail.titleTemplate || "",
        bodyTemplate: detail.bodyTemplate || "",
        isActive: detail.isActive !== false,
      });
    } catch (error) {
      setIsTemplateDialogOpen(false);
      toast({
        title: "Unable to load template",
        description:
          error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    }
  };

  const validateTemplate = () => {
    const errors: Record<string, string> = {};
    const type = templateForm.type.trim().toUpperCase();
    if (templateForm.name.trim().length < 2)
      errors.name = "Template name must be at least 2 characters.";
    if (!/^[A-Z][A-Z0-9_]*$/.test(type))
      errors.type =
        "Use uppercase letters, numbers, and underscores; start with a letter.";
    if (!templateForm.titleTemplate.trim())
      errors.titleTemplate = "Title template is required.";
    else if (templateForm.titleTemplate.length > 190)
      errors.titleTemplate = "Title may not exceed 190 characters.";
    if (!templateForm.bodyTemplate.trim())
      errors.bodyTemplate = "Body template is required.";
    else if (templateForm.bodyTemplate.length > 4000)
      errors.bodyTemplate = "Body may not exceed 4000 characters.";
    setTemplateErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const saveTemplate = async (event: FormEvent) => {
    event.preventDefault();
    if (!validateTemplate()) return;
    setIsSavingTemplate(true);
    try {
      const titleTemplate = templateForm.titleTemplate.trim();
      const bodyTemplate = templateForm.bodyTemplate.trim();
      const dataTemplate = buildDataTemplate(titleTemplate, bodyTemplate);
      const hasVariables = Object.keys(dataTemplate).length > 0;
      const payload = {
        name: templateForm.name.trim(),
        type: templateForm.type.trim().toUpperCase(),
        titleTemplate,
        bodyTemplate,
        isActive: templateForm.isActive,
        ...(templateToEdit
          ? {
              // Images are no longer supported, so an existing one is cleared.
              imageUrlTemplate: null,
              dataTemplate: hasVariables ? dataTemplate : null,
            }
          : hasVariables
            ? { dataTemplate }
            : {}),
      };
      const url = templateToEdit
        ? `${API_ROUTES.notifications.base}/templates/${encodeURIComponent(templateToEdit.id)}`
        : `${API_ROUTES.notifications.base}/templates`;
      const response = await apiFetch(url, {
        method: templateToEdit ? "PATCH" : "POST",
        body: JSON.stringify(payload),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(
          data?.message ||
            data?.error ||
            "Unable to save notification template",
        );
      toast({
        title: templateToEdit ? "Template updated" : "Template created",
        description: "The notification template is ready to use.",
      });
      setIsTemplateDialogOpen(false);
      await loadTemplates();
    } catch (error) {
      toast({
        title: "Unable to save template",
        description:
          error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsSavingTemplate(false);
    }
  };

  const deleteTemplate = async () => {
    if (!templateToDelete) return;
    try {
      const response = await apiFetch(
        `${API_ROUTES.notifications.base}/templates/${encodeURIComponent(templateToDelete.id)}`,
        { method: "DELETE" },
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(
          data?.message ||
            data?.error ||
            "Unable to delete notification template",
        );
      toast({
        title: "Template deleted",
        description: "The template is no longer available for sending.",
      });
      setTemplateToDelete(null);
      await loadTemplates();
    } catch (error) {
      toast({
        title: "Unable to delete template",
        description:
          error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Notifications</h1>
          <p className="text-muted-foreground">
            Create reusable push templates and send campaigns to customers.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={openCreateTemplate}>
            <Plus className="h-4 w-4" />
            New template
          </Button>
          <Button asChild>
            <Link href="/notifications/send">
              <Send className="h-4 w-4" />
              Send notification
            </Link>
          </Button>
        </div>
      </div>

      <NotificationDeviceCard />

      <Card>
        <CardHeader className="gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Notification templates</CardTitle>
            <CardDescription>
              Use placeholders such as {"{{customerName}}"}; required variables
              are extracted by the API.
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Input
              className="w-52"
              placeholder="Search templates"
              value={templateSearch}
              onChange={(event) => setTemplateSearch(event.target.value)}
            />
            <Input
              className="w-32"
              placeholder="Type e.g. OFFER"
              value={templateTypeFilter}
              onChange={(event) =>
                setTemplateTypeFilter(
                  event.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, ""),
                )
              }
            />
            <Select
              value={templateActiveFilter}
              onValueChange={(value: "all" | "true" | "false") =>
                setTemplateActiveFilter(value)
              }
            >
              <SelectTrigger className="w-32">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All states</SelectItem>
                <SelectItem value="true">Active</SelectItem>
                <SelectItem value="false">Inactive</SelectItem>
              </SelectContent>
            </Select>
            <Button
              variant="outline"
              size="icon"
              onClick={() => void loadTemplates()}
              disabled={templatesLoading}
              aria-label="Refresh templates"
            >
              <RefreshCw
                className={`h-4 w-4 ${templatesLoading ? "animate-spin" : ""}`}
              />
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Template</TableHead>
                  <TableHead>Push title</TableHead>
                  <TableHead>Variables</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Updated</TableHead>
                  <TableHead className="w-12" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {templatesLoading ? (
                  <LoadingRow columns={6} />
                ) : templates.length ? (
                  templates.map((template) => (
                    <TableRow key={template.id}>
                      <TableCell>
                        <p className="font-medium">{template.name}</p>
                        <p className="mt-0.5 font-mono text-xs text-muted-foreground">
                          {template.type}
                        </p>
                      </TableCell>
                      <TableCell className="max-w-72 truncate">
                        {template.titleTemplate}
                      </TableCell>
                      <TableCell>
                        {template.variableNames?.length ? (
                          <div className="flex flex-wrap gap-1">
                            {template.variableNames.map((variable) => (
                              <Badge variant="secondary" key={variable}>
                                {variable}
                              </Badge>
                            ))}
                          </div>
                        ) : (
                          "—"
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={
                            template.isActive
                              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                              : "border-slate-200 bg-slate-50 text-slate-600"
                          }
                        >
                          {template.isActive ? "Active" : "Inactive"}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {formatDate(template.updatedAt || template.createdAt)}
                      </TableCell>
                      <TableCell>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={`Actions for ${template.name}`}
                            >
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem
                              onClick={() => void openEditTemplate(template)}
                            >
                              <FileText className="h-4 w-4" />
                              Edit
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              asChild
                              disabled={!template.isActive}
                            >
                              <Link
                                href={`/notifications/send?templateId=${encodeURIComponent(template.id)}`}
                              >
                                <Send className="h-4 w-4" />
                                Send with this template
                              </Link>
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              className="text-destructive focus:text-destructive"
                              onClick={() => setTemplateToDelete(template)}
                            >
                              <Trash2 className="h-4 w-4" />
                              Delete
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <EmptyRow
                    columns={6}
                    message="No notification templates found."
                  />
                )}
              </TableBody>
            </Table>
          </div>
          <TablePagination
            page={templatePage}
            totalItems={templateTotal || templatePages * templatePageSize}
            pageSize={templatePageSize}
            onPageChange={setTemplatePage}
            onPageSizeChange={setTemplatePageSize}
            itemLabel="templates"
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Send history</CardTitle>
            <CardDescription>
              Queue and delivery status from the server-side notification
              history.
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Select
              value={historyStatus}
              onValueChange={(value: "all" | NotificationStatus) =>
                setHistoryStatus(value)
              }
            >
              <SelectTrigger className="w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                {Object.keys(statusClass).map((status) => (
                  <SelectItem key={status} value={status}>
                    {status}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={historyTarget}
              onValueChange={(value: "all" | TargetType) =>
                setHistoryTarget(value)
              }
            >
              <SelectTrigger className="w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All audiences</SelectItem>
                {Object.entries(targetLabels).map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input
              className="w-32"
              placeholder="Type e.g. OFFER"
              value={historyType}
              onChange={(event) => setHistoryType(event.target.value)}
            />
            <Button
              variant="outline"
              size="icon"
              onClick={() => void loadHistory()}
              disabled={historyLoading}
              aria-label="Refresh history"
            >
              <RefreshCw
                className={`h-4 w-4 ${historyLoading ? "animate-spin" : ""}`}
              />
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Notification</TableHead>
                  <TableHead>Template / type</TableHead>
                  <TableHead>Audience</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Deliveries</TableHead>
                  <TableHead>Date</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {historyLoading ? (
                  <LoadingRow columns={6} />
                ) : history.length ? (
                  history.map((notification) => (
                    <TableRow key={notification.id}>
                      <TableCell className="max-w-80">
                        <p className="truncate font-medium">
                          {notification.title}
                        </p>
                        <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
                          {notification.body}
                        </p>
                      </TableCell>
                      <TableCell>
                        <p>
                          {templates.find(
                            (template) =>
                              template.id === notification.templateId,
                          )?.name ||
                            notification.template?.name ||
                            "—"}
                        </p>
                        <p className="font-mono text-xs text-muted-foreground">
                          {notification.type}
                        </p>
                      </TableCell>
                      <TableCell>
                        <p>
                          {targetLabels[notification.targetType] ||
                            notification.targetType}
                        </p>
                        {notification.targetId && (
                          <p
                            className="max-w-32 truncate font-mono text-xs text-muted-foreground"
                            title={notification.targetId}
                          >
                            {notification.targetId}
                          </p>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={statusClass[notification.status] || ""}
                        >
                          {notification.status}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {notification._count?.deliveries ?? "—"}
                      </TableCell>
                      <TableCell>
                        {formatDate(
                          notification.sentAt ||
                            notification.scheduledAt ||
                            notification.createdAt,
                        )}
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <EmptyRow
                    columns={6}
                    message="No notification history found."
                  />
                )}
              </TableBody>
            </Table>
          </div>
          <TablePagination
            page={historyPage}
            totalItems={historyTotal || historyPages * historyPageSize}
            pageSize={historyPageSize}
            onPageChange={setHistoryPage}
            onPageSizeChange={setHistoryPageSize}
            itemLabel="notifications"
          />
        </CardContent>
      </Card>

      <Dialog
        open={isTemplateDialogOpen}
        onOpenChange={setIsTemplateDialogOpen}
      >
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
          <form onSubmit={saveTemplate}>
            <DialogHeader>
              <DialogTitle>
                {templateToEdit
                  ? "Edit notification template"
                  : "New notification template"}
              </DialogTitle>
              <DialogDescription>
                Variables use double braces, for example {"{{couponCode}}"}.
                Custom data is generated from the title and body variables.
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-5 sm:grid-cols-2">
              <FormField label="Template name" error={templateErrors.name}>
                <Input
                  value={templateForm.name}
                  maxLength={120}
                  onChange={(event) =>
                    setTemplateForm((form) => ({
                      ...form,
                      name: event.target.value,
                    }))
                  }
                />
              </FormField>
              <FormField label="Type" error={templateErrors.type}>
                <Input
                  value={templateForm.type}
                  maxLength={80}
                  // placeholder="OFFER"
                  onChange={(event) =>
                    setTemplateForm((form) => ({
                      ...form,
                      type: event.target.value
                        .toUpperCase()
                        .replace(/[^A-Z0-9_]/g, ""),
                    }))
                  }
                />
              </FormField>
              <FormField
                label="Push title"
                error={templateErrors.titleTemplate}
                className="sm:col-span-2"
              >
                <Input
                  value={templateForm.titleTemplate}
                  maxLength={190}
                  onChange={(event) =>
                    setTemplateForm((form) => ({
                      ...form,
                      titleTemplate: event.target.value,
                    }))
                  }
                />
              </FormField>
              <FormField
                label="Push body"
                error={templateErrors.bodyTemplate}
                className="sm:col-span-2"
              >
                <Textarea
                  value={templateForm.bodyTemplate}
                  maxLength={4000}
                  rows={4}
                  onChange={(event) =>
                    setTemplateForm((form) => ({
                      ...form,
                      bodyTemplate: event.target.value,
                    }))
                  }
                />
              </FormField>
              <div className="space-y-2 sm:col-span-2">
                <Label>Custom data (generated automatically)</Label>
                <pre className="overflow-x-auto rounded-lg border bg-muted/40 p-3 font-mono text-xs">
                  {templateVariableNames.length
                    ? JSON.stringify(
                        Object.fromEntries(
                          templateVariableNames.map((variable) => [
                            variable,
                            `{{${variable}}}`,
                          ]),
                        ),
                        null,
                        2,
                      )
                    : "{}"}
                </pre>
                <p className="text-xs text-muted-foreground">
                  {templateVariableNames.length
                    ? `Detected ${templateVariableNames.length} variable${templateVariableNames.length > 1 ? "s" : ""} in the title and body: ${templateVariableNames.join(", ")}.`
                    : "Add variables such as {\"{{couponCode}}\"} to the title or body and the custom data is built for you."}
                </p>
              </div>
              <label className="flex items-center gap-2 text-sm font-medium sm:col-span-2">
                <Checkbox
                  checked={templateForm.isActive}
                  onCheckedChange={(checked) =>
                    setTemplateForm((form) => ({
                      ...form,
                      isActive: checked === true,
                    }))
                  }
                />
                Active templates can be used for sending
              </label>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsTemplateDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isSavingTemplate}>
                {isSavingTemplate && (
                  <Loader2 className="h-4 w-4 animate-spin" />
                )}
                {templateToEdit ? "Save changes" : "Create template"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={Boolean(templateToDelete)}
        onOpenChange={(open) => {
          if (!open) setTemplateToDelete(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete template?</AlertDialogTitle>
            <AlertDialogDescription>
              This soft-deletes “{templateToDelete?.name}”. It cannot be used
              for future notifications.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => void deleteTemplate()}
            >
              Delete template
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function FormField({
  label,
  error,
  children,
  className = "",
}: {
  label: string;
  error?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`space-y-2 ${className}`}>
      <Label>{label}</Label>
      {children}
      {error && <p className="text-xs font-medium text-destructive">{error}</p>}
    </div>
  );
}

function LoadingRow({ columns }: { columns: number }) {
  return (
    <TableRow>
      <TableCell colSpan={columns} className="h-28 text-center">
        <Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" />
      </TableCell>
    </TableRow>
  );
}
function EmptyRow({ columns, message }: { columns: number; message: string }) {
  return (
    <TableRow>
      <TableCell
        colSpan={columns}
        className="h-28 text-center text-sm text-muted-foreground"
      >
        {message}
      </TableCell>
    </TableRow>
  );
}
