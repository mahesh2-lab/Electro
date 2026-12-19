export const PROJECT_LICENSES = ["ALL_RIGHTS_RESERVED", "CC_BY_4_0", "CC_BY_SA_4_0", "CC0"] as const;
export type ProjectLicense = (typeof PROJECT_LICENSES)[number];
export const licenseLabels: Record<ProjectLicense, string> = {
  ALL_RIGHTS_RESERVED: "All rights reserved", CC_BY_4_0: "CC BY 4.0", CC_BY_SA_4_0: "CC BY-SA 4.0", CC0: "CC0 1.0",
};
export const licenseUrls: Partial<Record<ProjectLicense, string>> = {
  CC_BY_4_0: "https://creativecommons.org/licenses/by/4.0/", CC_BY_SA_4_0: "https://creativecommons.org/licenses/by-sa/4.0/", CC0: "https://creativecommons.org/publicdomain/zero/1.0/",
};
export function isProjectLicense(value: unknown): value is ProjectLicense {
  return PROJECT_LICENSES.some(license => license === value);
}
export function canRemix(value: unknown) { return isProjectLicense(value) && value !== "ALL_RIGHTS_RESERVED"; }
export function canPublishWithLicense(current: ProjectLicense, next: ProjectLicense) {
  return current === "ALL_RIGHTS_RESERVED" || current === next;
}
export const reportReasons = ["COPYRIGHT", "PRIVATE_DATA", "HARMFUL_CONTENT", "SPAM", "OTHER"] as const;
