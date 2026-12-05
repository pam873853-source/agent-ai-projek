import { Suspense } from "react";
import { TaskHistory } from "@/components/dashboard/TaskHistory";
export const metadata = { title: "Task History" };
export default function Page() { return <Suspense><TaskHistory /></Suspense>; }
