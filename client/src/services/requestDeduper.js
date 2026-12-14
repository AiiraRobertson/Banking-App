export function sharePendingRequest(pendingRequests, key, createRequest) {
  const pending = pendingRequests.get(key);
  if (pending) return pending;

  const request = createRequest().finally(() => {
    if (pendingRequests.get(key) === request) pendingRequests.delete(key);
  });
  pendingRequests.set(key, request);
  return request;
}
