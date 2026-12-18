import type { Metadata } from "next";
import { EditorWorkbench } from "../../../../../components/EditorWorkbench";
import { getBetaSettings } from "../../../../../lib/betaSettings";
import { getDisabledMcuBoardIds } from "../../../../../lib/mcuAvailability";

export const metadata: Metadata = {
  title: "Circuit editor — Cirkit",
};

export default async function CircuitEditorPage() {
  const { settings } = await getBetaSettings();
  const disabledBoardIds = getDisabledMcuBoardIds();
  return <EditorWorkbench
    betaOptions={settings?.enabled ? settings.options.filter((id) => !disabledBoardIds.includes(id)) : []}
    disabledBoardIds={disabledBoardIds}
  />;
}
