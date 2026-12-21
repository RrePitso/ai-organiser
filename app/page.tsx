"use client";
import dynamic from "next/dynamic";

// The app uses IndexedDB, so render it in the browser only
const Organiser = dynamic(() => import("./Organiser"), { ssr: false });

export default function Page() {
  return <Organiser />;
}