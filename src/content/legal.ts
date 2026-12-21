import { LEGAL_EMAIL, LEGAL_OWNER, type LegalPath } from "../lib/legal";

interface LegalDocument {
  summary: string;
  sections: { heading: string; paragraphs: string[] }[];
}

const contact = `Contact ${LEGAL_OWNER} at ${LEGAL_EMAIL} for privacy, support, or legal requests.`;

export const legalDocuments: Record<LegalPath, LegalDocument> = {
  "/privacy": {
    summary: "How Cirkit handles account information, circuit designs and browser data.",
    sections: [
      { heading: "Who operates Cirkit", paragraphs: [`Cirkit is operated by ${LEGAL_OWNER} in India. ${contact}`] },
      { heading: "Information we process", paragraphs: ["When you create an account, we process your name, email, password credentials (stored as a password hash), account and session identifiers, verification status, terms acceptance date and policy version, and optional username. Session records may contain your IP address and browser user agent. Historical accounts may retain an age confirmation timestamp from the previous registration process.", "When you use the workspace, we store circuit names, component settings, wires, notes, firmware source, visibility settings and beta preferences. Your browser also stores selected layout, sound and learning preferences and temporary compiled firmware."] },
      { heading: "Why we process it", paragraphs: ["We use this information to create and secure accounts, save and display circuits, compile firmware, provide community features, troubleshoot errors and enforce the terms. Where applicable, processing relies on performance of our agreement with you, legitimate security and operational interests, legal obligations or your consent when required."] },
      { heading: "Community reports", paragraphs: ["When you report a public circuit, we store the project reference, your account reference, selected reason, optional details and review status. Reports are not shown publicly and are available to the operator for review. Your submitted reports are included in your account data export."] },
      { heading: "Public circuits", paragraphs: ["Projects start private. If you choose to publish a project, community members may see its name, wiring, supported electrical settings and your display name. Firmware source, notes, custom component names and network settings are excluded from public circuit responses. Public circuit data may be copied through remixing. Do not include personal or confidential information in project names. Making a project private does not automatically delete previously created copies."] },
      { heading: "Service providers and transfers", paragraphs: ["Our database uses Neon PostgreSQL. Better Auth handles authentication within the application. When enabled, Google and GitHub provide sign-in identity information and profile photo URLs, and Resend processes email addresses and authentication messages to deliver verification and confirmation codes. Profile images may load directly from the provider or a DiceBear avatar service; generated avatar requests use an opaque seed rather than your email address. Hosting and compilation infrastructure process requests and circuit source as necessary to operate the service. If configured, an external emulator runner receives firmware session data and a user identifier.", "Hosting and database regions, applicable international transfer safeguards and other processor details must be confirmed before public launch."] },
      { heading: "Retention and security", paragraphs: ["Account and project data are retained to provide the service while needed; temporary compiler files are intended to be removed after jobs finish. Backup, log, inactive-account and deletion retention periods are being finalized before public launch. No system is completely secure."] },
      { heading: "Your choices and rights", paragraphs: ["From Profile & Settings, you can change your profile, export your account and project data, revoke other sessions, reset local browser data and delete your account after confirming your password. Account deletion removes your active account, saved circuits, sessions, preferences and consent records. Copies previously created by other users are not automatically deleted; backups and logs may be retained for applicable operational or legal purposes.", "For other privacy requests, including correction, withdrawal of consent and objections, contact us. We may verify your identity before fulfilling a request. Depending on your location, you may also complain to your data protection authority.", contact] },
      { heading: "Children's privacy", paragraphs: ["Cirkit does not request a date of birth or age group during registration. Verified parental or guardian consent is not currently implemented. We are reviewing how to meet applicable child privacy and consent requirements before public launch.", "A parent or guardian may contact us about a child's account or request assistance with access or deletion. " + contact] },
    ],
  },
  "/terms": {
    summary: "The conditions for creating an account and using Cirkit.",
    sections: [
      { heading: "Agreement", paragraphs: [`These terms govern use of Cirkit, operated by ${LEGAL_OWNER}. You must accept the current terms when registering. Applicable legal requirements for consent and capacity to enter an agreement continue to apply.`] },
      { heading: "Your account", paragraphs: ["Provide accurate account information, protect your credentials and notify us if you suspect unauthorized access. You are responsible for the activities you authorize and for keeping copies of important projects."] },
      { heading: "Using the service", paragraphs: ["You may use Cirkit to build, simulate, learn from and share electronic circuits. Follow the Acceptable Use Policy and Community Guidelines. Do not disrupt services, bypass access restrictions or submit malicious compiler jobs. Features may be experimental, limited, unavailable or changed."] },
      { heading: "Your content and intellectual property", paragraphs: ["You retain the rights you have in your own circuit designs and code. You allow us to store, process, compile and display them to provide the service, including sharing where you explicitly publish a project. You must have permission to upload and share third-party material.", "Public visibility does not by itself grant unrestricted copyright permission. Remix rights must follow the author's license and applicable law."] },
      { heading: "Simulation and availability", paragraphs: ["Simulation results are approximations and are not safety certifications. Review the Simulation Disclaimer before building physical circuits. The service is provided subject to availability and without a guarantee of accuracy or uninterrupted operation, to the extent permitted by law."] },
      { heading: "Suspension, liability and disputes", paragraphs: ["We may restrict or suspend access to prevent abuse, protect other users or comply with law. To the extent permitted by applicable law, we are not responsible for loss caused by relying solely on simulation results. Nothing in these terms excludes liability or consumer rights that cannot lawfully be excluded.", "Governing law and dispute procedures require final legal review before publishing. Material changes to these terms will be versioned. " + contact] },
    ],
  },
  "/cookies": {
    summary: "Authentication cookies and browser storage used by Cirkit.",
    sections: [
      { heading: "Authentication", paragraphs: ["Better Auth uses cookies to maintain your login session and authentication state. These are used to provide the account service you request. Actual cookie names, security flags and expiry periods should be verified against the production deployment."] },
      { heading: "Local and session storage", paragraphs: ["circuitbench.workbenchLayout.v1 — saves editor layout preferences in local storage.", "circuitbench:sfx-enabled:v1 — saves your sound preference in local storage.", "cirkit:completed-lessons:v1 — remembers completed lessons in local storage.", "arduino-serial-auto-scroll — remembers serial monitor scrolling preferences in local storage.", "cirkit:firmware:* — stores compiled firmware in session storage for the current tab. Local storage generally persists until cleared; session storage generally ends when the tab session ends."] },
      { heading: "Optional technologies and consent", paragraphs: ["The current application has no intentionally integrated advertising or analytics tracker. Third-party editor assets and production network requests still need verification. Before introducing non-exempt storage or tracking, we will assess the applicable consent requirements and update this notice and controls."] },
      { heading: "Your browser choices", paragraphs: ["Your browser lets you clear cookies and site storage or restrict them. In Profile & Settings, you can also reset Cirkit's local preferences and firmware cache. Signing out clears local learning progress and cached firmware in the current tab; linked open Cirkit tabs may also clear their data. Clearing storage may sign you out, reset preferences or require firmware to be compiled again.", contact] },
    ],
  },
  "/acceptable-use": {
    summary: "Use the workbench safely and respect other users and shared infrastructure.",
    sections: [
      { heading: "Permitted use", paragraphs: ["Use Cirkit for lawful circuit design, learning, simulation and collaboration. Only attempt security testing on systems you own or are explicitly authorized to test."] },
      { heading: "Prohibited use", paragraphs: ["Do not submit malware, attempt unauthorized access, bypass account or project protections, attack compilation infrastructure, extract other users' private data, overwhelm the service, or upload illegal, harassing or infringing content. Do not publish credentials or other people's personal data without permission."] },
      { heading: "Enforcement", paragraphs: ["We may restrict abusive accounts, remove harmful content or limit resource usage. Contact us to report an issue or ask about a restriction. " + contact] },
    ],
  },
  "/disclaimer": {
    summary: "Cirkit is an educational design and simulation tool, not a hardware safety certification.",
    sections: [
      { heading: "Simulation limitations", paragraphs: ["Models simplify real component behavior. Voltage, current, timing, firmware execution and warning results may differ from physical devices. Some components and microcontrollers have incomplete or experimental support. A successful simulation does not establish that a circuit is safe or will work on real hardware."] },
      { heading: "Physical electrical safety", paragraphs: ["Always check component datasheets, ratings, tolerances, protection, wiring and applicable standards independently. Do not use Cirkit as the sole basis for mains-voltage, high-energy, medical, industrial, automotive or other safety-critical designs. Consult a qualified professional and use appropriate protection and testing procedures."] },
      { heading: "Results and information", paragraphs: ["Examples and educational material are provided for learning. We do not guarantee accuracy, compatibility, fitness for a particular purpose or detection of all hazards. Your statutory rights are unaffected. " + contact] },
    ],
  },
  "/community-guidelines": {
    summary: "Keep the Cirkit community useful, respectful and safe.",
    sections: [
      { heading: "Sharing projects", paragraphs: ["Publish only content you have permission to share. Remove confidential information, passwords, Wi-Fi credentials and personal data before publishing. Clearly describe limitations and credit original creators."] },
      { heading: "Community conduct", paragraphs: ["Do not harass others, impersonate people, post illegal or infringing content, distribute malicious code, spam community listings or misrepresent dangerous circuit designs as safe."] },
      { heading: "Reporting concerns", paragraphs: ["Use Report circuit on a public circuit to report copyright concerns, exposed private information, harmful content or spam. Reports are reviewed by the operator and may result in removal from the gallery. Do not include secrets in reports. Contact us to appeal a restriction or report concerns without an account. " + contact] },
    ],
  },
  "/copyright": {
    summary: "Ownership, public projects, remix permissions and third-party materials.",
    sections: [
      { heading: "User content", paragraphs: ["You retain the rights you have in the original designs and source code you upload. Public projects may be viewed by community members, but viewing does not automatically grant permission to reuse them. Respect the author's license and attribution obligations."] },
      { heading: "Remixing", paragraphs: ["When publishing, choose All rights reserved (remixing disabled), CC BY 4.0, CC BY-SA 4.0 or CC0 1.0. The in-app remix workflow preserves its selected license and creator attribution. Open licenses cannot be withdrawn from people who already received rights under them. Only license content you have rights to license. Making a circuit private does not revoke rights already granted. The license applies to the published circuit data, not private source code or third-party assets."] },
      { heading: "Third-party software and assets", paragraphs: ["Cirkit uses third-party developer tools, libraries and electronic component assets. Their respective licenses and copyright notices apply. A complete release attribution inventory is pending verification."] },
      { heading: "Copyright complaints", paragraphs: ["Send the project URL, a description of the material, your rights in the material and your contact details. We will review the complaint and may request further information. " + contact] },
    ],
  },
  "/contact": {
    summary: "Contact Cirkit for support, privacy requests or copyright concerns.",
    sections: [
      { heading: "Operator and support", paragraphs: [`Cirkit is operated by ${LEGAL_OWNER}, India. ${contact}`] },
      { heading: "Privacy and account requests", paragraphs: ["Include the email associated with your account and describe your request. Do not send passwords, private keys, payment details or other sensitive credentials. We may ask for appropriate identity verification."] },
      { heading: "Security and community reports", paragraphs: ["Provide a brief description and affected project URL or feature. Do not access other users' information or continue testing beyond what is authorized."] },
    ],
  },
};
