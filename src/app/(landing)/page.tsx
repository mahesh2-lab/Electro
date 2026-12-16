import devicesRegistry from "../../../devices.json";
import {
  LandingClient,
  type LandingDeviceGroup,
  type LandingEngineCapability,
  type LandingWorkbenchView,
} from "../../components/LandingClient";
import { circuitLessons } from "../../content/lessons";
import { circuitTemplates } from "../../content/templates";
import { getCurrentSession } from "../../utils/auth";

interface RegistryDevice {
  id: string;
  name: string;
  category: string;
}

const WORKBENCH_VIEWS: LandingWorkbenchView[] = [
  {
    title: "Circuit Builder",
    category: "Place parts, connect wires, and watch your circuit run live",
    src: "/showcase/circuit-live.png",
    alt: "Cirkit live workspace showing a working motor and LED circuit",
  },
  {
    title: "Clean Diagram",
    category: "A neat wiring diagram you can save or print anytime",
    src: "/showcase/schematic-view.png",
    alt: "Cirkit clean circuit diagram view with export buttons",
  },
  {
    title: "Parts List",
    category: "Every part and setting organized in one clear table",
    src: "/showcase/component-list.png",
    alt: "Cirkit parts list table showing each component and its values",
  },
  {
    title: "Parts Library",
    category: `${devicesRegistry.devices.length} ready-to-use components with clear details`,
    src: "/showcase/admin-registry.png",
    alt: "Cirkit parts library showing available components and pin layouts",
  },
];

const ENGINE_CAPABILITIES: LandingEngineCapability[] = [
  {
    name: "Instant live results",
    tag: "Real-time",
    detail:
      "Shows what happens across your whole circuit right away as you connect wires or adjust dials.",
  },
  {
    name: "Smart wire tracking",
    tag: "Automatic",
    detail:
      "Knows which parts are connected together automatically, no matter how you draw your wires.",
  },
  {
    name: "Safety alerts",
    tag: "Warnings",
    detail:
      "Warns you right away if an LED gets too much power or a battery limit is reached.",
  },
  {
    name: "One-click download",
    tag: "Export",
    detail:
      "Download a crisp diagram image or a print-ready PDF of your circuit whenever you need it.",
  },
];

function groupDevicesByCategory(
  devices: RegistryDevice[],
): LandingDeviceGroup[] {
  const order = ["Basic", "Output", "Power", "Input", "Instruments"];
  const grouped = new Map<string, string[]>();

  for (const device of devices) {
    const list = grouped.get(device.category) ?? [];
    list.push(device.name);
    grouped.set(device.category, list);
  }

  return Array.from(grouped.entries())
    .sort(([a], [b]) => {
      const ai = order.indexOf(a);
      const bi = order.indexOf(b);
      return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
    })
    .map(([category, names]) => ({
      category,
      names,
      count: names.length,
    }));
}

async function getSafeSession() {
  try {
    return await getCurrentSession();
  } catch {
    return null;
  }
}

export default async function HomePage() {
  const session = await getSafeSession();
  const devices = devicesRegistry.devices as RegistryDevice[];

  return (
    <LandingClient
      isLoggedIn={Boolean(session)}
      userName={session?.user?.name ?? null}
      deviceCount={devices.length}
      workbenchViews={WORKBENCH_VIEWS}
      engineCapabilities={ENGINE_CAPABILITIES}
      deviceGroups={groupDevicesByCategory(devices)}
      templates={circuitTemplates.map((template) => ({
        id: template.id,
        title: template.title,
        level: template.level,
        summary: template.summary,
        partCount: template.project.parts.length,
        wireCount: template.project.wires.length,
      }))}
      lessons={circuitLessons.map((lesson) => ({
        slug: lesson.slug,
        title: lesson.title,
        summary: lesson.summary,
        sectionCount: lesson.sections.length,
      }))}
    />
  );
}
