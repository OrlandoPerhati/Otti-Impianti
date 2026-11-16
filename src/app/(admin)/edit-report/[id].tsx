import { useLocalSearchParams } from "expo-router";
import { WorkEntryEditor } from "@/components/WorkEntryEditor";
export default function Edit() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <WorkEntryEditor reportId={id} admin />;
}
