import { createFileRoute, redirect } from "@tanstack/react-router";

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
  beforeLoad: () => {
    throw redirect({ to: "/painel" });
  },
});
