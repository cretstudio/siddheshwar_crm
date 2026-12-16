export type CancellationDecision = "APPROVE" | "REJECT"

export type CancellationDecisionPayload = {
  decision: CancellationDecision
  remark?: string
}

export function buildCancellationDecisionPayload(
  decision: string,
  remark?: string,
): CancellationDecisionPayload {
  if (decision !== "APPROVE" && decision !== "REJECT") {
    throw new Error("Decision must be APPROVE or REJECT.")
  }

  const normalizedRemark = remark?.trim() || ""
  if (normalizedRemark.length > 2000) {
    throw new Error("Remark must contain at most 2000 characters.")
  }

  return {
    decision,
    ...(normalizedRemark ? { remark: normalizedRemark } : {}),
  }
}

export function cancellationDecisionEndpoint(orderId: string) {
  return `/v1/orders/admin/${encodeURIComponent(orderId)}/cancellation-decision`
}
