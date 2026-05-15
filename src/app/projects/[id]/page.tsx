import { notFound } from "next/navigation";
import { getProjectBundle } from "@/lib/services/storyService";
import { ProjectWorkspace } from "@/components/ProjectWorkspace";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function ProjectPage({ params }: PageProps) {
  const { id } = await params;
  const bundle = getProjectBundle(id);
  if (!bundle) notFound();
  const plainBundle = JSON.parse(JSON.stringify(bundle));
  return <ProjectWorkspace initialBundle={plainBundle} />;
}
