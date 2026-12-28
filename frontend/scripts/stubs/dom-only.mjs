/**
 * Stub for browser-only libraries (html2canvas / jspdf) that touch `document`
 * at import time. Page modules are still type-checked and rendered; only the
 * canvas/PDF dependency is replaced during the SSR smoke test.
 */
const noop = () => ({});
export default noop;
export const jsPDF = noop;
