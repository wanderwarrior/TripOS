import { redirect } from "next/navigation";

// /settings is the sidebar entry for the whole settings area; agency details
// are the natural first stop.
export default function SettingsIndex() {
  redirect("/settings/agency");
}
