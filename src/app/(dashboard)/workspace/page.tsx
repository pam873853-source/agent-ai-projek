import { Suspense } from "react";
import { Workspace } from "@/components/chat/Workspace";
export const metadata = { title: "Chat Workspace" };
export default function Page() { return <Suspense><Workspace /></Suspense>; }
