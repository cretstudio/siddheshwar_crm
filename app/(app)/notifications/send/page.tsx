import { SendNotificationForm } from "./send-notification-form";

// A template id in the query locks the page to that template.
export default async function SendNotificationPage({
  searchParams,
}: {
  searchParams: Promise<{ templateId?: string | string[] }>;
}) {
  const params = await searchParams;
  const templateId = Array.isArray(params?.templateId)
    ? params.templateId[0]
    : params?.templateId;

  return <SendNotificationForm lockedTemplateId={templateId || ""} />;
}
