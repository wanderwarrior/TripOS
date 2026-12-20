import { StudioFrame } from "@/components/studio/studio-frame";
import { loadStudio } from "@/server/services/studio-access";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false } };

// The proposal exactly as the client sees it, drawn inside the studio's
// preview frame. The studio posts unsaved edits here as the agent types.
export default async function StudioFramePage(props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  const { data, template } = await loadStudio(id);
  return <StudioFrame data={data} template={template} />;
}
