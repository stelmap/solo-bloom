/**
 * Types and summaries for the automated-test overview. The entries themselves live in
 * the admin-only `admin-tests` backend function, so they are never shipped to other users.
 *
 * The `status` field reflects the last known CI outcome for each suite. Update
 * when CI results change (or wire this file to a JSON artifact emitted by CI).
 *
 * Sections align with the primary product areas surfaced to admins:
 *  Dashboard · Calendar · Client · Services · Finance · Supervision · Platform
 */

export type TestStatus = "passed" | "failed" | "skipped";
export type TestKind = "unit" | "integration" | "e2e";
export type TestSection =
  | "Dashboard"
  | "Calendar"
  | "Client"
  | "Services"
  | "Finance"
  | "Supervision"
  | "Platform";

export interface TestEntry {
  id: string;
  name: string;
  file: string;
  section: TestSection;
  kind: TestKind;
  status: TestStatus;
  cases: number;
  lastRun?: string;
}

export const TEST_SECTIONS: TestSection[] = [
  "Dashboard",
  "Calendar",
  "Client",
  "Services",
  "Finance",
  "Supervision",
  "Platform",
];

export interface SectionSummary {
  section: TestSection;
  total: number;
  passed: number;
  failed: number;
  skipped: number;
  cases: number;
  passRate: number;
}

export function summarizeBySection(entries: TestEntry[]): SectionSummary[] {
  return TEST_SECTIONS.map((section) => {
    const rows = entries.filter((e) => e.section === section);
    const passed = rows.filter((r) => r.status === "passed").length;
    const failed = rows.filter((r) => r.status === "failed").length;
    const skipped = rows.filter((r) => r.status === "skipped").length;
    const cases = rows.reduce((s, r) => s + r.cases, 0);
    const denominator = passed + failed;
    return {
      section,
      total: rows.length,
      passed,
      failed,
      skipped,
      cases,
      passRate: denominator === 0 ? 0 : Math.round((passed / denominator) * 100),
    };
  });
}
