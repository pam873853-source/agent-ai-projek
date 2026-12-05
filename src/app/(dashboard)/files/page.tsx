import { Suspense } from "react";
import { FileManager } from "@/components/files/FileManager";
export const metadata = { title: "File Manager" };
export default function Page() { return <Suspense><FileManager /></Suspense>; }
