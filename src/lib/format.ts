export function money(value: number) {
  return new Intl.NumberFormat("es-CL", {
    style: "currency",
    currency: "CLP",
    maximumFractionDigits: 0,
  }).format(value);
}
export function ticketNumber(value: number) {
  return `CC-${String(value).padStart(6, "0")}`;
}
export function reservationNumber(value: number) {
  return `RES-${String(value).padStart(6, "0")}`;
}
export function dateTime(value: string) {
  return new Intl.DateTimeFormat("es-CL", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "America/Santiago",
  }).format(new Date(value));
}
