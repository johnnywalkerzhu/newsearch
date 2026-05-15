import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ProjectForm } from "@/components/ProjectForm";

export default function NewProjectPage() {
  return (
    <main className="shell narrow">
      <Link className="ghost-link" href="/">
        <ArrowLeft size={16} />
        返回
      </Link>
      <header className="page-heading">
        <p className="eyebrow">New Story Project</p>
        <h1>创建故事项目</h1>
      </header>
      <ProjectForm />
    </main>
  );
}
