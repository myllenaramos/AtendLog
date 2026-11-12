import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "AtendLog | Agendamento Logístico" },
      { name: "description", content: "Gestão de janelas de atendimento logístico" },
      { property: "og:title", content: "AtendLog | Agendamento Logístico" },
      { property: "og:description", content: "Gestão de janelas de atendimento logístico" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  return (
    <iframe
      src="/atendlog.html"
      title="AtendLog"
      className="fixed inset-0 h-screen w-screen border-0"
    />
  );
}
