// Only the read-only attendance requests can retry. Do not retry authorization or input errors.
export async function fetchAttendance(url: string, current: () => boolean) {
  const get = () => fetch(url, { method: "GET", cache: "no-store" });
  try {
    const response = await get();
    if (!current() || ![502, 503, 504].includes(response.status)) return response;
  } catch (error) {
    if (!current() || !(error instanceof TypeError)) throw error;
  }
  return get();
}
